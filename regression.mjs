import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "echo-qa-"));
try {
  const p = await browser.newPage({ viewport: { width: 1560, height: 960 } });
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("dialog", (d) =>
    d.message().includes("нет скелета") ? d.dismiss() : d.accept(),
  );
  await p.goto(process.env.ECHO_URL ?? "http://127.0.0.1:5186");
  await p.click("#ru");
  await p.click("#demo");
  await p.waitForSelector(".equip");
  const project = async (name) => {
    const [dl] = await Promise.all([
      p.waitForEvent("download"),
      p.evaluate(() => document.querySelector("#download").click()),
    ]);
    const file = path.join(dir, name + ".json");
    await dl.saveAs(file);
    return JSON.parse(fs.readFileSync(file));
  };
  await p.setInputFiles("#files", "public/Blaster.glb");
  await p.click("dialog .primary");
  await p.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("отклонена"),
  );
  assert.equal(await p.locator("#markers button").count(), 53);
  console.log("Rejected static");
  await p.fill("#filter", "DEF-hand.L");
  await p.locator("#tree button:visible").first().click();
  await p.fill("#filter", "");
  await p.getByText("Кулак", { exact: true }).click();
  await p
    .locator("#tree button")
    .and(p.locator('[title="DEF-hand.R"]'))
    .click();
  await p.getByText("Кулак", { exact: true }).click();
  const fist = await project("fist");
  await p.click("#undo");
  await p.click("#undo");
  const rest = await project("rest");
  const changes = fist.state.p.filter(
    (v, i) => JSON.stringify(v) !== JSON.stringify(rest.state.p[i]),
  );
  console.log("Finger transforms", changes.length);
  assert.equal(changes.length, 30);
  await p.click("#redo");
  await p.click("#redo");
  assert.deepEqual((await project("redo")).state.p, fist.state.p);
  await p.click(".equip");
  await p.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("закреплён"),
  );
  await p.keyboard.press("Space");
  await p.getByText("Ладонь", { exact: true }).click();
  await p.keyboard.press("Space");
  assert.equal(await p.locator("em").count(), 2);
  const diamond = await p.locator("em").last().boundingBox();
  const x = diamond.x + diamond.width / 2,
    y = diamond.y + diamond.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + 80, y, { steps: 4 });
  await p.mouse.up();
  assert.equal(await p.locator("em").last().getAttribute("data-t"), "25");
  const a = await project("weapon");
  assert.equal(a.models.length, 2);
  await p.click("#fps");
  await p.setInputFiles("#project", path.join(dir, "weapon.json"));
  await p.waitForFunction(
    () =>
      document.querySelector("#fps").classList.contains("on") &&
      document.querySelector("#name").title === "DEF-hand.R" &&
      document.querySelectorAll("em").length === 2,
  );
  const b = await project("reopened");
  assert.equal(b.state.split, true);
  assert.equal(b.state.selection, a.state.selection);
  assert.deepEqual(b.state.parents, a.state.parents);
  assert.deepEqual(b.state.camera, a.state.camera);
  assert.deepEqual(b.state.keys, a.state.keys);
  assert.deepEqual(b.state.p, a.state.p);
  console.log("Weapon reload, undo, redo, camera and retiming OK");
  await p.click("#more");
  await p.getByText("Клипы", { exact: true }).last().click();
  await p.locator("dialog button").nth(1).click();
  await p
    .frameLocator("iframe")
    .getByText(/53 костей/)
    .waitFor();
  console.log("Catalog OK");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
