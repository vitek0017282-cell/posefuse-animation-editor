import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import assert from "node:assert/strict";
import {
  mkdtemp,
  readFile,
  writeFile,
  unlink,
  readdir,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
const target = await mkdtemp(join(tmpdir(), "posefuse-mcp-"));
const client = new Client({ name: "integration-test", version: "1" });
const file = "Probe-" + randomUUID() + ".echoanim.json",
  location = "game/animations/" + file;
const source = (await readdir("game/animations"))
  .filter((n) => n.startsWith("QA_Index-") && n.endsWith(".echoanim.json"))
  .sort()
  .at(-1);
const original = await readFile("game/animations/" + source);
await writeFile(location, original, { flag: "wx" });
try {
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [resolve("mcp.mjs")],
      env: { ...process.env, POSEFUSE_GAME_DIR: target },
    }),
  );
  const call = async (name, args = {}) => {
    const r = await client.callTool({ name, arguments: args });
    assert(!r.isError, r.content[0].text);
    return JSON.parse(r.content[0].text);
  };
  assert.equal((await client.listTools()).tools.length, 34);
  assert((await call("list_exports")).files.some((f) => f.name === file));
  assert(
    (
      await client.callTool({
        name: "inspect_export",
        arguments: { name: "../escape.glb" },
      })
    ).isError,
  );
  for (const name of [file, ...process.argv.slice(2)]) {
    const info = await call("inspect_export", { name });
    if (name === file)
      assert.equal(
        (await call("read_key", { name, frame: info.keys[0] })).bones.length,
        53,
      );
    await call("verify_export", { name });
    assert(
      (
        await client.callTool({
          name: "install_export",
          arguments: { name, sha256: "0".repeat(64) },
        })
      ).isError,
    );
    const result = await call("install_export", { name, sha256: info.sha256 });
    assert.deepEqual(
      await readFile(join(result.folder, result.files[0])),
      name === file ? original : await readFile("game/exports/" + name),
    );
    console.log("MCP OK", name, result.files);
  }
} finally {
  await client.close();
  await unlink(location);
}
