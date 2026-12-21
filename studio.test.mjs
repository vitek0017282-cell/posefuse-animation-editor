import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on("pageerror", (e) => console.log(e.message));
  p.on("dialog", (d) => d.accept());
  p.setDefaultTimeout(12000);
  await p.goto(process.env.ECHO_URL || "http://127.0.0.1:5186");
  await p.waitForSelector("#welcome:not([inert])");
  const shot = async (name) => {
    await p.waitForTimeout(320);
    await p.screenshot({ path: "studio-" + name + ".jpg" });
  };
  await shot("home");
  await p.click("#ru");
  await p.click("#en");
  await p.click("#newProject");
  await p.locator("dialog input").first().fill("Bad?");
  assert(await p.isDisabled("dialog .primary"));
  await p
    .locator("dialog input")
    .first()
    .fill("StudioQA_" + Date.now());
  await shot("modal");
  await p.click("dialog .primary");
  await p.waitForSelector("#welcome", { state: "hidden" });
  await p.click("#key");
  await p.click("#pose");
  await p.click("#animate");
  await shot("work");
  await p.keyboard.press("Control+s");
  await p.waitForTimeout(650);
  await p.click("#home");
  await p.waitForSelector("#recent article");
  await shot("recent");
  await p.goto(process.env.ECHO_URL || "http://127.0.0.1:5186");
  await p.click("#ru");
  await p.setViewportSize({ width: 1100, height: 740 });
  await shot("ru");
  await p.click("#recent article button");
  await p.waitForSelector("#welcome", { state: "hidden" });
  await shot("ru-work");
  assert.equal(await p.locator("em").count(), 1);
  console.log("OK");
} finally {
  await b.close();
}
