import { readFile } from "node:fs/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { chromium } from "playwright";
import { createServer } from "vite";
import { resolve } from "node:path";
import { writeFile, unlink } from "node:fs/promises";
import assert from "node:assert/strict";
const vite = await createServer({
  server: { host: "127.0.0.1", port: 5198, strictPort: true, hmr: false },
});
await vite.listen();
const b = await chromium.launch({
  args: process.env.CI || process.platform !== "win32" ? ["--enable-unsafe-swiftshader"] : ["--enable-gpu", "--use-angle=d3d11"],
});
const c = new Client({ name: "PoseFuse QA", version: "1.0" });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
p.setDefaultTimeout(12000);
p.on("dialog", (d) => d.accept());
const errors = [];
p.on("pageerror", (e) => {
  errors.push(e);
  console.error(e);
});
try {
  await c.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [resolve("mcp.mjs")],
      env: { ...process.env, POSEFUSE_PORT: "5198" },
    }),
  );
  const call = async (name, args = {}, fail = false) => {
    const reply = await c.callTool({ name, arguments: args });
    const first = reply.content[0];
    if (fail) {
      assert(reply.isError);
      console.log("Rejected", first.text.slice(0, 100));
      return;
    }
    if (reply.isError) throw Error(first.text);
    if (first.type === "image") return Buffer.from(first.data, "base64");
    return JSON.parse(first.text);
  };
  await p.goto("http://127.0.0.1:5198");
  await p.click("#ru");
  await p.click("#demo");
  await call("get_scene", {}, true);
  await p.click("#prefs");
  await p.locator(".categories button").last().click();
  await p.click("#liveSwitch");
  await p.waitForSelector("#liveStatus[data-state=ready]");
  let scene = await call("get_scene");
  console.log("Scene", scene.nodes.length, scene.sources.length);
  await p.screenshot({ path: "live-settings.jpg" });
  await p.keyboard.press("Escape");
  const get = () => call("get_scene");
  const act = async (method, args = {}) =>
    call(method, { revision: (await get()).revision, ...args });
  const hero = await readFile("public/Hero.glb");
  const len = hero.readUInt32LE(12),
    gltf = JSON.parse(hero.subarray(20, 20 + len));
  gltf.buffers[0].uri = "rig.bin";
  await p.setInputFiles("#files", [
    {
      name: "Hero.gltf",
      mimeType: "model/gltf+json",
      buffer: Buffer.from(JSON.stringify(gltf)),
    },
    {
      name: "rig.bin",
      mimeType: "application/octet-stream",
      buffer: hero.subarray(28 + len),
    },
  ]);
  await p.click("dialog .primary");
  await p.waitForFunction(() =>
    document.getElementById("status").textContent.includes("Hero.gltf"),
  );
  console.log("glTF + BIN OK");
  await p.fill("#clipname","QA_Layers");await p.keyboard.press("Tab");
  const initial = await get();
  assert.equal((await act("get_skeleton")).length, 53);
  const finger = initial.nodes.find((n) => n.name === "DEF-f_index.02.R").id;
  await act("create_keyframe", { frame: 0 });
  await act("create_keyframe", { frame: 60 });
  await act("create_animation_layer", { name: "Index", mask: [finger] });
  await act("create_keyframe", { frame: 0 });
  await act("set_bone_transform", { edit: { id: finger, rotate: [35, 0, 0] } });
  await act("create_keyframe", { frame: 60 });
  const pose = () => act("get_pose", { frame: 60, ids: [finger, 39] });
  const full = await pose();
  await act("update_animation_layer", {
    layer: 1,
    changes: { enabled: false },
  });
  const base = await pose();
  assert.notDeepEqual(base[0].local, full[0].local);
  assert.deepEqual(base[1].local, full[1].local);
  await act("update_animation_layer", {
    layer: 1,
    changes: { enabled: true, weight: 0.5 },
  });
  const half = await pose();
  assert.notDeepEqual(half[0].local, full[0].local);
  assert.notDeepEqual(half[0].local, base[0].local);
  console.log("Mask and weight OK");
  await act("create_animation_layer", { name: "Second", mask: [39] });
  await act("create_keyframe", { frame: 0 });
  await act("set_bone_transform", { edit: { id: 39, rotate: [0, 15, 0] } });
  await act("create_keyframe", { frame: 60 });
  const both = await pose();
  assert.deepEqual(both[0].local, half[0].local);
  assert.notDeepEqual(both[1].local, half[1].local);
  const data = await p.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 8;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ff7744";
    ctx.fillRect(0, 0, 8, 8);
    return canvas.toDataURL();
  });
  const texture = (await act("import_texture", { data })).result.id;
  const mat = (await act("list_assets")).result.materials[0].id;
  await act("assign_texture", { id: mat, texture, slot: "base" });
  await act("update_material", {
    id: mat,
    changes: { roughness: 0.7, metallic: 0.15 },
  });
  await act("validate_assets");
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    p.evaluate(() => document.getElementById("download").click()),
  ]);
  await p.setInputFiles(
    "#project",
    await download
      .path()
      .then(async (path) => ({
        name: "sample.json",
        mimeType: "application/json",
        buffer: await readFile(path),
      })),
  );
  await p.waitForTimeout(1400);
  assert.deepEqual(await pose(), both);
  assert.equal(
    (await act("inspect_material", { id: mat })).result.base,
    texture,
  );
  await p.click("#author summary");
  await p.waitForTimeout(300);
  await p.screenshot({ path: "alpha.jpg" });
  const glb = await act("export_project_assets");
  const buf = await readFile(glb.path);
  const model = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)));
  assert(model.images.length > 0);
  const clip = await act("save_animation", { bone: finger });
  console.log("Roundtrip and GLB", glb.path, clip.path);
  assert.equal(JSON.parse(await readFile(clip.path)).keys.length, 121);
  const viewer = await b.newPage();
  await viewer.goto(
    "http://127.0.0.1:5198/?play=" + encodeURIComponent(clip.path),
  );
  await viewer.getByText(/53 костей/).waitFor({ timeout: 18000 });
  const a = await viewer.innerText("body");
  await viewer.waitForTimeout(400);
  assert.notEqual(await viewer.innerText("body"), a);
  await viewer.close();
  console.log("Runtime playback OK");
  await p.click("#liveBadge");
  await p.check(".livePanel input[type=checkbox]");
  await call(
    "create_keyframe",
    { revision: (await get()).revision, frame: 80 },
    true,
  );
  await p.uncheck(".livePanel input[type=checkbox]");
  await p.click("#liveSwitch");
  await call("get_scene", {}, true);
  assert.deepEqual(errors, []);
} catch (e) {
  console.log((await p.innerText("body")).slice(-640));
  throw e;
} finally {
  await c.close();
  await b.close();
  await vite.close();
}
