import { WebSocketServer, WebSocket } from "ws";
import { createHash } from "node:crypto";
import { randomUUID } from "node:crypto";
import { liveTools } from "./live-tools.mjs";
import { z } from "zod";

export function liveBridge(server) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 5 * 1024 * 1024,
  });
  let peer, pending;
  function done(response) {
    if (!pending) return;
    clearTimeout(pending.timer);
    pending.res.end(JSON.stringify(response));
    pending = null;
  }
  server.httpServer.on("upgrade", (req, socket, head) => {
    if (req.url !== "/__posefuse/live") return;
    if (
      server.browserKey &&
      req.headers["x-posefuse-window"] !== server.browserKey
    )
      return socket.destroy();
    const host = req.headers.host;
    if (
      !/^(127\.0\.0\.1|localhost):\d+$/.test(host) ||
      req.headers.origin !== "http://" + host
    )
      return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => {
      if (peer?.readyState === WebSocket.OPEN)
        return ws.close(4001, "Another editor is active");
      peer = ws;
      ws.on("error", () => ws.terminate());
      ws.on("close", () => {
        if (peer === ws) {
          peer = null;
          done({ error: "Editor disconnected. Inspect before retrying." });
        }
      });
      ws.on("message", (raw) => {
        try {
          const reply = JSON.parse(raw.toString());
          if (ws === peer && pending && reply.id === pending.id) done(reply);
        } catch {
          ws.close(1003);
        }
      });
      ws.send(JSON.stringify({ ready: true }));
    });
  });
  server.stopLive = () => {
    peer?.terminate();
    wss.close();
  };
  server.httpServer.once("close", server.stopLive);
  server.middlewares.use("/__posefuse/command", async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    try {
      if (
        req.method !== "POST" ||
        req.headers.origin ||
        req.headers["sec-fetch-site"] ||
        req.headers["x-posefuse"] !==
          (server.token ||
            createHash("sha256").update(process.cwd()).digest("hex")) ||
        !/^127\.0\.0\.1:\d+$/.test(req.headers.host) ||
        !["127.0.0.1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress)
      )
        throw Error("Local stdio client required");
      if (peer?.readyState !== WebSocket.OPEN)
        throw Error("Enable Settings → Integrations → Live MCP in PoseFuse");
      if (pending) throw Error("Editor busy. Make one call at a time.");
      let size = 0;
      const parts = [];
      for await (const part of req) {
        if ((size += part.length) > 1024 * 1024)
          throw Error("Request too large");
        parts.push(part);
      }
      const { method, args, client } = JSON.parse(
        Buffer.concat(parts).toString(),
      );
      if (!Object.hasOwn(liveTools, method)) throw Error("Unknown command");
      const input = z.object(liveTools[method].schema).strict().parse(args);
      if (pending || peer?.readyState !== WebSocket.OPEN)
        throw Error("Editor unavailable");
      const id = randomUUID();
      const expires = Date.now() + 20000;
      peer.send(
        JSON.stringify({
          id,
          method,
          args: input,
          client: String(client).slice(0, 48),
          expires,
        }),
      );
      pending = {
        id,
        res,
        timer: setTimeout(
          () =>
            done({ error: "Timed out. Inspect the scene before retrying." }),
          21000,
        ),
      };
    } catch (e) {
      res.end(JSON.stringify({ error: e.message.slice(0, 800) }));
    }
  });
}
