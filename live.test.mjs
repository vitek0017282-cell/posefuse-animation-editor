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
  const hand = scene.nodes.find((n) => n.name === "DEF-hand.R"),
    id = hand.id;
  const source = scene.sources.find((a) => a.name === "Idle_Loop").id;
  const request = {
    revision: scene.revision,
    name: "QA_Live",
    start: 0,
    end: 90,
    keys: [
      { frame: 0, edits: [] },
      {
        frame: 30,
        edits: [
          {
            id,
            grip: 0.8,
            rotate: [15, 0, 0],
            target: hand.world.map((n, i) => (i === 1 ? n + 0.22 : n)),
          },
        ],
      },
      { frame: 90, edits: [] },
    ],
  };
  await call(
    "create_motion",
    {
      ...request,
      keys: [
        ...request.keys,
        { frame: 80, edits: [{ id: 9999, offset: [0, 1, 0] }] },
      ],
    },
    true,
  );
  assert.equal((await call("get_scene")).revision, scene.revision);
  const result = await call("create_motion", request);
  assert.equal(result.created, 3);
  assert.equal(await p.locator("#track em").count(), 3);
  await call("create_motion", request, true);
  const revision = result.revision;
  const pose = await call("sample_pose", { revision, frame: 30, ids: [id] });
  assert(pose[0].world[1] > hand.world[1] + 0.05);
  await call("preview_motion", { revision, frame: 30 });
  const jpg = await call("capture_view");
  assert(jpg.length > 5000);
  await writeFile("live-review.jpg", jpg);
  await p.keyboard.press("Control+z");
  assert.equal(await p.locator("#track em").count(), 0);
  scene = await call("get_scene");
  const motion = await call("create_motion", {
    ...request,
    revision: scene.revision,
    source,
    keys: [{ frame: 45, edits: [{ id, rotate: [0, 30, 0], grip: 0.7 }] }],
    blendIn: 12,
    blendOut: 12,
    sampleEvery: 3,
    interpolation: "linear",
  });
  assert.equal(motion.created, 31);
  const [first, last, near, peak] = [0, 90, 42, 45];
  const read = async (frame) =>
    (
      await call("sample_pose", { revision: motion.revision, ids: [id], frame })
    )[0];
  assert.deepEqual((await read(first)).local, (await read(last)).local);
  const q1 = (await read(near)).local.slice(3, 7),
    q2 = (await read(peak)).local.slice(3, 7);
  assert(Math.abs(q1.reduce((v, x, i) => v + x * q2[i], 0)) > 0.995);
  const sheet = await call("capture_view", {
    frames: [0, 12, 24, 45, 78, 90],
    revision: motion.revision,
  });
  await writeFile("live-poses.jpg", sheet);
  assert.equal((await call("get_scene")).revision, motion.revision);
  console.log("Layer continuity and contact sheet OK");
  const file = await call("export_motion", {
    format: "glb",
    revision: motion.revision,
  });
  assert(/^game\/exports\/QA_Live-\d+-[a-f0-9]+\.glb$/.test(file.path));
  await unlink(file.path);
  console.log("Live pose, IK, grip, preview, undo, source and GLB OK");
  const wave = await call("create_motion", {
    ...request,
    name: "QA_Wave",
    revision: motion.revision,
    source,
    replace: true,
    end: 120,
    sampleEvery: 2,
    interpolation: "linear",
    keys: [
      [0],
      [12, -0.44, 1.1, 0.26, 0],
      [34, -0.45, 1.64, 0.25, 10],
      [46, -0.59, 1.6, 0.24, -12],
      [60, -0.38, 1.64, 0.26, 16],
      [73, -0.57, 1.63, 0.25, -12],
      [86, -0.44, 1.61, 0.25, 8],
      [105, -0.49, 1.16, 0.28, 0],
      [120],
    ].map(([frame, x, y, z, tilt]) => ({
      frame,
      edits: x
        ? [{ id, target: [x, y, z], grip: 0.06, rotate: [0, 0, tilt] }]
        : [],
    })),
  });
  await writeFile(
    "live-wave.jpg",
    await call("capture_view", {
      revision: wave.revision,
      frames: [0, 12, 34, 46, 60, 105],
    }),
  );
  if (process.env.PF_EXAMPLE === "1") {
    const { mkdir, copyFile } = await import("node:fs/promises");
    await mkdir("examples", { recursive: true });
    const file = await call("export_motion", {
      format: "glb",
      revision: wave.revision,
    });
    assert(/^game\/exports\/QA_Wave-\d+-[a-f0-9]+\.glb$/.test(file.path));
    await copyFile(file.path, "examples/Hero_Wave.glb");
    await unlink(file.path);
    const [project] = await Promise.all([
      p.waitForEvent("download"),
      p.evaluate(() => document.getElementById("download").click()),
    ]);
    const { readFile } = await import("node:fs/promises");
    const example = JSON.parse(await readFile(await project.path(), "utf8"));
    example.state.clipName = "Hero_Wave";
    await writeFile(
      "examples/Hero_Wave.keyframe.json",
      JSON.stringify(example),
    );
    await p.click("#output");
    await p.click("#stageMovie");
    const [video] = await Promise.all([
      p.waitForEvent("download", { timeout: 90000 }),
      p.click("#renderVideo"),
    ]);
    await video.saveAs(
      "examples/Hero_Wave." + video.suggestedFilename().split(".").at(-1),
    );
    console.log(await p.innerText("#status"));
  }
  await p.click("#liveBadge");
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
