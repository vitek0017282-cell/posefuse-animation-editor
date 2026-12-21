import { liveTools } from "./server/live-tools.mjs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { mkdir, writeFile, realpath, rename, mkdtemp } from "node:fs/promises";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve, join } from "node:path";
import { randomUUID } from "node:crypto";
import { catalog, checkScene, readAsset, digest } from "./server/delivery.mjs";
import { homedir, tmpdir } from "node:os";
import { readFileSync } from "node:fs";
import pkg from "./package.json" with { type: "json" };
const here = fileURLToPath(new URL(".", import.meta.url));
const installed = typeof POSEFUSE_INSTALLED !== "undefined";
const home =
  process.platform === "win32"
    ? process.env.APPDATA
    : process.platform === "darwin"
      ? join(homedir(), "Library", "Application Support")
      : process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
const profile = /^[a-f0-9-]{36}$/.test(process.env.POSEFUSE_QA_ID)
  ? join(tmpdir(), "PoseFuse-" + process.env.POSEFUSE_QA_ID)
  : join(home, "PoseFuse");
try {
  process.chdir(installed ? join(profile, "Workspace") : here);
} catch {
  throw Error(
    "PoseFuse workspace unavailable. Start PoseFuse once and check directory permissions.",
  );
}
function identity() {
  if (!installed) return digest(process.cwd());
  try {
    return readFileSync(".live-key", "utf8");
  } catch {
    return "offline";
  }
}
const target = resolve(process.env.POSEFUSE_GAME_DIR || "game/imports");
const server = new McpServer({ name: "posefuse", version: pkg.version });
const name = z.string().max(180);
const tool = (key, description, inputSchema, fn, readOnlyHint = true) =>
  server.registerTool(
    key,
    {
      description,
      inputSchema,
      annotations: {
        readOnlyHint,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async (params) => {
      try {
        return {
          content:
            key === "capture_view"
              ? [
                  {
                    type: "image",
                    mimeType: "image/jpeg",
                    data: await fn(params),
                  },
                ]
              : [{ type: "text", text: JSON.stringify(await fn(params)) }],
        };
      } catch (e) {
        return {
          isError: true,
          content: [{ type: "text", text: e.message.slice(0, 1000) }],
        };
      }
    },
  );
async function inspect(name, verify = false) {
  if (/^QA_/i.test(name)) throw Error("QA files excluded");
  if (name.endsWith(".glb")) {
    const bytes = await readAsset("game/exports", name);
    return {
      info: { name, sha256: digest(bytes), ...checkScene(bytes) },
      files: [[name, bytes]],
    };
  }
  if (!name.endsWith(".echoanim.json"))
    throw Error("Export a clip or GLB first");
  const bytes = await readAsset("game/animations", name);
  const clip = JSON.parse(bytes);
  if (
    !/^[a-f0-9]{64}$/.test(clip.modelId) ||
    !["glb", "gltf"].includes(clip.extension)
  )
    throw Error("Invalid model ID");
  const asset = clip.modelId + "." + clip.extension;
  const model = await readAsset("game/models", asset);
  if (digest(model) !== clip.modelId) throw Error("Model hash mismatch");
  if (verify) {
    await promisify(execFile)(
      process.execPath,
      [
        ...(installed
          ? [join(here, "verify.cjs")]
          : ["node_modules/tsx/dist/cli.mjs", "verify.ts"]),
        join("game/animations", name),
      ],
      { timeout: 120000, windowsHide: true },
    );
    if (digest(await readAsset("game/animations", name)) !== digest(bytes))
      throw Error("Clip changed");
  }
  const {
    bones,
    parents,
    fps,
    durationFrames,
    modelId,
    interpolation,
    version,
  } = clip;
  return {
    info: {
      name,
      sha256: digest(bytes),
      version,
      bones,
      parents,
      fps,
      durationFrames,
      modelId,
      interpolation,
      keys: clip.keys.map((k) => k.t),
    },
    files: [
      ["animations/" + name, bytes],
      ["models/" + asset, model],
    ],
    clip,
  };
}
tool(
  "list_exports",
  "List local exports newest first, excluding QA files.",
  {},
  async () => ({ target, files: await catalog() }),
);
tool(
  "inspect_export",
  "Return GLB track counts or clip header, skeleton, key times and SHA-256.",
  { name },
  async (p) => (await inspect(p.name)).info,
);
tool(
  "read_key",
  "Read one saved skeletal pose in local bone order.",
  { name, frame: z.number().int().min(0) },
  async (p) => {
    const a = await inspect(p.name);
    const key = a.clip?.keys.find((k) => k.t === p.frame);
    if (!key) throw Error("No skeletal key at this frame");
    return { bones: a.info.bones, key };
  },
);
tool(
  "verify_export",
  "Run Babylon skeleton and every-frame checks for clips or structural checks for GLB.",
  { name },
  async (p) => (await inspect(p.name, true)).info,
);
tool(
  "install_export",
  "Verify then copy exactly one export into a new folder in the configured game directory. Use sha256 from inspect_export. Does not edit game logic.",
  { name, sha256: z.string().regex(/^[0-9a-f]{64}$/) },
  async (p) => {
    const a = await inspect(p.name, true);
    if (a.info.sha256 !== p.sha256)
      throw Error("Inspect the current version first");
    if (process.env.POSEFUSE_READONLY === "1") throw Error("Read only");
    await mkdir(target, { recursive: true });
    const root = await realpath(target);
    const stage = await mkdtemp(join(root, ".pending-"));
    const folder = join(root, "PoseFuse-" + randomUUID());
    for (const [file, bytes] of a.files) {
      if (file.includes("/")) await mkdir(join(stage, file.split("/")[0]));
      await writeFile(join(stage, file), bytes, { flag: "wx" });
    }
    await rename(stage, folder);
    return {
      folder,
      files: a.files.map(([file]) => file),
      sha256: a.info.sha256,
    };
  },
  false,
);
for (const [method, spec] of Object.entries(liveTools)) {
  tool(
    method,
    spec.description,
    spec.schema,
    async (args) => {
      if (spec.write && process.env.POSEFUSE_READONLY === "1")
        throw Error("Read only");
      const port = Number(process.env.POSEFUSE_PORT || 5186);
      const res = await fetch(
        "http://127.0.0.1:" + port + "/__posefuse/command",
        {
          method: "POST",
          headers: {
            "x-posefuse": identity(),
            "content-type": "application/json",
          },
          redirect: "error",
          signal: AbortSignal.timeout(25000),
          body: JSON.stringify({
            method,
            args,
            client: server.server.getClientVersion()?.name ?? "MCP",
          }),
        },
      ).catch(() => {
        if (method === "get_status") return null;
        throw Error(
          "Open PoseFuse and enable Settings → Integrations → Live MCP",
        );
      });
      if (!res)
        return {
          status: "offline",
          next: "Start PoseFuse and enable Live MCP",
        };
      const reply = await res.json();
      if (method === "get_status" && reply.error)
        return { status: "unavailable", next: reply.error };
      if (reply.error) throw Error(reply.error);
      return reply.result;
    },
    !spec.write,
  );
}
await server.connect(new StdioServerTransport());
