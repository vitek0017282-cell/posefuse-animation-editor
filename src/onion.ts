import { composed } from "./layers";
import { ChevronFirst, ChevronLast, createElement } from "lucide";
import {
  ArcRotateCamera,
  Color3,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { apply, type Key } from "./animation";
import { load, type Asset } from "./io";
import { scene, orbit, $, say } from "./stage";
import { tl, draw } from "./timeline";
import { button } from "./ui";

// Each layer owns a separate scene, mesh set, skeletons and materials. Only the engine is shared.
class Layer {
  world: Scene;
  camera: ArcRotateCamera;
  material: StandardMaterial;
  nodes: TransformNode[] = [];
  ready = false;
  last?: Key;
  constructor(assets: Asset[], color: string) {
    const world = (this.world = new Scene(scene.getEngine(), {
      virtual: true,
    }));
    world.useRightHandedSystem = true;
    world.autoClear = false;
    world.autoClearDepthAndStencil = false;
    this.camera = new ArcRotateCamera("ghost", 0, 0, 1, Vector3.Zero(), world);
    const m = (this.material = new StandardMaterial("ghost tint", world));
    m.disableLighting = true;
    m.emissiveColor = Color3.FromHexString(color);
    m.needDepthPrePass = true;
    this.build(assets).catch(() => {
      if (!world.isDisposed) say("Не удалось загрузить силуэт для этой модели");
    });
  }
  async build(assets: Asset[]) {
    for (const asset of assets) {
      const result = await load(this.world, asset);
      if (this.world.isDisposed) return;
      this.nodes.push(...result.nodes);
      result.groups.forEach((g) => g.dispose());
    }
    for (const mesh of this.world.meshes) {
      mesh.material = this.material;
      mesh.isPickable = false;
    }
    this.ready = true;
  }
  render(key: Key, parents: number[], alpha: number) {
    if (!this.ready || key.p.length !== this.nodes.length) return;
    if (this.last !== key) {
      this.nodes.forEach((n) => (n.parent = null));
      this.nodes.forEach((n, i) => (n.parent = this.nodes[parents[i]] ?? null));
      apply(this.nodes, key.p);
      this.last = key;
    }
    this.material.alpha = alpha;
    const c = this.camera;
    c.setTarget(orbit.target.clone());
    c.alpha = orbit.alpha;
    c.beta = orbit.beta;
    c.radius = orbit.radius;
    c.fov = orbit.fov;
    c.minZ = orbit.minZ;
    c.maxZ = orbit.maxZ;
    c.viewport = orbit.viewport.clone();
    this.world.render();
  }
}
let layers: (Layer | undefined)[] = [],
  signature = "";
export function clearGhosts() {
  layers.forEach((l) => l?.world.dispose());
  layers = [];
  signature = "";
}
export function adjacent(dir: number) {
  return dir < 0
    ? [...tl.keys].reverse().find((k) => k.t < tl.t)
    : tl.keys.find((k) => k.t > tl.t);
}
export function onion(
  models: Asset[],
  nodes: TransformNode[],
  seek: (t: number) => void,
) {
  const panel = document.createElement("details");
  panel.id = "onion";
  panel.innerHTML =
    '<summary>Соседние позы</summary><label><input type="checkbox" id="ghostOn">Предыдущая поза</label><label><input type="checkbox" id="ghostNext">Следующая поза</label><label>Непрозрачность<input type="range" min="5" max="80" id="ghostAlpha"><output></output></label>';
  $("props").insertBefore(panel, $("library"));
  const toggle = button("Силуэты", () => {
    prev.checked = !prev.checked;
    panel.open = true;
    update();
    if (prev.checked) panel.scrollIntoView({ block: "nearest" });
  });
  toggle.id = "ghostToggle";
  $("bones").after(toggle);
  const [prev, next, opacity] = panel.querySelectorAll("input");
  prev.checked = localStorage.ghostPrev === "1";
  next.checked = localStorage.ghostNext === "1";
  opacity.value = localStorage.ghostOpacity || "30";
  function update() {
    localStorage.ghostPrev = prev.checked ? "1" : "0";
    localStorage.ghostNext = next.checked ? "1" : "0";
    localStorage.ghostOpacity = opacity.value;
    toggle.classList.toggle("on", prev.checked);
    next.disabled = !prev.checked;
    panel.querySelector("output")!.textContent = opacity.value + "%";
    if (!prev.checked) clearGhosts();
    else if (!next.checked && layers[1]) {
      layers[1].world.dispose();
      layers[1] = undefined;
    }
  }
  panel.oninput = update;
  update();
  for (const dir of [-1, 1]) {
    const b = button(dir < 0 ? "◀ ◆" : "◆ ▶", () => {
      const k = adjacent(dir);
      if (!k) return say("В этом направлении ключей нет");
      seek(k.t);
      tl.selected = new Set([k.t]);
      draw();
      $("scroll").scrollLeft = Math.max(
        0,
        k.t * tl.zoom - $("scroll").clientWidth / 2,
      );
    });
    b.replaceChildren(createElement(dir < 0 ? ChevronFirst : ChevronLast));
    b.id = dir < 0 ? "backKey" : "aheadKey";
    b.title =
      dir < 0 ? "Предыдущий ключ · Shift+←" : "Следующий ключ · Shift+→";
    if (dir < 0) $("prev").before(b);
    else $("next").after(b);
  }
  scene.onAfterRenderObservable.add(() => {
    if (
      !prev.checked ||
      tl.playing ||
      !tl.keys.length ||
      scene.metadata?.comparing
    )
      return;
    const parents = nodes.map((n) => nodes.indexOf(n.parent as TransformNode));
    const sig = parents.join(",") + models.map((m) => m.name).join("|");
    if (sig !== signature) {
      clearGhosts();
      signature = sig;
    }
    for (const i of [0, 1]) {
      if (i && !next.checked) continue;
      const k = adjacent(i ? 1 : -1);
      if (!k) continue;
      const layer = (layers[i] ??= new Layer(
        [...models],
        i ? "#ff9871" : "#64ddff",
      ));
      if (layer.ready)
        layer.nodes.forEach((node, j) =>
          node.setEnabled(nodes[j].isEnabled(false)),
        );
      layer.render({ ...k, p: composed(k.t) }, parents, +opacity.value / 100);
      panel.dataset[i ? "next" : "prev"] = layer.ready ? String(k.t) : "";
    }
  });
}
