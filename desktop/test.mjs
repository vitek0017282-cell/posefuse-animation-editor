import { _electron as electron } from "playwright";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { resolve, dirname, join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { readFile, realpath } from "node:fs/promises";
import { randomUUID } from "node:crypto";
function unpacked() {
  const folder = readdirSync("release").find(
    (n) =>
      /^(win|linux)(-arm64)?-unpacked$|^mac(-arm64)?$/.test(n) &&
      n.startsWith(
        { win32: "win", linux: "linux", darwin: "mac" }[process.platform],
      ) &&
      n.includes("arm64") === (process.arch === "arm64"),
  );
  if (!folder) throw Error("Build the unpacked desktop app first");
  return join(
    "release",
    folder,
    {
      win32: "PoseFuse.exe",
      linux: "posefuse",
      darwin: "PoseFuse.app/Contents/MacOS/PoseFuse",
    }[process.platform],
  );
}
const executablePath = resolve(process.argv[2] || unpacked());
const resources =
  process.platform === "darwin"
    ? resolve(dirname(executablePath), "../Resources")
    : join(dirname(executablePath), "resources");
// Windows may expose the temp directory under a short path. Both QA children
// must use the canonical spelling when they create and verify the same export.
const temp = await realpath(tmpdir());
const env = {
  ...process.env,
  TMPDIR: temp,
  TMP: temp,
  TEMP: temp,
  POSEFUSE_QA_ID: randomUUID(),
};
const app = await electron.launch({
  executablePath,
  cwd: temp,
  env,
  args: process.env.CI ? ["--enable-unsafe-swiftshader"] : [],
  timeout: 30000,
});
const client = new Client({ name: "Package QA", version: "1" });
try {
  const p = await app.firstWindow();
  p.setDefaultTimeout(process.env.CI ? 60000 : 20000);
  p.on("dialog", (d) => d.accept());
  p.on("pageerror", (e) => console.error(e));
  p.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 200));
  });
  await p.click("#ru");
  await p.click("#demo");
  assert.equal((await fetch("http://127.0.0.1:5186/__echo/clips")).status, 403);
  await p.setInputFiles("#files", {
    name: "ImportedHero.glb",
    mimeType: "model/gltf-binary",
    buffer: await readFile("public/Hero.glb"),
  });
  await p.click("dialog .primary");
  await p.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("ImportedHero.glb"),
  );
  await p.click("#prefs");
  await p.locator(".categories button").last().click();
  await p.click("#liveSwitch");
  await p.waitForSelector("#liveStatus[data-state=ready]");
  await p.keyboard.press("Escape");
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [join(resources, "bridge", "mcp.mjs")],
      cwd: temp,
      env,
    }),
  );
  const call = async (name, args = {}) => {
    const r = await client.callTool({ name, arguments: args });
    assert(!r.isError, r.content[0].text);
    return JSON.parse(r.content[0].text);
  };
  console.log((await client.listTools()).tools.length, "tools");
  const scene = await call("get_scene");
  console.log(scene.nodes.length, "nodes");
  assert(scene.nodes.length >= 53);
  assert.equal(await p.evaluate(() => typeof window.require), "undefined");
  await p.click("#key");
  await p.click("#hand button");
  await p.click("#key");
  assert.equal(await p.locator("#track em").count(), 2);
  const bone = scene.nodes.find((n) => n.name === "DEF-f_index.02.R").id;
  const clip = await call("save_animation", {
    bone,
    revision: (await call("get_scene")).revision,
  });
  await call("verify_export", { name: clip.path.split("/").pop() });
  console.log("Packaged verify_export passed");
  await p.screenshot({ path: "release/desktop.jpg" });
  await p.evaluate(() => document.getElementById("catalog").click());
  await p.getByRole("button", { name: /echoanim.json/ }).click();
  await p
    .frameLocator("dialog iframe")
    .getByText(/53 костей/)
    .waitFor();
  console.log("Runtime viewer OK");
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().forEach((w) => w.destroy()),
  );
  await new Promise((resolve) => setTimeout(resolve, 700));
  assert.equal((await call("get_status")).status, "offline");
  console.log("Shutdown and offline status OK");
  console.log("Hero and two keys OK");
} finally {
  await client.close();
  await app
    .evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().forEach((w) => w.destroy()),
    )
    .catch(() => {});
  await app.close().catch(() => {});
}
