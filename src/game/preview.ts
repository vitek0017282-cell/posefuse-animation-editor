import {
  ArcRotateCamera,
  Engine,
  HemisphericLight,
  Scene,
  Vector3 as V,
} from "@babylonjs/core";
import { load, read } from "../io";
import { validate, type Clip } from "./contract";
import { bindClip } from "./player";
// This entry deliberately creates a fresh actor without the editor or timeline.
export async function preview(path: string) {
  if (!/^game\/animations\/[\p{L}\p{N}_-]+\.echoanim\.json$/u.test(path))
    throw Error("Недопустимый путь");
  const c: Clip = await (await fetch("/" + path)).json();
  validate(c);
  const name = c.modelId + "." + c.extension;
  const data = await (await fetch("/game/models/" + name)).blob();
  const id = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await data.arrayBuffer()),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
  if (id !== c.modelId) throw Error("Неверная модель");
  const canvas = document.createElement("canvas"),
    caption = document.createElement("div");
  document.body.replaceChildren(canvas, caption);
  caption.style.cssText =
    "position:absolute;left:16px;top:16px;background:#111b;padding:10px";
  const engine = new Engine(canvas, true),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const camera = new ArcRotateCamera(
    "Review",
    Math.PI / 2,
    1.44,
    3,
    V.Up(),
    scene,
  );
  camera.minZ = 0.001;
  camera.attachControl(canvas, true);
  camera.wheelDeltaPercentage = 0.08;
  new HemisphericLight("Sky", new V(0.3, 1, 0.6), scene);
  const actor = await load(scene, { name, url: await read(data) });
  const { min, max } = actor.nodes[0].getHierarchyBoundingVectors(true);
  camera.setTarget(V.Center(min, max));
  camera.radius = V.Distance(min, max) * 1.25;
  const pose = bindClip(c, id, actor.joints);
  let seconds = 0;
  window.onresize = () => engine.resize();
  engine.runRenderLoop(() => {
    seconds =
      (seconds + engine.getDeltaTime() / 1000) % (c.durationFrames / c.fps);
    pose(seconds, true);
    scene.render();
    caption.textContent =
      c.name +
      " · " +
      c.bones.length +
      " костей · " +
      Math.floor(seconds * c.fps) +
      " / " +
      c.durationFrames;
  });
}
