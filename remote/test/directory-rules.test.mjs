// What Claude's and OpenAI's plugin directories check on every tool: a title, all three
// annotation hints, and (OpenAI) one tool per operation with no upsell. The tools are read
// from the server itself, in both modes: /mcp and /mcp/full (ServerOptions.direct).
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

const dir = mkdtempSync(join(tmpdir(), "tickerdb-mcp-directory-"));
let shared;
let reply;

/** A client on a server of the given mode; the API answers with `reply`. */
async function connect(options) {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "directory-rules", version: "1.0.0" });
  await Promise.all([shared.createTickerDbServer("tdb_test", options).connect(a), client.connect(b)]);
  return client;
}

test.before(async () => {
  const outfile = join(dir, "shared.mjs");
  await build({
    entryPoints: [fileURLToPath(new URL("../../shared/src/index.ts", import.meta.url))],
    bundle: true, platform: "node", format: "esm", outfile, logLevel: "silent",
  });
  shared = await import(pathToFileURL(outfile).href);
  shared.initApiClient({ fetch: async () => new Response(JSON.stringify(reply.body), { status: reply.status, headers: { "Content-Type": "application/json" } }) });
});
test.after(() => rmSync(dir, { recursive: true, force: true }));

for (const [mode, options] of [["/mcp", {}], ["/mcp/full", { direct: true }], ["stdio", { local: true }]]) {
  test(`${mode}: every tool has a title, a short name, a description and all three hints`, async () => {
    const { tools } = await (await connect(options)).listTools();
    assert.equal(new Set(tools.map((t) => t.title)).size, tools.length, "titles are unique");
    for (const t of tools) {
      assert.ok(t.title && t.annotations.title === t.title, `${t.name}: title`);
      assert.ok(t.name.length <= 64 && t.description, t.name);
      for (const hint of ["readOnlyHint", "destructiveHint", "openWorldHint"]) assert.equal(typeof t.annotations[hint], "boolean", `${t.name}: ${hint}`);
      assert.ok(!(t.annotations.readOnlyHint && t.annotations.destructiveHint), `${t.name}: read-only and destructive`);
    }
  });
}

test("/mcp/full has a tool for every endpoint, no generic executor and no store", async () => {
  const client = await connect({ direct: true });
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name);
  for (const op of Object.values(shared.OPS)) {
    if (op.name === "get_search" || op.name === "get_universe") continue; // query calls these routes
    assert.ok(names.includes(op.name), op.name);
  }
  for (const gone of ["search_tools", "call_tool", "query_data"]) assert.ok(!names.includes(gone), gone);
  const everything = JSON.stringify(tools) + client.getInstructions();
  assert.doesNotMatch(everything, /search_tools|call_tool|store_as|fetch_all|query_data|x402|USDC|\bupgrade your|buy credits/i);
  assert.deepEqual(tools.filter((t) => !t.annotations.readOnlyHint).map((t) => t.name).sort(),
    ["add_watchlist_tickers", "get_watchlist_diff", "remove_watchlist_tickers"]);
});

test("/mcp/full states a plan limit without an upgrade offer or a purchase link", async () => {
  const client = await connect({ direct: true });
  const answers = [
    [403, "tier_restricted", "/v1/kpis is on Pro and Commercial only (your plan: Free). Upgrade at https://tickerdb.com/pricing.", { upgrade_url: "https://tickerdb.com/pricing" }],
    [429, "rate_limit_exceeded", 'This month\'s credits are used up. They renew at reset. To keep going sooner, upgrade, or on a paid plan turn on "Allow usage beyond my plan" at https://tickerdb.com/dashboard.', { upgrade_url: "https://tickerdb.com/pricing", reset: "2027-01-01T00:00:00Z" }],
    [402, "insufficient_credit_balance", "This month's credits and your added credits are used up. Add credits at https://tickerdb.com/dashboard, or wait for your credits to renew.", { buy_credits_url: "https://tickerdb.com/dashboard" }],
  ];
  const seen = [];
  for (const [status, type, message, extra] of answers) {
    reply = { status, body: { error: { type, message, ...extra } } };
    const { content, isError } = await client.callTool({ name: "get_kpis", arguments: { tickers: ["AAPL"] } });
    assert.equal(isError, true);
    assert.doesNotMatch(content[0].text, /upgrade|dashboard|buy_|\/pricing|add credits/i);
    assert.match(content[0].text, /"plans_url":"https:\/\/tickerdb.com\/docs#plans"/);
    seen.push(content[0].text.split("\n")[0]);
  }
  assert.deepEqual(seen, [
    "/v1/kpis is on Pro and Commercial only (your plan: Free).",
    "This month's credits are used up. They renew at reset.",
    "This month's credits and your added credits are used up. Wait for your credits to renew.",
  ]);

  reply = { status: 200, body: { data: [{ ticker: "AAPL", note: "Free includes the newest 4 quarters of each company. Upgrade for more history." }] } };
  const ok = await client.callTool({ name: "get_earnings", arguments: { tickers: ["AAPL"] } });
  assert.equal(ok.structuredContent.data.data[0].note, "Free includes the newest 4 quarters of each company.");
});

test("/mcp keeps the API's own message", async () => {
  reply = { status: 403, body: { error: { type: "tier_restricted", message: "Pro only. Upgrade at https://tickerdb.com/pricing.", upgrade_url: "https://tickerdb.com/pricing" } } };
  const { content } = await (await connect({})).callTool({ name: "call_tool", arguments: { name: "get_kpis", params: { tickers: ["AAPL"] } } });
  assert.match(content[0].text, /Upgrade at/);
});

test("/mcp/full cuts a reply that is too long and says so", async () => {
  const client = await connect({ direct: true });
  reply = { status: 200, body: { rows: Array.from({ length: 5000 }, (_, i) => ({ ticker: `T${i}`, momentum_rsi_zone: "oversold" })) } };
  const { structuredContent: { data }, content } = await client.callTool({ name: "query", arguments: { fields: ["momentum_rsi_zone"] } });
  assert.ok(content[0].text.length < 41_000);
  assert.match(data.rows_cut, new RegExp(`^Showing ${data.rows.length} of the 5000 rows`));
});

test("/mcp/full rejects a bad argument with a readable message", async () => {
  const res = await (await connect({ direct: true })).callTool({ name: "get_model", arguments: {} });
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /slug/);
});
