import {
  Engine,
  Scene,
  Vector3 as V,
  Color4,
  ArcRotateCamera,
  FreeCamera,
  HemisphericLight,
  DirectionalLight,
  Viewport,
  GizmoManager,
  TransformNode,
  Matrix,
  Camera,
} from "@babylonjs/core";
export const $ = (id: string) => document.getElementById(id)!;
export const input = (id: string) => $(id) as HTMLInputElement;
export const say = (s: string) => ($("status").textContent = s);
const canvas = document.querySelector("canvas")!,
  engine = new Engine(canvas, true);
export const scene = new Scene(engine);
scene.useRightHandedSystem = true;
scene.clearColor = new Color4(0.093, 0.104, 0.119, 1);
export const orbit = new ArcRotateCamera(
  "Orbit",
  Math.PI / 2,
  0.64,
  5,
  V.Zero(),
  scene,
);
orbit.minZ = 0.001;
orbit.wheelDeltaPercentage = 0.08;
orbit.attachControl(canvas, true);
orbit.inputs.removeByType("ArcRotateCameraKeyboardMoveInput");
const fps = new FreeCamera("FPS", new V(0, 1.6, 0.16), scene);
fps.minZ = 0.08;
fps.fov = 1.3;
fps.setTarget(new V(0, 1.28, 1.2));
scene.activeCamera = orbit;
new HemisphericLight("Sky", new V(0, 1, 0), scene).intensity = 0.76;
new DirectionalLight("Key", new V(-1, -2, -1), scene).intensity = 0.98;
const gm = new GizmoManager(scene);
gm.usePointerToAttachGizmos = false;
gm.scaleRatio = 0.63;
export let batchMode = false;
export const activeTool = () => tool;
export function setBatch(on: boolean) {
  if (batchMode === on) return;
  batchMode = on;
  ($("local") as HTMLButtonElement).disabled = on;
  mode("d");
}
export const isDirect = () => tool === "d" || batchMode;
let tool = "d",
  local = true,
  split = false;
export function attach(n: TransformNode | null) {
  gm.attachToNode(n);
}
export function mode(id: string) {
  tool = id;
  $("view").classList.toggle("direct", isDirect());
  $("tip").textContent = isDirect()
    ? "Тяните объект · Shift + клик добавляет · Alt + ЛКМ вращает камеру"
    : "G · сдвиг   R · поворот   S · масштаб   D · тянуть";
  document.dispatchEvent(new Event("batch-tool"));
  gm.positionGizmoEnabled = !batchMode && id === "g";
  gm.rotationGizmoEnabled = !batchMode && id === "r";
  gm.scaleGizmoEnabled = !batchMode && id === "s";
  for (const g of [gm.gizmos.positionGizmo, gm.gizmos.rotationGizmo])
    if (g) g.updateGizmoRotationToMatchAttachedMesh = local;
  for (const k of ["d", "g", "r", "s"]) $(k).classList.toggle("on", k === id);
}
for (const id of ["d", "g", "r", "s"]) $(id).onclick = () => mode(id);
$("local").onclick = () => {
  local = !local;
  $("local").textContent = local ? "Локально" : "Глобально";
  mode(tool);
};
mode(tool);
$("fps").onclick = () => {
  split = !split;
  $("fps").classList.toggle("on", split);
  $("camera").hidden = !split;
  orbit.viewport = new Viewport(0, 0, split ? 0.57 : 1, 1);
  fps.viewport = new Viewport(0.57, 0, 0.43, 1);
  scene.activeCameras = split ? [orbit, fps] : null;
  scene.activeCamera = orbit;
  gm.utilityLayer.setRenderCamera(orbit);
};
for (const [i, title] of [
  "X",
  "Y",
  "Z",
  "FOV",
  "Наклон",
  "Поворот",
].entries()) {
  const label = document.createElement("label"),
    el = document.createElement("input");
  label.append(title, el);
  $("camera").append(label);
  el.type = "number";
  el.step = ".05";
  el.value = String(
    [...fps.position.asArray(), fps.fov, fps.rotation.x, fps.rotation.y][i],
  );
  el.oninput = () => {
    if (i < 3) fps.position[["x", "y", "z"][i] as "x" | "y" | "z"] = +el.value;
    else if (i === 3) fps.fov = Math.max(0.1, Math.min(3, +el.value));
    else fps.rotation[i === 4 ? "x" : "y"] = +el.value;
  };
}
export function project(n: TransformNode) {
  return V.Project(
    n.getAbsolutePosition(),
    Matrix.Identity(),
    orbit.getTransformationMatrix(),
    orbit.viewport.toGlobal(canvas.clientWidth, canvas.clientHeight),
  );
}
let limit = 60;
export function quality(scale: number, fps: number) {
  limit = fps;
  engine.setHardwareScalingLevel(scale);
  engine.resize();
}
export function run(fn: (dt: number) => void) {
  new ResizeObserver(() => engine.resize()).observe(canvas);
  let start = performance.now(),
    frames = 0;
  const info = engine.getGlInfo();
  $("perf").title = info.renderer;
  let last = 0,
    next = 0;
  engine.runRenderLoop(() => {
    const now = performance.now();
    if (!$("welcome").hidden) {
      last = 0;
      return;
    }
    if (limit && now + 0.5 < next) return;
    if (limit) {
      const step = 1000 / limit;
      next = (next > now - step ? next : now) + step;
    }
    const delta = last ? now - last : 0;
    last = now;
    frames++;
    const elapsed = performance.now() - start;
    if (elapsed >= 3000) {
      const value = Math.round((1000 * frames) / elapsed);
      $("perf").textContent = value + " FPS";

      start = performance.now();
      frames = 0;
    }
    fn(delta);
    scene.render();
  });
}
for (const [id, el] of [
  ["left", document.querySelector("aside")!],
  ["right", $("props")],
] as const)
  $(id).onclick = () => (el.hidden = !el.hidden);

export function cameraState() {
  return [...fps.position.asArray(), fps.fov, fps.rotation.x, fps.rotation.y];
}
export function setCamera(values: number[]) {
  document
    .querySelectorAll<HTMLInputElement>("#camera input")
    .forEach((el, i) => {
      el.value = String(values[i]);
      el.dispatchEvent(new Event("input"));
    });
}
