import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const b = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  const errors = [];
  const p = await b.newPage({
    viewport: { width: 1366, height: 768 },
    deviceScaleFactor: 1.25,
  });
  p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  await p.goto(process.env.ECHO_URL);
  await p.click("#ru");
  await p.waitForSelector(".equip", { state: "attached" });
  await p.click("#newProject");
  await p.locator("dialog input").first().fill("Motion");
  await p.click("dialog .primary");
  await p.waitForSelector("#welcome", { state: "hidden" });
  const folder = path.join(process.env.POSEFUSE_PROJECTS, "Personal");
  const file = path.join(folder, "Motion.keyframe.json");
  const doc = () => JSON.parse(fs.readFileSync(file));
  assert.equal(doc().models.length, 1);
  await p.click("#key");
  await p.getByText("Взять позу прицеливания").click();
  await p.click("#key");
  await p.getByText("Ладонь", { exact: true }).click();
  await p.click("#key");
  await p.keyboard.press("Shift+ArrowLeft");
  await p.keyboard.press("Shift+ArrowLeft");
  assert.match(await p.innerText("#time"), /^15 /);
  async function save() {
    const wait = p.waitForResponse(
      (r) =>
        r.url().endsWith("/__keyframe") &&
        r.request().postDataJSON().action === "save",
    );
    await p.keyboard.press("Control+s");
    const r = await wait;
    assert(r.ok(), await r.text());
    await p.waitForTimeout(150);
    return doc().state;
  }
  const initial = await save();
  assert.equal(initial.keys.length, 3);
  assert(fs.readdirSync(folder).some((n) => n.endsWith(".bak")));
  await p.click("#ghostToggle");
  await p.check("#ghostNext");
  await p.waitForSelector('#onion[data-prev="0"][data-next="30"]');
  await p.screenshot({ path: "onion-review.jpg" });
  const after = await save();
  assert.deepEqual(after.keys, initial.keys);
  assert.deepEqual(after.p, initial.p);
  async function glb() {
    const [d] = await Promise.all([
      p.waitForEvent("download", { timeout: 60000 }),
      p.evaluate(() => document.getElementById("export").click()),
    ]);
    const bytes = fs.readFileSync(await d.path());
    const data = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
    return {
      nodes: data.nodes.length,
      skins: data.skins.length,
      tracks: data.animations.map((a) => a.channels.length),
      data: bytes.subarray(28 + bytes.readUInt32LE(12)),
    };
  }
  const withGhost = await glb();
  await p.click("#ghostToggle");
  const normal = await glb();
  assert.equal(withGhost.skins, 1);
  assert.equal(withGhost.nodes, normal.nodes);
  assert.deepEqual(withGhost.tracks, normal.tracks);
  assert(withGhost.data.equals(normal.data));
  console.log("Ghost isolation OK", normal.nodes, normal.skins);
  await p.locator("#hand input").first().fill("63");
  const curls = await p
    .locator("#hand input")
    .evaluateAll((list) => list.map((i) => Number(i.value)));
  assert(
    curls.every((v) => Math.abs(v - 63) < 2),
    String(curls),
  );
  const draft = await save();
  await p.click("#curve");
  await p.getByText("Предпросмотр", { exact: true }).click();
  await p.waitForTimeout(250);
  await p.getByText("Отмена", { exact: true }).click();
  await p.waitForTimeout(150);
  assert.deepEqual((await save()).p, draft.p);
  await p.click("#curve");
  await p.locator("#intensity").fill("42");
  await p.click("dialog .primary");
  const smooth = await save();
  assert.equal(smooth.strength, 0.42);
  assert.deepEqual(smooth.keys, initial.keys);
  await p.click("#projectName");
  await p.fill("dialog input", "Renamed");
  await p.click("dialog .primary");
  await p.waitForFunction(
    () => document.querySelector("#projectName").textContent === "Renamed",
  );
  await p.click("#home");
  await p.click("#recent button");
  await p.waitForSelector("#welcome", { state: "hidden" });
  assert.equal(await p.locator("em").count(), 3);
  await p.click("#prefs");
  await p.getByText("Плагины и согласия").click();
  await p.getByText("Включить плагин").click();
  await p.getByText("Проекты", { exact: true }).click();
  await p.selectOption("#opt-autosave", "10");
  await p.getByText("Готово").click();
  await p.click("#next");
  await p.click("#more");
  await p.getByText(/Удержать позу/).click();
  assert.equal(await p.locator("em").count(), 5);
  await p.click("#prefs");
  await p.getByText("Плагины и согласия").click();
  await p.getByText("Отключить и отозвать согласие").click();
  await p.getByText("Интерфейс", { exact: true }).click();
  await p.selectOption("#opt-language", "en");
  await p.selectOption("#opt-zoom", "125");
  await p.selectOption("#opt-theme", "contrast");
  await p.getByText("Done", { exact: true }).click();
  await p.setViewportSize({ width: 1100, height: 740 });
  await p.waitForTimeout(300);
  await p.screenshot({ path: "dpi-review.jpg" });
  await p.click("#more");
  assert.equal(await p.getByText(/Удержать позу/).count(), 0);
  await p.keyboard.press("Escape");
  await p.waitForFunction(
    () =>
      document
        .getElementById("status")
        .textContent.includes("Recovery copy saved"),
    null,
    { timeout: 22000 },
  );
  await p.reload();
  await p.click("#recover");
  await p.waitForSelector("#welcome", { state: "hidden" });
  assert.equal(await p.locator("em").count(), 5);
  console.log("Autosave, recovery and unsaved pose retention OK");
  assert.deepEqual(errors, []);
  console.log("Projects, backups, smoothing, consent, en, scaling OK");
} finally {
  await b.close();
}
