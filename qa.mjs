import os from "node:os";
import path from "node:path";
import fs from "node:fs";
process.env.POSEFUSE_PROJECTS = fs.mkdtempSync(
  path.join(os.tmpdir(), "PoseFuse-test-"),
);
import { createServer } from "vite";
import { spawn } from "node:child_process";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5196, strictPort: true, hmr: false },
});
await server.listen();
try {
  for (const args of [
    ["studio.test.mjs"],
    ["keyframe.test.mjs"],
    ["direct.test.mjs"],
    ["cycle.mjs"],
    ["regression.mjs"],
    ["node_modules/tsx/dist/cli.mjs", "verify.ts"],
  ]) {
    const code = await new Promise((resolve) =>
      spawn(process.execPath, args, {
        stdio: "inherit",
        env: { ...process.env, ECHO_URL: "http://127.0.0.1:5196" },
      }).on("exit", resolve),
    );
    if (code !== 0) {
      process.exitCode = 1;
      break;
    }
  }
} finally {
  await server.close();
}
