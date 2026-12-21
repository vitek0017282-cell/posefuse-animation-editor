import {
  readFile,
  writeFile,
  mkdir,
  readdir,
  lstat,
  realpath,
} from "node:fs/promises";
import { randomUUID, createHash } from "node:crypto";
import path from "node:path";
export const digest = (b) => createHash("sha256").update(b).digest("hex");
export function checkScene(b) {
  if (
    b.length < 24 ||
    b.toString("ascii", 0, 4) !== "glTF" ||
    b.readUInt32LE(4) !== 2 ||
    b.readUInt32LE(8) !== b.length ||
    b.toString("ascii", 16, 20) !== "JSON"
  )
    throw Error("Invalid GLB");
  const doc = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  const anim = doc.animations?.find((a) => a.name === "PoseFuse");
  if (
    !anim?.channels?.length ||
    [...(doc.images ?? []), ...(doc.buffers ?? [])].some(
      (r) => r.uri && !r.uri.startsWith("data:"),
    )
  )
    throw Error("Expected self-contained animated PoseFuse GLB");
  return {
    tracks: anim.channels.length,
    nodes: doc.nodes.length,
    skins: doc.skins?.length ?? 0,
  };
}
export function delivery(server) {
  server.middlewares.use("/__echo/scene", async (req, res) => {
    try {
      const host = req.headers.host;
      if (
        req.method !== "POST" ||
        !/^(localhost|127\.0\.0\.1):\d+$/.test(host) ||
        req.headers.origin !== "http://" + host ||
        req.headers["content-type"] !== "model/gltf-binary"
      )
        throw Error("Local editor required");
      const name = decodeURIComponent(req.headers["x-name"] ?? "");
      if (!/^[\p{L}\p{N}_-]{1,48}$/u.test(name))
        throw Error("Invalid clip name");
      const parts = [];
      let total = 0;
      for await (const p of req) {
        if ((total += p.length) > 160 * 1024 * 1024)
          throw Error("160 MB limit");
        parts.push(p);
      }
      const b = Buffer.concat(parts);
      checkScene(b);
      const file =
        "game/exports/" +
        name +
        "-" +
        Date.now() +
        "-" +
        randomUUID().slice(0, 6) +
        ".glb";
      await mkdir("game/exports", { recursive: true });
      await writeFile(file, b, { flag: "wx" });
      res.end(file);
    } catch (e) {
      res.statusCode = 400;
      res.end(e.message);
    }
  });
}
export async function readAsset(folder, name) {
  if (!/^[\p{L}\p{N}_-]+\.(?:echoanim\.json|glb|gltf)$/u.test(name))
    throw Error("Invalid asset name");
  const file = path.resolve(folder, name);
  if ((await realpath(file)) !== file || !(await lstat(file)).isFile())
    throw Error("Regular project files only");
  return readFile(file);
}
export async function catalog() {
  const files = [];
  for (const [folder, suffix] of [
    ["game/animations", ".echoanim.json"],
    ["game/exports", ".glb"],
  ]) {
    for (const name of await readdir(folder).catch((e) => {
      if (e.code === "ENOENT") return [];
      throw e;
    })) {
      if (!name.endsWith(suffix) || /^QA_/i.test(name)) continue;
      const stat = await lstat(path.join(folder, name));
      if (stat.isFile())
        files.push({ name, modified: stat.mtimeMs, bytes: stat.size });
    }
  }
  return files.sort((a, b) => b.modified - a.modified);
}
