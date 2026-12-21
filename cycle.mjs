import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1550, height: 950 } });
  p.on("pageerror", (e) => console.log(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 200));
  });
  p.on("dialog", (d) => d.accept());
  await p.goto(process.env.ECHO_URL ?? "http://127.0.0.1:5186");
  await p.click("#ru");
  await p.click("#demo");
  await p.waitForSelector("#markers button", { state: "attached" });
  console.log("initial", await p.innerText("#status"));
  await Promise.all([
    p.waitForEvent("dialog"),
    p.setInputFiles("#files", "public/Hero.glb"),
    p.click("dialog .primary"),
  ]);
  await p.waitForTimeout(1200);
  console.log(await p.innerText("#status"));
  await p
    .locator("#tree button")
    .and(p.locator('[title="DEF-f_index.02.R"]'))
    .click();
  await p.fill("#clipname", "QA_Index");
  await p.locator("canvas").focus();
  await p.keyboard.press("Space");
  await p.locator("#fields input").nth(3).fill("45");
  await p.keyboard.press("Tab");
  await p.locator("canvas").focus();
  await p.keyboard.press("Space");
  await p.click("#more");
  await p.getByText("Клип скелета", { exact: true }).last().click();
  await p.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("game/animations/"),
  );
  const s = await p.innerText("#status");
  console.log(s);
  await p.screenshot({ path: "cycle.jpg" });
  assert(s.includes("game/animations"));
  const file = s.split(" · ").at(-1);
  const c = JSON.parse(fs.readFileSync(file));
  assert.equal(c.keys.length, 2);
  assert.equal(c.bones.length, 53);
  await p.keyboard.press("Enter");
  await p.waitForTimeout(320);
  console.log("time", await p.innerText("#time"));
  await p.click("#play");
  await p.getByText("Взять позу прицеливания").click();
  await p.click("#fps");
  await p.waitForTimeout(700);
  await p.screenshot({ path: "preview-fps.jpg" });
  await p.goto(
    (process.env.ECHO_URL ?? "http://127.0.0.1:5186") +
      "/?play=" +
      encodeURIComponent(file),
  );
  await p.waitForFunction(() =>
    document.body.textContent.includes("53 костей"),
  );
  const a = await p.innerText("body");
  await p.waitForTimeout(400);
  const b = await p.innerText("body");
  assert.notEqual(a, b);
  console.log(a, b);
} finally {
  await browser.close();
}
