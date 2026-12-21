import { liveBridge } from "./live.mjs";
import { delivery } from "./delivery.mjs";
import { workspace } from "./projects.mjs";
import { createHash, randomUUID } from "node:crypto";
import { readdir, writeFile, readFile, mkdir } from "node:fs/promises";
import { validate } from "../src/game/contract.ts";
export function configureServer(server) {
  workspace(server);
  delivery(server);
  liveBridge(server);
  server.middlewares.use("/__echo/health", (_, res) =>
    res.end("PoseFuse Studio"),
  );
  server.middlewares.use("/__echo/clips", async (_, res) => {
    const names = await readdir("game/animations").catch(() => []);
    res.setHeader("Cache-Control", "no-store");
    res.end(
      JSON.stringify(
        names
          .filter((n) => n.endsWith(".echoanim.json"))
          .sort(
            (a, b) => Number(b.split("-").at(-2)) - Number(a.split("-").at(-2)),
          )
          .map((n) => "game/animations/" + n),
      ),
    );
  });
  server.middlewares.use("/__echo/save", async (req, res) => {
    try {
      const host = req.headers.host;
      if (
        req.method !== "POST" ||
        !/^(localhost|127\.0\.0\.1):\d+$/.test(host) ||
        req.headers.origin !== "http://" + host ||
        req.headers["content-type"] !== "application/json"
      ) {
        res.statusCode = 403;
        return res.end();
      }
      let size = 0;
      const parts = [];
      for await (const chunk of req) {
        if ((size += chunk.length) > 160 * 1024 * 1024)
          throw Error("Размер превышает 160 МБ");
        parts.push(chunk);
      }
      const { clip, model } = JSON.parse(Buffer.concat(parts));
      validate(clip);
      const bytes = Buffer.from(model, "base64");
      if (createHash("sha256").update(bytes).digest("hex") !== clip.modelId)
        throw Error("Неверный идентификатор модели");
      const asset = "game/models/" + clip.modelId + "." + clip.extension;
      await mkdir("game/models", { recursive: true });
      await mkdir("game/animations", { recursive: true });
      try {
        await writeFile(asset, bytes, { flag: "wx" });
      } catch (e) {
        if (e.code !== "EEXIST" || !(await readFile(asset)).equals(bytes))
          throw e;
      }
      const path =
        "game/animations/" +
        clip.name +
        "-" +
        Date.now() +
        "-" +
        randomUUID().slice(0, 6) +
        ".echoanim.json";
      await writeFile(path, JSON.stringify(clip, null, 2), {
        flag: "wx",
      });
      res.end(path);
    } catch (e) {
      res.statusCode = 400;
      res.end(e.message);
    }
  });
}
