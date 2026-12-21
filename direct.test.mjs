import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const b = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(18000);
  const errors = [];
  p.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  p.on("dialog", (d) => d.accept());
  await p.goto(process.env.ECHO_URL || "http://127.0.0.1:5186");
  await p.click("#ru");
  await p.waitForSelector("#welcome:not([inert])");
  await p.screenshot({ path: "posefuse-start.jpg" });
  await p.click("#demo");
  const snapshot = async () => {
    const [dl] = await Promise.all([
      p.waitForEvent("download"),
      p.evaluate(() => document.getElementById("download").click()),
    ]);
    return JSON.parse(fs.readFileSync(await dl.path())).state;
  };
  async function drag(locator, x, y) {
    const box = await locator.boundingBox();
    assert(box);
    const a = box.x + box.width / 2,
      c = box.y + box.height / 2;
    await p.mouse.move(a, c);
    await p.mouse.down();
    await p.mouse.move(a + x, c + y, { steps: 8 });
    await p.mouse.up();
    await p.waitForTimeout(250);
  }
  const orig = await snapshot();
  await drag(p.locator('#markers button[title="DEF-hand.R"]'), 40, 60);
  const hand = await snapshot();
  assert.notDeepEqual(hand.p, orig.p);
  assert.equal(hand.t, 0);
  console.log(
    "Hand changed",
    hand.p.filter((v, i) => JSON.stringify(v) !== JSON.stringify(orig.p[i]))
      .length,
  );
  await p.screenshot({ path: "posefuse-editor.jpg" });
  const file = fs.readFileSync("public/Blaster.glb");
  await p.setInputFiles(
    "#files",
    ["First", "Second"].map((name) => ({
      name: name + ".glb",
      mimeType: "model/gltf-binary",
      buffer: file,
    })),
  );
  await p.click("dialog .primary");
  const row = (name) => p.locator('#tree button[title="' + name + '.glb"]');
  await row("First").click();
  await p.locator("#fields input").first().fill("-.6");
  await p.keyboard.press("Tab");
  await row("Second").click();
  await p.locator("#fields input").first().fill(".6");
  await p.keyboard.press("Tab");
  await row("First").click({ modifiers: ["Shift"] });
  await p.waitForSelector("#multi");
  const originalGroup = await snapshot();
  await p.keyboard.press("r");
  await p.click("#KeyZ");
  await drag(p.locator("#dragHandle"), 100, 0);
  const rotated = await snapshot();
  const changed = rotated.p
    .map((v, i) => Math.abs(v[1] - originalGroup.p[i][1]))
    .filter((x) => x > 0.001);
  assert.equal(changed.length, 2);
  assert(Math.abs(changed[0] - changed[1]) < 1e-5);
  await p.keyboard.press("Control+z");
  assert.deepEqual((await snapshot()).p, originalGroup.p);
  await p.keyboard.press("s");
  await p.fill("#batch input", "150");
  await p.keyboard.press("Enter");
  const scaled = await snapshot();
  assert.equal(
    scaled.p.filter((v, i) => Math.abs(v[7] - originalGroup.p[i][7]) > 0.01)
      .length,
    2,
  );
  await p.click("#undo");
  await p.click("#d");
  await p.click("#key");
  const a = await snapshot();
  await drag(p.locator("#dragHandle"), 42, -65);
  const c = await snapshot();
  const diff = c.p
    .map((v, i) => v.map((x, j) => x - a.p[i][j]))
    .filter((v) => v.some((x) => Math.abs(x) > 1e-6));
  console.log(
    "Group changes",
    diff.map((v) => v.slice(0, 3)),
  );
  assert.equal(diff.length, 2);
  assert(diff[0].every((x, j) => Math.abs(x - diff[1][j]) < 0.00001));
  assert.equal(c.t, 15);
  await p.click("#undo");
  assert.deepEqual((await snapshot()).p, a.p);
  await p.click("#redo");
  await p.click("#key");
  const out = await snapshot();
  assert.deepEqual(out.keys[0].p, a.p);
  assert.deepEqual(out.keys[1].p, c.p);
  await p.screenshot({ path: "posefuse-group.jpg" });
  const [clip] = await Promise.all([
    p.waitForEvent("download", { timeout: 60000 }),
    p.evaluate(() => document.getElementById("export").click()),
  ]);
  const data = fs.readFileSync(await clip.path());
  const gltf = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)));
  const group = gltf.animations.find((g) => g.name === "PoseFuse");
  const tracks = group.channels.map((c) => gltf.nodes[c.target.node].name);
  console.log("Animated GLB nodes", tracks);
  assert(tracks.includes("First.glb") && tracks.includes("Second.glb"));
  await p.click('#shelf button[title="First.glb"]');
  await p.keyboard.press("Backspace");
  assert.equal(await p.locator("#shelf button[data-index]").count(), 1);
  const [single] = await Promise.all([
    p.waitForEvent("download", { timeout: 60000 }),
    p.evaluate(() => document.getElementById("export").click()),
  ]);
  const bytes = fs.readFileSync(await single.path());
  const exported = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
  assert(!exported.nodes.some((n) => n.name === "First.glb"));
  assert(exported.nodes.some((n) => n.name === "Second.glb"));
  await p.keyboard.press("Control+z");
  await p.click("#allProps");
  await p.keyboard.press("Backspace");
  assert.equal(await p.locator("#shelf button").count(), 0);
  assert.equal((await snapshot()).p.length, orig.p.length);
  await p.keyboard.press("Control+z");
  assert.deepEqual((await snapshot()).keys, out.keys);
  await p.click('#track em[data-t="0"]');
  await p.keyboard.press("Backspace");
  assert.equal((await snapshot()).keys.length, 1);
  await p.keyboard.press("Control+z");
  await p.keyboard.press("Control+Shift+Backspace");
  await p.keyboard.press("Escape");
  assert.equal((await snapshot()).keys.length, 2);
  await p.keyboard.press("Control+Shift+Backspace");
  await p.click("dialog .primary");
  assert.equal((await snapshot()).keys.length, 0);
  await p.keyboard.press("Control+z");
  assert.deepEqual((await snapshot()).keys, out.keys);
  console.log("Group rotation, scale, removal and clear OK");
  assert.deepEqual(errors, []);
  console.log("Group, undo and key retention OK");
} finally {
  await b.close();
}
