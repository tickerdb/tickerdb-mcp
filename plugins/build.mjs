// Builds the ChatGPT/Codex plugin ZIP: plugins/chatgpt plus the skills in plugins/claude/skills,
// the one copy of the skills that both plugins use. Claude's plugin is the folder
// plugins/claude itself, read straight from GitHub, so it needs no build.
//   node plugins/build.mjs   ->  plugins/dist/tickerdb-chatgpt.zip
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { crc32, deflateRawSync } from "node:zlib";

const HERE = dirname(fileURLToPath(import.meta.url));

function walk(dir, prefix = "") {
  return readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name), `${prefix}${e.name}/`) : [[`${prefix}${e.name}`, join(dir, e.name)]]));
}

/** Path in the ZIP -> bytes. Text gets LF line ends, so every machine builds the same file. */
export function chatgptFiles() {
  const files = [
    ...walk(join(HERE, "chatgpt")),
    ...walk(join(HERE, "claude", "skills"), "skills/"),
    ["LICENSE", join(HERE, "claude", "LICENSE")],
  ];
  return new Map(files.map(([name, path]) => {
    const bytes = readFileSync(path);
    return [name, name.endsWith(".png") ? bytes : Buffer.from(bytes.toString("utf8").replace(/\r\n/g, "\n"))];
  }));
}

/** A plain ZIP (deflate) with a fixed date. */
export function zip(files) {
  const DATE = 0x21; // 1980-01-01
  const local = [];
  const central = [];
  let offset = 0;
  for (const [name, data] of files) {
    const path = Buffer.from(name);
    const packed = deflateRawSync(data);
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0); // version needed
    common.writeUInt16LE(0x0800, 2); // UTF-8 names
    common.writeUInt16LE(8, 4); // deflate
    common.writeUInt16LE(DATE, 8);
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(packed.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(path.length, 22);
    local.push(Buffer.from("PK\x03\x04"), common, path, packed);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE((0o100644 << 16) >>> 0, 6);
    tail.writeUInt32LE(offset, 10);
    central.push(Buffer.from("PK\x01\x02"), Buffer.from([20, 3]), common, tail, path);
    offset += 30 + path.length + packed.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06", 0, "latin1");
  end.writeUInt16LE(files.size, 8);
  end.writeUInt16LE(files.size, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = join(HERE, "dist", "tickerdb-chatgpt.zip");
  mkdirSync(dirname(out), { recursive: true });
  const files = chatgptFiles();
  writeFileSync(out, zip(files));
  console.log(`${out}\n${[...files.keys()].map((f) => `  ${f}`).join("\n")}`);
}
