// The two plugins against the rules their directories check on upload, and the skills against
// the server's real tool lists. Limits: developers.openai.com/plugins/deploy/submission-errors
// and claude.com/docs/plugins/pre-submission-checklist.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { chatgptFiles, zip } from "./build.mjs";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const read = (path) => readFileSync(join(HERE, path), "utf8").replace(/\r\n/g, "\n");
const claude = JSON.parse(read("claude/.claude-plugin/plugin.json"));
const chatgpt = JSON.parse(read("chatgpt/plugin.json"));
const openai = chatgpt.extensions["com.openai"];
const skills = readdirSync(join(HERE, "claude/skills")).map((dir) => ({ dir, text: read(`claude/skills/${dir}/SKILL.md`) }));

/** Tool names -> input parameters, for one mode of the server. */
async function toolsOf(shared, options) {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "plugins", version: "1.0.0" });
  await Promise.all([shared.createTickerDbServer("tdb_test", options).connect(a), client.connect(b)]);
  return new Map((await client.listTools()).tools.map((t) => [t.name, Object.keys(t.inputSchema.properties ?? {})]));
}

let shared;
test.before(async () => {
  const dir = mkdtempSync(join(tmpdir(), "tickerdb-plugins-"));
  const outfile = join(dir, "shared.mjs");
  await build({ entryPoints: [join(HERE, "../shared/src/index.ts")], bundle: true, platform: "node", format: "esm", outfile, logLevel: "silent" });
  shared = await import(pathToFileURL(outfile).href);
  rmSync(dir, { recursive: true, force: true });
});

test("both plugins say the same about themselves", () => {
  for (const key of ["name", "version", "description", "homepage", "repository", "license"]) assert.equal(claude[key], chatgpt[key], key);
  assert.deepEqual(claude.author, chatgpt.author);
});

test("skills: valid front matter, and the same reading rules in each", () => {
  const rules = new Set(skills.map(({ text }) => text.slice(text.indexOf("## Reading the data"))));
  assert.equal(rules.size, 1, "the closing sections differ between skills");
  for (const { dir, text } of skills) {
    const [, name, description] = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(text) ?? [];
    assert.equal(name, dir);
    assert.ok(description.length <= 1024 && !description.includes(": "), `${dir}: description`);
    assert.doesNotMatch(text, /\bClaude\b|\bChatGPT\b/, `${dir} is shared by both plugins`);
    assert.doesNotMatch(text, /—/, `${dir}: no em dashes (VOICE.md)`);
  }
});

test("skills name only tools both servers have", async () => {
  const [mcp, full] = [await toolsOf(shared, {}), await toolsOf(shared, { direct: true })];
  const MCP_ONLY = new Set(["call_tool", "query_data"]); // each skill says what to do without them
  for (const { dir, text } of skills) {
    const named = [...text.matchAll(/`((?:get|add|remove|search|call|query)(?:_[a-z]+)*)`/g)].map((m) => m[1]);
    assert.ok(named.length, dir);
    for (const tool of named) {
      assert.ok(mcp.has(tool) || shared.OPS[tool], `${dir}: ${tool} on /mcp`);
      if (!MCP_ONLY.has(tool)) assert.ok(full.has(tool), `${dir}: ${tool} on /mcp/full`);
    }
    for (const [, json] of text.matchAll(/```json\n([\s\S]*?)```/g)) {
      const keys = Object.keys(JSON.parse(json));
      const fits = [...mcp.values(), ...Object.values(shared.OPS).map((op) => Object.keys(op.params ?? {}))].some((params) => keys.every((k) => params.includes(k)));
      assert.ok(fits, `${dir}: no tool takes ${keys.join(", ")}`);
    }
  }
});

test("ChatGPT listing fits OpenAI's limits", async () => {
  const ui = openai.interface;
  assert.ok(ui.displayName.length <= 30 && ui.shortDescription.length <= 30 && ui.longDescription.length <= 4000);
  assert.ok(ui.defaultPrompt.length <= 3 && ui.defaultPrompt.every((p) => p.length <= 128 && !p.includes("@")));
  for (const url of ["websiteURL", "supportURL", "privacyPolicyURL", "termsOfServiceURL"]) assert.match(ui[url], /^https:\/\/tickerdb\.com/);
  const { positive, negative } = openai.review.test_cases;
  assert.deepEqual([positive.length, negative.length], [5, 3]);
  const full = await toolsOf(shared, { direct: true });
  for (const c of positive) for (const tool of c.tools_triggered.split(", ")) assert.ok(full.has(tool), tool);
});

test("the ChatGPT ZIP holds the manifest, the server, every skill and the icons", () => {
  const files = chatgptFiles();
  for (const { dir, text } of skills) assert.equal(files.get(`skills/${dir}/SKILL.md`).toString(), text);
  for (const icon of [openai.interface.logo, openai.interface.logoDark, openai.interface.composerIcon, openai.interface.composerIconDark]) {
    const png = files.get(icon.replace("./", ""));
    const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    assert.ok(width === height && width >= 512, icon);
  }
  const { url, extensions } = JSON.parse(files.get("mcp.json")).mcpServers.tickerdb;
  assert.equal(url, "https://mcp.tickerdb.com/mcp/full");
  assert.equal(extensions["com.openai"].auth.resource, url);
  assert.deepEqual(zip(files), zip(chatgptFiles()));
});
