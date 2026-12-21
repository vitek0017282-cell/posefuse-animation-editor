import connect from "connect";
import serveStatic from "serve-static";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { writeFileSync, rmSync, mkdirSync, lstatSync } from "node:fs";
import { join } from "node:path";
import { configureServer } from "../server/api.mjs";
import { readAsset } from "../server/delivery.mjs";
export async function listen(root, installed) {
  const middlewares = connect(),
    httpServer = createServer(middlewares);
  const browserKey = randomBytes(32).toString("hex");
  const token = randomBytes(32).toString("hex");
  const server = { middlewares, httpServer, token: installed ? token : null };
  const origin = "http://127.0.0.1:5186";
  const guard = () => {
    for (const dir of [
      "game",
      "game/animations",
      "game/models",
      "game/exports",
      "game/imports",
      "projects",
    ]) {
      mkdirSync(dir, { recursive: true });
      if (!lstatSync(dir).isDirectory())
        throw Error("Workspace directory or symlink rejected: " + dir);
    }
  };
  guard();
  middlewares.use((req, res, next) => {
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self' blob: data:; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws://127.0.0.1:5186 blob: data:; object-src 'none'; frame-ancestors 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'",
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (
      (installed &&
        req.url !== "/__posefuse/command" &&
        req.headers["x-posefuse-window"] !== browserKey) ||
      req.headers.host !== "127.0.0.1:5186" ||
      (req.headers.origin && req.headers.origin !== origin) ||
      (req.headers["sec-fetch-site"] &&
        !["same-origin", "none"].includes(req.headers["sec-fetch-site"]))
    ) {
      res.writeHead(403);
      return res.end();
    }
    if (req.method === "POST" || req.url.startsWith("/game/")) guard();
    next();
  });
  server.browserKey = installed ? browserKey : null;
  configureServer(server);
  middlewares.use("/game", async (req, res) => {
    try {
      const [, dir, name] = /^\/(animations|models)\/([^/]+)$/.exec(
        decodeURIComponent(req.url),
      );
      if (
        dir === "animations"
          ? !name.endsWith(".echoanim.json")
          : !/^\w{64}\.gl(b|tf)$/.test(name)
      )
        throw Error();
      res.end(await readAsset("game/" + dir, name));
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  middlewares.use(serveStatic(join(root, "dist")));
  await new Promise((resolve, reject) =>
    httpServer.once("error", reject).listen(5186, "127.0.0.1", resolve),
  );
  rmSync(".live-key", { force: true });
  writeFileSync(".live-key", token, { flag: "wx", mode: 0o600 });
  return {
    origin,
    browserKey,
    close() {
      server.stopLive();
      httpServer.close();
      httpServer.closeAllConnections();
      rmSync(".live-key", { force: true });
    },
  };
}
