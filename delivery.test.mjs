import { chromium } from "playwright";
import { createServer } from "vite";
import { readFile, unlink } from "node:fs/promises";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5197, strictPort: true, hmr: false },
});
await server.listen();
const b = await chromium.launch(
  process.env.GPU
    ? { args: ["--enable-gpu", "--use-angle=d3d11"] }
    : { args: ["--enable-unsafe-swiftshader"] },
);
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on("pageerror", (e) => console.error(e));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 300));
  });
  p.setDefaultTimeout(15000);
  await p.goto("http://127.0.0.1:5197");
  await p.click("#ru");
  await p.click("#demo");
  await p.click("#key");
  await p.click("#key");
  await p.keyboard.press("Backspace");
  await p.keyboard.press("Backspace");
  assert.equal(await p.locator("#track em").count(), 0);
  console.log("backspace OK");
  await p.click("#makeProp");
  await p.selectOption("#shape", "cylinder");
  await p.click("dialog .primary");
  await p.waitForSelector("#shelf button[data-index]");
  await p.click("#shot");
  await p.locator("dialog button").nth(2).click();
  await p.fill("#clipname", "Probe" + Date.now());
  await p.fill("#end", "180");
  await p.fill("#step", "60");
  await p.keyboard.press("Tab");
  await p.click("#key");
  await p.locator("#fields input").first().fill("0.6");
  await p.keyboard.press("Tab");
  await p.click(".aimPose");
  await p.click("#key");
  await p.click("#key");
  await p.screenshot({ path: "delivery-studio.jpg" });
  await p.click("#output");
  await p.waitForTimeout(300);
  await p.screenshot({ path: "delivery-menu.jpg" });
  await p.click("#stageGLB");
  await p.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("game/exports/"),
  );
  const path = (await p.innerText("#status")).split(" · ").at(-1);
  assert(/^game\/exports\/Probe\d+-\d+-[a-f0-9]+\.glb$/.test(path));
  console.log("GLB", path);
  const bytes = await readFile(path);
  const g = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
  console.log(
    g.animations.map((a) => a.name),
    g.skins.length,
  );
  assert.deepEqual(
    g.animations.map((a) => a.name),
    ["PoseFuse"],
  );
  await p.click("#output");
  await p.click("#stageMovie");
  await p.selectOption("#movieSize", process.env.GPU ? "1920" : "640");
  await p.selectOption("#movieCamera", "turn");
  const dl = p.waitForEvent("download", { timeout: 45000 });
  await p.click("#renderVideo");
  const video = await dl;
  console.log(video.suggestedFilename(), await p.innerText("#status"));
  const buf = await readFile(await video.path());
  if (process.env.GPU)
    await video.saveAs(
      "render-test." + video.suggestedFilename().split(".").at(-1),
    );
  assert(buf.length > 2000);
  await p.evaluate(
    async (data) => {
      const v = document.createElement("video");
      v.muted = true;
      v.controls = true;
      v.src = data;
      v.style.display = "none";
      document.body.append(v);
      await v.play();
      await new Promise((resolve) => (v.onended = resolve));
      if (!v.videoWidth || v.duration < 0.45) throw Error("bad video");
    },
    "data:video/" +
      video.suggestedFilename().split(".").at(-1) +
      ";base64," +
      buf.toString("base64"),
  );
  console.log("decoded", buf.length);
  await p.evaluate(() => {
    const video = document.querySelector("video");
    video.style.cssText =
      "display:block;position:fixed;inset:0;width:100%;height:100%;z-index:999;background:black";
    video.controls = false;
    video.currentTime = 1.2;
  });
  await p.waitForTimeout(400);
  await p.screenshot({ path: "delivery-frame.jpg" });
  console.log(
    (
      await promisify(execFile)(
        process.execPath,
        ["mcp.test.mjs", path.split("/").at(-1)],
        { windowsHide: true },
      )
    ).stdout,
  );
  await unlink(path);
} catch (e) {
  for (const page of b.contexts().flatMap((c) => c.pages()))
    console.log((await page.innerText("body")).slice(-650));
  throw e;
} finally {
  await b.close();
  await server.close();
}
