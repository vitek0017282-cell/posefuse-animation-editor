import { initLive } from "./live";
import { director } from "./director";
import { outputs } from "./output";
import { studio, tr, friendly } from "./studio";
import { setBatch, batchMode, activeTool } from "./stage";
import { Trash2 } from "lucide";
import { direct, selection, axis, groupAxis, groupTransform } from "./direct";
import { isDirect } from "./stage";
import {
  createElement,
  Play,
  Pause,
  Bone,
  Box,
  ChevronDown,
  ChevronRight,
} from "lucide";
import { hand, closed } from "./hand";
import { projects } from "./projects";
import { onion, clearGhosts } from "./onion";
import { initPlugins } from "./plugins";
import { initSettings, options } from "./settings";
import { amount, strength, smoothing } from "./smooth";
import { ask, notify } from "./ui";
import "./catalog";
import { clearClipboard } from "./timeline";
import { alignAim } from "./aim";
import { publish } from "./publish";
import { bindIK, solve, disableIK } from "./ik";
import {
  TransformNode as Node,
  Quaternion as Q,
  Vector3 as V,
  AnimationGroup,
  Mesh,
} from "@babylonjs/core";
import { GLTF2Export } from "@babylonjs/serializers/glTF";

import {
  cameraState,
  setCamera,
  scene,
  orbit,
  project,
  run,
  attach,
  mode,
  $,
  input,
  say,
} from "./stage";
import { tl, draw, setup, position, ease, end } from "./timeline";
import { capture, apply, sample, bake, type Pose } from "./animation";
import { load, assets, download, type Asset } from "./io";
const nodes: Node[] = [],
  joints: Node[] = [],
  models: Asset[] = [],
  rest: Pose = [],
  groups: AnimationGroup[] = [];
let selected: Node,
  dirty = false,
  syncHand = () => {};
bindIK(() => selected, joints, change);
const removed = new Set<number>();
const visibleRoots = () => roots.filter((_, i) => !removed.has(i));
import { tracks, allTracks } from "./timeline";
import { composed, flattened, layerInfo, activate } from "./layers";
import {
  empty,
  materials,
  applySurface,
  validateSurface,
  checkImage,
  type MaterialEdit,
} from "./materials";
import { read } from "./io";
let surface = empty();
const snapshot = () =>
  structuredClone({
    strength: amount,
    split: $("fps").classList.contains("on"),
    selection: nodes.indexOf(selected),
    removed: [...removed],
    picked: [...selection].map((n) => nodes.indexOf(n)),
    targetKeys,
    chosenKeys: [...tl.selected],
    clipName: input("clipname").value,
    camera: cameraState(),
    orbitView: [
      orbit.alpha,
      orbit.beta,
      orbit.radius,
      orbit.fov,
      ...orbit.target.asArray(),
    ],
    parents: nodes.map((n) => nodes.indexOf(n.parent as Node)),
    keys: tracks.base,
    layers: tracks.layers,
    active: tracks.active,
    surface,
    t: tl.t,
    p: capture(nodes),
    end: end(),
    step: input("step").value,
    ease: ease(),
  });
type State = ReturnType<typeof snapshot>;
type Doc = { version: 1; models: Asset[]; state: State };
const past: State[] = [],
  future: State[] = [];
let unsaved = false;
function mark(flag: boolean) {
  unsaved = flag;
  $("state").classList.toggle("dirty", flag);
  window.poseFuse?.dirty(flag);
}
function change() {
  stop();
  dirty = true;
  past.push(snapshot());
  if (past.length > 60) past.shift();
  future.length = 0;
}
function restore(s: State) {
  disableIK();
  stop();
  strength(s.strength ?? 1);
  input("clipname").value = s.clipName ?? "Clip_01";
  if (s.camera) setCamera(s.camera);
  if (s.parents) {
    nodes.forEach((n) => (n.parent = null));
    nodes.forEach((n, i) => (n.parent = nodes[s.parents[i]] ?? null));
  }
  tracks.base = s.keys;
  tracks.layers = s.layers ?? [];
  tracks.active = s.active ?? 0;
  surface = s.surface ?? empty();
  applySurface(nodes, surface);
  renderTools();
  tl.t = s.t;
  apply(nodes, s.p);
  input("end").value = String(s.end);
  input("step").value = s.step;
  ($("ease") as HTMLSelectElement).selectedIndex = s.ease;
  tl.selected = new Set(
    (s.chosenKeys ?? []).filter((t) => tl.keys.some((k) => k.t === t)),
  );
  removed.clear();
  for (const i of s.removed ?? []) removed.add(i);
  syncObjects();
  if (nodes[s.selection]) {
    select(nodes[s.selection]);
    for (const i of s.picked ?? [])
      if (nodes[i] && !selection.has(nodes[i])) select(nodes[i], true);
    if (selected !== nodes[s.selection])
      select(nodes[s.selection], false, true);
  }
  targetKeys = s.targetKeys ?? false;
  draw();
  refresh();
}
function history(from: State[], to: State[]) {
  if (from.length) {
    dirty = true;
    to.push(snapshot());
    restore(from.pop()!);
  }
}
$("undo").onclick = () => history(past, future);
$("redo").onclick = () => history(future, past);
function stop() {
  tl.playing = false;
  $("play").replaceChildren(createElement(Play));
  groups.forEach((g) => {
    if (g.isPlaying) g.pause();
  });
}
function seek(t: number) {
  disableIK();
  stop();
  tl.t = Math.max(0, Math.min(end(), t));
  if (tracks.base.length) apply(nodes, composed(tl.t));
  position();
  refresh();
}
const edit = setup(seek, change);
$("key").onclick = () => {
  stop();
  const t = Math.round(tl.t);
  if (
    tl.keys.some((k) => k.t === t) &&
    !confirm(tr("Replace this key?", "Заменить этот ключ?"))
  )
    return;
  change();
  targetKeys = true;
  tl.keys = tl.keys
    .filter((k) => k.t !== t)
    .concat({ t, p: capture(nodes) })
    .sort((a, b) => a.t - b.t);
  tl.selected = new Set([t]);
  tl.t = Math.min(36000, t + Math.max(1, Math.round(+input("step").value)));
  if (tracks.active) apply(nodes, composed(t));
  input("end").value = String(Math.max(end(), tl.t));
  draw();
  $("scroll").scrollLeft = Math.max(
    0,
    tl.t * tl.zoom - $("scroll").clientWidth + 60,
  );
  say(
    tr("Key saved at ", "Поза сохранена на кадре ") +
      t +
      tr(" · Next pose at ", " · Следующая поза на ") +
      tl.t,
  );
};
$("play").onclick = () => {
  if (tl.playing) return stop();
  if (!tracks.base.length)
    return say(
      tr(
        "Press Space to save your first pose",
        "Сначала сохраните позу пробелом",
      ),
    );
  disableIK();
  stop();
  if (tl.t >= end()) tl.t = 0;
  tl.playing = true;
  $("play").replaceChildren(createElement(Pause));
};
$("loop").onclick = () => {
  $("loop").classList.toggle("on");
};
$("prev").onclick = () => {
  tl.selected.clear();
  seek(Math.round(tl.t) - 1);
  draw();
};
$("next").onclick = () => {
  tl.selected.clear();
  seek(Math.round(tl.t) + 1);
  draw();
};
const rows = new Map<Node, HTMLButtonElement>(),
  dots = new Map<Node, HTMLButtonElement>();
const folded = new Set<Node>();
function filterTree() {
  const q = input("filter").value.trim().toLowerCase();
  for (const [n, row] of rows) {
    row.hidden =
      !n.isEnabled() ||
      (q
        ? !(n.name + " " + friendly(n.name)).toLowerCase().includes(q)
        : [...folded].some((parent) => n.isDescendantOf(parent)));
  }
}
input("filter").oninput = filterTree;
function button(parent: string, title: string, fn: () => void) {
  const b = document.createElement("button");
  b.textContent = title;
  b.onclick = fn;
  $(parent).append(b);
  return b;
}
function select(n: Node, extend = false, keep = false) {
  if (!keep) {
    if (!extend) selection.clear();
    if (extend && selection.has(n) && selection.size > 1) {
      selection.delete(n);
      n = [...selection].at(-1)!;
    } else selection.add(n);
  }
  targetKeys = false;
  setBatch(selection.size > 1 && [...selection].every(isProp));
  if (selection.size > 1) mode("d");
  renderBatch();
  for (const b of $("shelf").querySelectorAll("button[data-index]"))
    b.setAttribute(
      "aria-pressed",
      String(selection.has(roots[+(b as HTMLElement).dataset.index!])),
    );
  $("multi").hidden = selection.size < 2;
  $("multi").textContent =
    tr("Selected: ", "Выбрано: ") +
    selection.size +
    tr(" · Keep one", " · Оставить один");
  $("multi").onclick = () => select(selected);
  disableIK();
  selected = n;
  attach(n);
  $("name").textContent = friendly(n.name);
  $("name").title = n.name;
  for (const [key, b] of [...rows, ...dots])
    b.classList.toggle("on", selection.has(key));
  syncHand = hand(
    selected,
    nodes,
    rigs.get(n)?.bones ?? [],
    rest,
    change,
    refresh,
    button,
  );
  refresh();
  mountMenu();
  renderTools();
}
const mount = document.createElement("div");
$("props").insertBefore(mount, $("camera"));
const roots: Node[] = [];
function mountMenu() {
  mount.replaceChildren();
  if (visibleRoots().length < 2 || batchMode) return;
  const menu = document.createElement("select");
  menu.style.maxWidth = "100%";
  mount.append(menu);
  for (const root of visibleRoots())
    if (
      root === selected ||
      (!selected.isDescendantOf(root) && !root.isDescendantOf(selected))
    )
      menu.add(new Option(root.name, String(nodes.indexOf(root))));
  const btn = document.createElement("button");
  btn.textContent = roots.includes(selected)
    ? "Отвязать объект"
    : "К выбранной кости";
  mount.append(btn);
  btn.onclick = () => {
    if (tracks.base.length)
      return say(
        tr(
          "Attach props before setting keys",
          "Настройте привязки до записи первого ключа",
        ),
      );
    const root = nodes[+menu.value];
    if (!root) return;
    change();
    if (roots.includes(selected)) selected.setParent(null);
    else {
      root.setParent(selected);
      root.position.setAll(0);
    }
    mountMenu();
    say(
      "Привязка обновлена. Для подгонки выберите корень объекта и нажмите G.",
    );
  };
}
function refresh() {
  if (!selected) return;
  syncHand();
  const r = selected.rotationQuaternion!.toEulerAngles().scale(180 / Math.PI);
  const vals = [
    ...selected.position.asArray(),
    ...r.asArray(),
    ...selected.scaling.asArray(),
  ];
  document
    .querySelectorAll<HTMLInputElement>("#fields input")
    .forEach((el, i) => {
      if (document.activeElement !== el) el.value = String(+vals[i].toFixed(3));
    });
}
for (const [i, title] of ["Сдвиг", "Угол °", "Размер"].entries()) {
  const l = document.createElement("label");
  l.append(title);
  $("fields").append(l);
  for (const axis of ["x", "y", "z"] as const) {
    const el = document.createElement("input");
    l.append(el);
    el.type = "number";
    el.title = axis.toUpperCase();
    el.step = i === 1 ? "1" : ".01";
    el.onchange = () => {
      change();
      if (i === 1) {
        const v = selected.rotationQuaternion!.toEulerAngles();
        v[axis] = (+el.value * Math.PI) / 180;
        selected.rotationQuaternion = Q.FromEulerVector(v);
      } else if (
        i === 0 &&
        selection.size > 1 &&
        ![...selection].some((n) => joints.includes(n))
      ) {
        const top = [...selection].filter(
          (n) => ![...selection].some((p) => n.isDescendantOf(p)),
        );
        const offset = V.Zero();
        offset[axis] = +el.value - selected.position[axis];
        const delta = selected.parent
          ? V.TransformNormal(offset, selected.parent.getWorldMatrix())
          : offset;
        for (const n of top)
          n.setAbsolutePosition(n.getAbsolutePosition().add(delta));
      } else selected[i ? "scaling" : "position"][axis] = +el.value;
      el.blur();
      refresh();
    };
  }
}
$("bones").classList.add("on");
$("bones").onclick = () => {
  $("markers").hidden = !$("bones").classList.toggle("on");
};
const rigs = new Map<Node, { asset: Asset; bones: Node[] }>();
async function add(
  a: Asset,
  result = undefined as Awaited<ReturnType<typeof load>> | undefined,
) {
  result ??= await load(scene, a);
  const punch = result.groups.find((g) => g.name === "Punch_Jab");
  for (const channel of punch?.targetedAnimations ?? []) {
    if (channel.animation.targetProperty !== "rotationQuaternion") continue;
    const value = channel.animation.getKeys()[0]?.value;
    if (value instanceof Q)
      closed.set(channel.target, value.clone().normalize());
  }
  const rig = { asset: a, bones: [...new Set(result.joints)] };
  result.nodes.forEach((n) => rigs.set(n, rig));
  clearClipboard();
  roots.push(result.nodes[0]);
  models.push(a);
  nodes.push(...result.nodes);
  joints.push(...result.joints);
  groups.push(...result.groups);
  const base = capture(result.nodes);
  rest.push(...base);
  allTracks()
    .flat()
    .forEach((k) => k.p.push(...base));
  past.length = future.length = 0;
  function visit(n: Node, depth: number) {
    const joint = joints.includes(n);
    const row = button("tree", friendly(n.name), () => select(n));
    row.onclick = (e) => select(n, e.shiftKey || e.ctrlKey);
    row.prepend(createElement(joint ? Bone : Box));
    row.style.paddingLeft = 4 + Math.min(56, depth * 4) + "px";
    if (n.getChildren().length) {
      const toggle = document.createElement("span");
      toggle.append(createElement(ChevronDown));
      row.prepend(toggle);
      toggle.onclick = (e) => {
        e.stopPropagation();
        if (folded.has(n)) folded.delete(n);
        else folded.add(n);
        toggle.replaceChildren(
          createElement(folded.has(n) ? ChevronRight : ChevronDown),
        );
        filterTree();
      };
    }
    row.title = n.name;
    rows.set(n, row);
    if (joint) {
      const dot = button("markers", "", () => {});
      dot.onclick = (e) => {
        if (!isDirect() || e.detail === 0) select(n, e.shiftKey);
      };
      dot.title = n.name;
      dots.set(n, dot);
    }
    n.getChildren().forEach((c) => {
      if (c instanceof Node && nodes.includes(c)) visit(c, depth + 1);
    });
  }
  result.nodes
    .filter((n) => !nodes.includes(n.parent as Node))
    .forEach((n) => visit(n, 0));
  for (const g of result.groups)
    button("clips", g.name.replaceAll("_", " "), () => {
      const playing = g.isPlaying;
      stop();
      if (!playing) g.play(true);
    });
  const aim = result.groups.find((g) => g.name === "Pistol_Aim_Neutral");

  if (aim) {
    const pose = button("clips", "Взять позу прицеливания", () => {
      stop();
      change();
      aim.start(false);
      aim.goToFrame(aim.from);
      aim.pause();
      refresh();
      if (rig.bones.some((n) => n.name === "DEF-hand.R")) alignAim(rig.bones);
    });
    document.getElementById("library")?.before(pose);
    if (!document.getElementById("library")) $("clips").prepend(pose);
    pose.className = "aimPose";
    if (rig.bones.some((n) => n.name === "DEF-hand.R")) {
      const equip = button("clips", "Взять бластер", async () => {
        if (tracks.base.length)
          return say(
            tr(
              "Equip the weapon before setting keys",
              "Сначала настройте оружие до записи ключей",
            ),
          );
        try {
          let weapon = visibleRoots().find((n) => n.name === "Blaster.glb");
          if (!weapon) {
            await add({ name: "Blaster.glb", url: "/Blaster.glb" });
            weapon = roots.at(-1);
          }
          pose.click();
          alignAim(rig.bones, weapon);
          select(rig.bones.find((n) => n.name === "DEF-hand.R")!);
          if (!$("fps").classList.contains("on")) $("fps").click();
          say(
            tr(
              "Blaster attached. Save the project to keep the weapon.",
              "Бластер закреплён. Клип сохраняет кости, проект также сохраняет оружие.",
            ),
          );
        } catch (e) {
          say(String(e));
        }
      });
      $("camera").before(equip);
      equip.className = "equip";
    }
  }
  const { min, max } = result.nodes[0].getHierarchyBoundingVectors(true);
  if ((roots.length === 1 || rig.bones.length) && V.Distance(min, max) < 1e8) {
    orbit.setTarget(V.Center(min, max));
    orbit.radius = V.Distance(min, max) * 1.32;
  }
  filterTree();
  if (a.url === "/Hero.glb") {
    orbit.alpha = Math.PI / 2;
    orbit.beta = 1.44;
    orbit.radius *= 0.86;
  }
  syncObjects();
  select(
    result.joints.find((n) => ["RightHand", "DEF-hand.R"].includes(n.name)) ??
      result.joints[0] ??
      result.nodes[0],
  );

  say(
    a.name +
      tr(" · Bones ", " · Костей ") +
      result.joints.length +
      tr(
        " · Drag a hand or foot. Space keys the whole scene.",
        " · Перетяните кисть или стопу. Пробел запишет всю сцену.",
      ),
  );
}
let targetKeys = false;
const isProp = (n: Node) =>
  roots.includes(n) && rigs.get(n)?.bones.length === 0;
function syncObjects() {
  const shelf = $("shelf");
  shelf.replaceChildren();
  roots.forEach((root, i) => root.setEnabled(!removed.has(i)));
  filterTree();
  const props = visibleRoots().filter(isProp);
  shelf.hidden = !props.length;
  if (!props.length) return;
  const all = button(
    "shelf",
    tr("All props", "Все предметы") + " · " + props.length,
    () => {
      select(props[0]);
      props.slice(1).forEach((n) => select(n, true));
    },
  );
  all.id = "allProps";
  for (const n of props) {
    const b = button("shelf", n.name.replace(/\.gl(b|tf)$/i, ""), () => {});
    b.dataset.index = String(roots.indexOf(n));
    b.title = n.name;
    b.setAttribute("aria-pressed", String(selection.has(n)));
    b.onclick = (e) => select(n, e.shiftKey || e.ctrlKey);
    b.prepend(createElement(Box));
  }
}
const topProps = () =>
  [...selection].filter(
    (n) => ![...selection].some((parent) => n.isDescendantOf(parent)),
  );
function renderBatch() {
  const box = $("batch");
  $("fields").hidden = batchMode;
  $("props").classList.toggle(
    "has-prop",
    selection.size > 0 && [...selection].every(isProp),
  );
  $("props").classList.toggle("editing-group", batchMode);
  box.hidden = !batchMode;
  box.replaceChildren();
  if (!batchMode) return;
  const tool = activeTool();
  const title = document.createElement("strong");
  title.textContent =
    tool === "r"
      ? tr("Rotate · degrees", "Поворот · градусы")
      : tool === "s"
        ? tr("Uniform scale · %", "Масштаб · %")
        : tool === "g"
          ? tr("Move · world axis", "Сдвиг · мировая ось")
          : tr("Move freely", "Свободный сдвиг");
  box.append(title);
  const value = document.createElement("output");
  value.id = "batchValue";
  box.append(value);
  if (tool !== "s")
    for (const a of ["x", "y", "z"] as const) {
      const b = button("batch", a.toUpperCase(), () => {
        axis(a);
        mode(tool === "d" ? "g" : tool);
      });
      b.id = "Key" + a.toUpperCase();
      b.setAttribute("aria-pressed", String(tool !== "d" && groupAxis === a));
    }
  if (tool !== "d") {
    const field = document.createElement("input");
    field.type = "number";
    field.step = "any";
    field.value = tool === "s" ? "100" : "0";
    field.setAttribute("aria-label", title.textContent);
    field.onfocus = () => field.select();
    box.append(field);
    const apply = button("batch", tr("Apply", "Применить"), () => {
      const v = field.valueAsNumber;
      if (
        !Number.isFinite(v) ||
        Math.abs(v) > 10000 ||
        (tool === "s" && v <= 0)
      ) {
        field.setCustomValidity(
          tr("Enter a valid amount", "Проверьте значение"),
        );
        field.reportValidity();
        return;
      }
      change();
      groupTransform(topProps())(tool, v);
      refresh();
      renderBatch();
    });
    field.oninput = () => field.setCustomValidity("");
    field.onkeydown = (e) => {
      if (e.code === "Enter") {
        e.stopPropagation();
        apply.click();
      }
    };
  }
  $("tip").textContent =
    tool === "d"
      ? tr(
          "Drag group  ·  G Move  ·  R Rotate  ·  S Scale",
          "Тяните группу  ·  G Сдвиг  ·  R Поворот  ·  S Размер",
        )
      : tr(
          "Drag horizontally  ·  Ctrl Snap  ·  D Free move",
          "Тяните влево или вправо  ·  Ctrl Шаг  ·  D Свободно",
        );
}
document.addEventListener("batch-tool", renderBatch);
for (const id of [
  "track",
  "key",
  "prev",
  "next",
  "aheadKey",
  "backKey",
  "play",
]) {
  document.addEventListener(
    "click",
    (e) => {
      if ((e.target as Element).closest("#" + id)) targetKeys = true;
    },
    true,
  );
}
$("track").addEventListener("pointerdown", () => (targetKeys = true), true);
$("view").addEventListener("pointerdown", () => (targetKeys = false), true);
$("erase").append(createElement(Trash2));
const eraseLabel = document.createElement("span");
$("erase").append(eraseLabel);
$("erase").onclick = () => void erase(false);
document.addEventListener("clear-animation", () => void erase(true));
$("props").addEventListener("pointerdown", () => (targetKeys = false), true);
function updateErase() {
  const props =
    !targetKeys && [...selection].every(isProp) && selection.size > 0;
  const count = props ? selection.size : targetKeys ? tl.selected.size : 0;
  const label = props
    ? tr("Props", "Предм.")
    : targetKeys
      ? tr("Keys", "Ключи")
      : tr("Pose", "Поза");
  const text = label + (count ? " · " + count : "");
  if (eraseLabel.textContent !== text) {
    eraseLabel.textContent = text;
    $("erase").setAttribute("aria-label", tr("Delete ", "Удалить ") + text);
    $("erase").title =
      tr("Backspace · ", "Backspace · ") +
      text +
      tr(
        " | Ctrl+Shift+Backspace · Clear animation",
        " | Ctrl+Shift+Backspace · Очистить анимацию",
      );
  }
}
async function erase(all: boolean) {
  stop();
  const undo = tr(" · Ctrl+Z to undo", " · Ctrl+Z отменить");
  if (all) {
    if (!tl.keys.length) return say(tr("No keys", "Нет ключей"));
    if (
      !(await ask(
        tr("Clear animation?", "Очистить анимацию?"),
        {},
        tr(
          "Remove all keys. Models and the current pose stay.",
          "Удалятся все ключи. Модели и текущая поза останутся.",
        ),
        tr("Clear", "Очистить"),
      ))
    )
      return;
    change();
    if (!tracks.active && tracks.layers.length) tracks.layers = [];
    tl.keys = [];
    renderTools();
    clearClipboard();
    tl.selected.clear();
    tl.t = 0;
    draw();
    targetKeys = true;
    return say(tr("Animation cleared", "Анимация очищена") + undo);
  }
  if (targetKeys) {
    if (!tl.selected.size && tl.keys.some((k) => k.t === Math.round(tl.t)))
      tl.selected.add(Math.round(tl.t));
    if (!tl.selected.size)
      return say(tr("Select a key first", "Выберите ключ"));
    const total = tl.selected.size;
    edit("delete");
    return say(tr("Keys removed · ", "Удалено ключей · ") + total + undo);
  }
  if (selection.size && [...selection].every(isProp)) {
    const kept = visibleRoots().filter((n) => !selection.has(n));
    if (
      !kept.length ||
      kept.some((n) => [...selection].some((p) => n.isDescendantOf(p)))
    )
      return say(
        tr(
          "Keep one model and select attached props too",
          "Оставьте одну модель и выделите также дочерние предметы",
        ),
      );
    change();
    for (const n of selection) removed.add(roots.indexOf(n));
    syncObjects();
    select(joints[0] ?? kept[0]);
    targetKeys = true;
    tl.selected.clear();
    return say(tr("Props removed", "Предметы удалены") + undo);
  }
  if ([...selection].every((n) => joints.includes(n))) {
    change();
    disableIK();
    for (const n of selection) apply([n], [rest[nodes.indexOf(n)]]);
    refresh();
    return say(
      tr("Joint reset · Space to key", "Кость сброшена · Пробел для записи") +
        undo,
    );
  }
  say(tr("Choose a joint, prop or key", "Выберите кость, предмет или ключ"));
}

direct(nodes, joints, dots, select, change, refresh, stop);
document.querySelector("canvas")!.addEventListener(
  "pointerdown",
  () => {
    stop();
    if (isDirect()) return;
    const before = snapshot();
    window.addEventListener(
      "pointerup",
      () => {
        if (JSON.stringify(before.p) !== JSON.stringify(capture(nodes))) {
          past.push(before);
          if (past.length > 60) past.shift();
          future.length = 0;
          dirty = true;
        }
      },
      { once: true },
    );
  },
  true,
);
window.addEventListener("pointerup", refresh);
input("step").onchange = () => (dirty = true);
$("ease").onchange = () => (dirty = true);
$("camera").oninput = () => (dirty = true);
function doc(): Doc {
  const state = snapshot();
  const keep = nodes
    .map((n, i) => (n.isEnabled() ? i : -1))
    .filter((i) => i >= 0);
  const indices = new Map(keep.map((i, j) => [i, j]));
  const pack = (p: Pose) => keep.map((i) => p[i]);
  state.layers.forEach((l) => {
    l.mask = l.mask.map((i) => indices.get(i)!).filter((i) => i != null);
    l.keys.forEach((k) => (k.p = pack(k.p)));
  });
  state.surface.values = Object.fromEntries(
    Object.entries(state.surface.values)
      .filter(([i]) => indices.has(+i))
      .map(([i, v]) => [indices.get(+i), v]),
  );
  state.p = pack(state.p);
  state.keys.forEach((k) => (k.p = pack(k.p)));
  state.parents = keep.map((i) => indices.get(state.parents[i]) ?? -1);
  state.selection = indices.get(state.selection) ?? 0;
  state.picked = state.picked
    .map((i) => indices.get(i) ?? -1)
    .filter((i) => i >= 0);
  state.removed = [];
  return {
    version: 1,
    models: models.filter((_, i) => !removed.has(i)),
    state,
  };
}
input("clipname").onchange = () => (dirty = true);
$("download").onclick = () => download("Motion.echo.json", doc());
$("publish").onclick = async () => {
  const rig = rigs.get(selected);
  if (!rig?.bones.length)
    return say(
      "Для клипа выберите кость персонажа. Для всех предметов используйте «Сцена GLB».",
    );
  try {
    const name = input("clipname").value.trim();
    if (!/^[\p{L}\p{N}_-]{1,48}$/u.test(name))
      throw Error("Имя клипа: 1–48 букв, цифр, _ или -");
    say(tr("Saving clip…", "Сохранение клипа…"));
    const path = await publish(name, rig.asset, nodes, rig.bones);
    say(tr("Saved · ", "Сохранено · ") + path);
  } catch (e) {
    say(String(e));
  }
};
$("json").onclick = () =>
  download("Motion.clip.json", {
    fps: 60,
    names: nodes.filter((n) => n.isEnabled()).map((n) => n.name),
    keys: doc().state.keys,
    ease: ease(),
  });
$("export").onclick = () => void exportScene(false);
async function exportScene(stage: boolean) {
  if (!tracks.base.length)
    return say(tr("Add a pose first", "Сначала добавьте позы"));
  stop();
  attach(null);
  const busy = document.createElement("dialog");
  busy.textContent = tr("Preparing GLB…", "Сборка GLB…");
  busy.oncancel = (e) => e.preventDefault();
  document.body.append(busy);
  busy.showModal();
  const p = capture(nodes);
  const title = input("clipname").value.trim();
  apply(nodes, composed(0));
  let group: AnimationGroup | undefined;
  try {
    const active = nodes.filter((n) => n.isEnabled());
    group = bake(scene, active, packedKeys(), ease(), amount, end());
    if (!group.targetedAnimations.length)
      throw Error(tr("The poses are identical", "Позы совпадают"));
    const tracks = new Set(group.targetedAnimations.map((a) => a.animation));
    const data = await GLTF2Export.GLBAsync(scene, "Motion", {
      shouldExportAnimation: (animation) => tracks.has(animation),
      shouldExportNode: (n) => n.isEnabled() && nodes.includes(n as Node),
    });
    if (stage) {
      const r = await fetch("/__echo/scene", {
        method: "POST",
        headers: {
          "Content-Type": "model/gltf-binary",
          "X-Name": encodeURIComponent(title),
        },
        body: data.glTFFiles["Motion.glb"] as Blob,
      });
      const message = await r.text();
      if (!r.ok) throw Error(message);
      say(tr("Saved · ", "Сохранено · ") + message);
      return message;
    }
    data.downloadFiles();
    say(tr("GLB exported", "GLB сформирован"));
  } catch (e) {
    console.error(e);
    say(String(e));
  } finally {
    busy.close();
    busy.remove();
    group?.dispose();
    apply(nodes, p);
    attach(selected);
  }
}
async function open(d: Doc) {
  if (d.version !== 1 || !d.state || !Array.isArray(d.models))
    throw Error(tr("Invalid project", "Неверный проект"));
  if (
    !d.models.length ||
    !Array.isArray(d.state.p) ||
    !Array.isArray(d.state.keys)
  )
    throw Error(tr("Invalid project", "Некорректный проект"));
  for (const a of d.models)
    if (
      !["/Hero.glb", "/Blaster.glb"].includes(a.url) &&
      !a.url.startsWith("data:")
    )
      throw Error("Ожидается локальная модель");
  let last = -1;
  if (
    ![0, 1, 2, 3].includes(d.state.ease) ||
    !Number.isFinite(d.state.t) ||
    !Number.isInteger(d.state.end) ||
    d.state.end < 1 ||
    d.state.end > 36000 ||
    d.state.keys.some((k) => {
      const prev = last;
      last = k.t;
      return !Number.isInteger(k.t) || k.t <= prev || k.t > d.state.end;
    }) ||
    (d.state.strength != null &&
      (!Number.isFinite(d.state.strength) ||
        d.state.strength < 0 ||
        d.state.strength > 1))
  )
    throw Error("Некорректная шкала времени");
  const links = d.state.parents;
  if (links)
    for (let i = 0; i < links.length; i++) {
      let p = i;
      for (let hops = 0; p !== -1; hops++) {
        if (
          hops >= links.length ||
          !Number.isInteger(p) ||
          p < 0 ||
          p >= links.length
        )
          throw Error("Повреждена иерархия");
        p = links[p];
      }
    }
  if (
    (dirty || unsaved) &&
    !confirm(
      tr(
        "Replace the current scene with this project?",
        "Заменить текущую сцену данными проекта?",
      ),
    )
  )
    throw Error("Открытие отменено");
  const loaded: Awaited<ReturnType<typeof load>>[] = [];
  try {
    for (const a of d.models) loaded.push(await load(scene, a));
    const list = loaded.flatMap((r) => r.nodes),
      bones = new Set(loaded.flatMap((r) => r.joints));
    if (d.state.surface) {
      validateSurface(list, d.state.surface);
      await Promise.all(Object.values(d.state.surface.assets).map(checkImage));
    }
    const count = loaded.reduce((sum, r) => sum + r.nodes.length, 0);
    const valid = (p: Pose) =>
      Array.isArray(p) &&
      p.length === count &&
      p.every(
        (v) => Array.isArray(v) && v.length === 10 && v.every(Number.isFinite),
      );
    if (
      (d.state.active ?? 0) < 0 ||
      !Number.isInteger(d.state.active ?? 0) ||
      (d.state.active ?? 0) > (d.state.layers ?? []).length ||
      (d.state.layers ?? []).some(
        (l) =>
          !d.state.keys.length ||
          !l.name ||
          typeof l.enabled !== "boolean" ||
          !Number.isFinite(l.weight) ||
          l.weight < 0 ||
          l.weight > 1 ||
          l.mask.some((i) => !bones.has(list[i])) ||
          l.keys.some(
            (k, i) =>
              !valid(k.p) ||
              !Number.isInteger(k.t) ||
              k.t < 0 ||
              k.t > d.state.end ||
              (i > 0 && l.keys[i - 1].t >= k.t),
          ),
      ) ||
      !valid(d.state.p) ||
      d.state.keys.some((k) => !valid(k.p)) ||
      (links && links.length !== count)
    )
      throw Error("Состав модели изменился");
  } catch (e) {
    for (const r of loaded) {
      r.groups.forEach((g) => g.dispose());
      r.nodes.forEach((n) => n.dispose());
    }
    throw e;
  }
  clearScene();
  for (let i = 0; i < d.models.length; i++) await add(d.models[i], loaded[i]);
  if (
    typeof d.state.split === "boolean" &&
    d.state.split !== $("fps").classList.contains("on")
  )
    $("fps").click();
  if (nodes[d.state.selection]) select(nodes[d.state.selection]);
  restore({ ...d.state, removed: [] });
  const view = d.state.orbitView;
  if (
    Array.isArray(view) &&
    view.length === 7 &&
    view.every(Number.isFinite) &&
    view[2] > 0 &&
    view[3] > 0 &&
    view[3] < Math.PI
  ) {
    orbit.setTarget(V.FromArray(view, 4));
    [orbit.alpha, orbit.beta, orbit.radius, orbit.fov] = view;
  }
  dirty = false;
  mark(false);
}
function clearScene() {
  removed.clear();
  selection.clear();
  syncHand = () => {};
  clearGhosts();
  clearClipboard();
  folded.clear();
  input("filter").value = "";
  disableIK();
  stop();
  attach(null);
  groups.forEach((g) => g.dispose());

  const prior = new Set(
    nodes.flatMap((n) => (n instanceof Mesh && n.skeleton ? [n.skeleton] : [])),
  );
  nodes.forEach((n) => n.dispose());
  prior.forEach((s) => s.dispose());
  roots.length =
    nodes.length =
    joints.length =
    models.length =
    rest.length =
    groups.length =
      0;
  tracks.active = 0;
  tracks.layers = [];
  tracks.base = [];
  surface = empty();
  document.querySelectorAll(".equip,.aimPose").forEach((b) => b.remove());
  rigs.clear();
  dots.clear();
  rows.clear();
  for (const id of ["tree", "markers", "clips"]) $(id).replaceChildren();
  tl.t = 0;
  tl.selected.clear();
  draw();
}
let savedAt = Date.now();
setInterval(async () => {
  if (
    document.querySelector("dialog[open]") ||
    !+options.autosave ||
    Date.now() - savedAt < +options.autosave * 1000 ||
    !dirty ||
    !nodes.length ||
    !$("welcome").hidden
  )
    return;
  savedAt = Date.now();
  dirty = false;
  try {
    await workspace.stash();
    if (options.alerts) say(tr("Recovery copy saved", "Автокопия сохранена"));
  } catch {
    dirty = true;
    say("Не удалось записать автокопию. Сохраните проект вручную.");
  }
}, 1000);
async function ingest(files: File[]) {
  try {
    if (!files.length) return;
    stop();
    if (/\.(json|bak)$/i.test(files[0].name)) {
      await open(JSON.parse((await files[0].text()).replace(/^\uFEFF/, "")));
      workspace.entered(true);
      return;
    }
    const batch = await assets(files);
    if (!batch.length) throw Error("Выберите GLB или GLTF");
    const inputOptions = await ask(
      "Импорт модели",
      { Масштаб: "1", "Поворот Y, °": "0" },
      tr(
        "Scale factor and rotation around the vertical axis. 1 keeps the original size.",
        "Коэффициент размера и поворот вокруг вертикальной оси. 1 = исходный размер.",
      ),
      "Импорт",
    );
    if (!inputOptions) return;
    const scale = Number(inputOptions["Масштаб"]),
      angle = Number(inputOptions["Поворот Y, °"]);
    if (
      !Number.isFinite(scale) ||
      scale < 0.0001 ||
      scale > 10000 ||
      !Number.isFinite(angle)
    )
      throw Error("Проверьте масштаб и угол");
    let accepted = false;
    for (const a of batch) {
      const result = await load(scene, a).catch(() => {
        throw Error(
          a.name +
            " · Не удалось прочитать модель. Проверьте GLB/GLTF, текстуры и BIN.",
        );
      });
      if (
        !result.joints.length ||
        !result.nodes.some(
          (n) =>
            n instanceof Mesh &&
            n.skeleton &&
            n.isVerticesDataPresent("matricesWeights"),
        )
      ) {
        if (
          !confirm(
            a.name +
              tr(
                ": no weighted skeleton. Import as a static prop?",
                ": нет скелета с весами. Добавить только как статический предмет?",
              ),
          )
        ) {
          result.groups.forEach((g) => g.dispose());
          result.nodes.forEach((n) => n.dispose());
          say(tr("Static model skipped", "Модель без скелета отклонена"));
          continue;
        }
        result.joints = [];
      } else if (
        models.length === 1 &&
        models[0].url === "/Hero.glb" &&
        !tracks.base.length &&
        confirm(
          tr(
            "Replace Hero? Cancel to add a second character.",
            "Заменить стартового персонажа? Отмена добавит второго.",
          ),
        )
      )
        clearScene();
      const root = result.nodes[0];
      root.scaling.scaleInPlace(scale);
      if (angle)
        root.rotationQuaternion = Q.RotationAxis(
          V.Up(),
          (angle * Math.PI) / 180,
        ).multiply(root.rotationQuaternion ?? Q.FromEulerVector(root.rotation));
      await add(a, result);
      workspace.entered();
      accepted = true;
      if (!result.joints.length)
        say(
          a.name + tr(" · static prop", " · статический предмет без скелета"),
        );
    }
    if (accepted) dirty = true;
  } catch (e) {
    console.error(e);
    notify(e instanceof SyntaxError ? "Файл повреждён или формат неверен" : e);
  }
}
for (const [id, target] of [
  ["import", "files"],
  ["open", "project"],
]) {
  const el = input(target);
  $(id).onclick = () => el.click();
  el.onchange = () => {
    if (el.files?.length) ingest([...el.files]);
    el.value = "";
  };
}
window.ondragover = (e) => e.preventDefault();
window.ondrop = (e) => {
  e.preventDefault();
  if (e.dataTransfer) ingest([...e.dataTransfer.files]);
};
window.onkeydown = (e) => {
  if (!$("welcome").hidden || document.querySelector("dialog[open]")) return;
  if (
    e.target instanceof Element &&
    e.target.closest("input,select,textarea,[contenteditable=true]") &&
    ["Backspace", "Delete", "KeyA"].includes(e.code)
  )
    return;
  if (e.code === "Backspace" || e.code === "Delete") {
    if (window.onpointermove) return;
    if (e.ctrlKey && !e.shiftKey) return;
    e.preventDefault();
    if (!e.repeat) void erase(e.ctrlKey && e.shiftKey);
    return;
  }
  if (e.ctrlKey && e.code === "KeyA") {
    e.preventDefault();
    targetKeys = true;
    tl.selected = new Set(tl.keys.map((k) => k.t));
    draw();
    return;
  }
  if (
    batchMode &&
    activeTool() !== "s" &&
    !e.ctrlKey &&
    ["KeyX", "KeyY", "KeyZ"].includes(e.code) &&
    !(e.target instanceof HTMLInputElement)
  ) {
    $(e.code).click();
    return;
  }
  if (e.code === "Escape" && selected) {
    select(selected);
    mode("d");
    return;
  }
  if (e.target === input("filter") || e.target === input("clipname")) {
    if (e.code === "Enter") (e.target as HTMLInputElement).blur();
    return;
  }
  if (
    (e.target instanceof HTMLInputElement && e.target.type === "number") ||
    e.target instanceof HTMLSelectElement
  )
    return;
  if (e.shiftKey && ["ArrowLeft", "ArrowRight"].includes(e.code)) {
    e.preventDefault();
    $(e.code === "ArrowLeft" ? "backKey" : "aheadKey").click();
    return;
  }
  const id: Record<string, string> = e.ctrlKey
    ? { KeyS: "save", KeyZ: "undo", KeyY: "redo" }
    : {
        Space: "key",
        Enter: "play",
        ArrowLeft: "prev",
        ArrowRight: "next",
        KeyD: "d",
        KeyG: "g",
        KeyR: "r",
        KeyS: "s",
      };
  if (id[e.code]) {
    if (["ArrowLeft", "ArrowRight"].includes(e.code)) tl.selected.clear();
    e.preventDefault();
    if (!e.repeat || e.code.startsWith("Arrow")) $(id[e.code]).click();
  } else if (e.code === "KeyF" && selected) {
    orbit.setTarget(selected.getAbsolutePosition().clone());
    if (joints.includes(selected)) {
      const size =
        selected.parent instanceof Node
          ? V.Distance(
              selected.getAbsolutePosition(),
              selected.parent.getAbsolutePosition(),
            )
          : 0;
      if (size > 0.0001) orbit.radius = size * 7;
    }
  } else if (e.ctrlKey && ["KeyC", "KeyV"].includes(e.code)) {
    e.preventDefault();
    targetKeys = true;
    edit(e.code === "KeyC" ? "copy" : "paste");
  }
};
draw();
run((dt) => {
  updateErase();
  if (dirty && !unsaved) {
    savedAt = Date.now();
    mark(true);
  }
  if (!tl.playing) solve();
  if (tl.playing) {
    tl.t += dt * 0.06 * +input("speed").value;
    if (tl.t >= end()) {
      if ($("loop").classList.contains("on")) tl.t %= end();
      else {
        stop();
        tl.t = end();
      }
    }
    apply(nodes, composed(tl.t));
    position();
    refresh();
  }
  if (!$("markers").hidden)
    for (const [n, d] of dots) {
      const p = project(n);
      d.hidden =
        p.z < 0 ||
        p.z > 1 ||
        p.x >
          orbit.viewport.width * document.querySelector("canvas")!.clientWidth;
      d.style.left = p.x + "px";
      d.style.top = p.y + "px";
    }
});
async function fresh() {
  clearScene();
  tl.t = 0;
  input("end").value = "120";
  input("step").value = "15";
  input("clipname").value = "Clip_01";
  strength(+options.smooth / 100);
  if ($("fps").classList.contains("on")) $("fps").click();
  input("filter").value = "";
  ($("ease") as HTMLSelectElement).selectedIndex = 0;
  orbit.fov = 0.8;
  await add({ name: "Hero.glb", url: "/Hero.glb" });
}
const workspace = projects({
  doc,
  open,
  fresh,
  bones: () => joints.length,
  clean: () => {
    dirty = false;
    mark(false);
  },
  changed: () => dirty || unsaved,
  stop,
});
studio();
function packedKeys() {
  return flattened().map((k) => ({
    t: k.t,
    p: k.p.filter((_, i) => nodes[i].isEnabled()),
  }));
}
outputs(
  () => {
    const d = doc();
    d.state.keys = packedKeys();
    return d;
  },
  stop,
  () => exportScene(true),
  async (asset) => {
    await add(asset);
    dirty = true;
    mode("d");
  },
);
document.addEventListener("pf-language", () => {
  syncObjects();
  renderBatch();
  draw();
  for (const [n, b] of rows) {
    if (b.lastChild?.nodeType === 3) b.lastChild.textContent = friendly(n.name);
  }
  if (selected) $("name").textContent = friendly(selected.name);
});
const controls = document.createElement("details");
controls.id = "author";
$("props").querySelector("h3")!.after(controls);
let materialId = -1;
function changeLayer(
  id: number,
  v: { name?: string; mask?: number[]; weight?: number; enabled?: boolean },
) {
  if (!tracks.base.length) throw Error("Save a base key first");
  if (
    v.mask &&
    (!v.mask.length ||
      v.mask.some((i) => !joints.includes(nodes[i]) || !nodes[i].isEnabled()))
  )
    throw Error("Select bones for the mask");
  if (id && !tracks.layers[id - 1]) throw Error("Unknown layer");
  change();
  if (!id) {
    tracks.layers.push({
      name: v.name!,
      mask: v.mask!,
      weight: 1,
      enabled: true,
      keys: [],
    });
    id = tracks.layers.length;
  } else Object.assign(tracks.layers[id - 1], v);
  activate(id);
  seek(tl.t);
  renderTools();
  return layerInfo();
}
function updateSurface(id: number, v: MaterialEdit) {
  const next = {
    ...surface,
    values: { ...surface.values, [id]: { ...surface.values[id], ...v } },
  };
  validateSurface(nodes, next);
  change();
  surface = next;
  applySurface(nodes, surface);
  renderTools();
}
function renderTools() {
  const summary = document.createElement("summary");
  summary.textContent =
    tr("Layers & materials", "Слои и материалы") +
    " · " +
    (tracks.layers[tracks.active - 1]?.name ?? tr("Base", "База"));
  controls.replaceChildren(summary);
  const select = document.createElement("select");
  controls.append(select);
  select.id = "layerPick";
  [tr("Base", "База"), ...tracks.layers.map((l) => l.name)].forEach((n, i) =>
    select.add(new Option(n, String(i))),
  );
  select.value = String(tracks.active);
  select.onchange = () => {
    activate(+select.value);
    seek(tl.t);
    renderTools();
  };
  const mask = () =>
    [...selection]
      .filter((n) => joints.includes(n))
      .map((n) => nodes.indexOf(n));
  button("author", tr("+ Bone layer", "+ Слой костей"), () => {
    const name = prompt(
      tr("Layer name", "Имя слоя"),
      "Layer " + (tracks.layers.length + 1),
    );
    if (name?.trim())
      try {
        changeLayer(0, { name, mask: mask() });
      } catch (e) {
        notify(e);
      }
  });
  const l = tracks.layers[tracks.active - 1];
  function field(
    type: string,
    title: string,
    value: string,
    fn: (el: HTMLInputElement) => void,
  ) {
    const label = document.createElement("label"),
      f = document.createElement("input");
    label.append(title, f);
    controls.append(label);
    f.type = type;
    if (type !== "file") f.value = value;
    f.onchange = () => {
      try {
        fn(f);
      } catch (e) {
        notify(e);
      }
    };
    return f;
  }
  if (l) {
    field("checkbox", tr("Enabled", "Включён"), "", (f) =>
      changeLayer(tracks.active, { enabled: f.checked }),
    ).checked = l.enabled;
    const slider = field(
      "range",
      tr("Weight", "Вес") + " " + Math.round(l.weight * 100) + "%",
      String(l.weight * 100),
      (f) => changeLayer(tracks.active, { weight: +f.value / 100 }),
    );
    slider.step = "1";
    const p = document.createElement("p");
    p.textContent = l.mask.map((i) => nodes[i]?.name).join(", ");
    controls.append(p);
    button("author", tr("Use selected bones", "Маска из выбора"), () => {
      try {
        changeLayer(tracks.active, { mask: mask() });
      } catch (e) {
        notify(e);
      }
    });
  }
  const list = materials(nodes);
  if (!list.size) return;
  const sel = document.createElement("select");
  sel.id = "materialPick";
  controls.append(sel);
  list.forEach((m, i) => sel.add(new Option(m.name + " #" + i, String(i))));
  if (!list.has(materialId)) materialId = +sel.value;
  sel.value = String(materialId);
  sel.onchange = () => {
    materialId = +sel.value;
    renderTools();
  };
  const id = materialId,
    m = list.get(id)!,
    values = surface.values[id] ?? {};
  field("color", "Base", m.albedoColor.toHexString(), (f) =>
    updateSurface(id, { color: f.value }),
  );
  field("color", "Emissive", m.emissiveColor.toHexString(), (f) =>
    updateSurface(id, { emissive: f.value }),
  );
  for (const k of ["metallic", "roughness", "scale", "angle"] as const) {
    const f = field(
      "number",
      k,
      String(
        values[k] ?? (k === "scale" ? 1 : k === "angle" ? 0 : (m[k] ?? 1)),
      ),
      (el) => {
        if (el.checkValidity()) updateSurface(id, { [k]: el.valueAsNumber });
      },
    );
    f.step = "any";
    f.min = k === "angle" ? "-360" : "0";
    f.max = k === "angle" ? "360" : k === "scale" ? "100" : "1";
  }
  const slot = document.createElement("select");
  controls.append(slot);
  for (const [v, t] of [
    ["base", "Base color"],
    ["normal", "Normal"],
    ["mr", "Roughness G / Metal B"],
    ["glow", "Emissive"],
  ])
    slot.add(new Option(t, v));
  const f = field("file", "PNG / JPEG", "", (el) => {
    const file = el.files?.[0];
    if (!file) return;
    const key = slot.value;
    read(file)
      .then(async (url) => {
        await checkImage(url);
        if (materials(nodes).get(id) !== m) return;
        const name = crypto.randomUUID();
        change();
        surface.assets[name] = url;
        surface.values[id] = { ...values, [key]: name };
        applySurface(nodes, surface);
        renderTools();
      })
      .catch(notify);
  });
  f.accept = "image/png,image/jpeg";
}
function inventory() {
  return [...materials(nodes)].map(([id, m]) => ({
    id,
    name: m.name,
    color: m.albedoColor.toHexString(),
    roughness: m.roughness,
    metallic: m.metallic,
    ...surface.values[id],
  }));
}
async function advanced(method: string, a: any) {
  const layer = () => changeLayer(a.layer, a.changes ?? { mask: a.mask });
  switch (method) {
    case "create_animation_layer":
      return changeLayer(0, { name: a.name, mask: a.mask });
    case "set_layer_bone_mask":
    case "update_animation_layer":
      return layer();
    case "list_assets":
      return { textures: Object.keys(surface.assets), materials: inventory() };
    case "inspect_material": {
      const item = inventory().find((m) => m.id === a.id);
      if (!item) throw Error("Unknown material");
      return item;
    }
    case "import_texture": {
      const root = nodes[0];
      await checkImage(a.data);
      if (root !== nodes[0]) throw Error("Scene changed");
      const id = crypto.randomUUID();
      change();
      surface.assets[id] = a.data;
      return { id };
    }
    case "assign_texture":
    case "update_material":
      updateSurface(a.id, a.changes ?? { [a.slot]: a.texture });
      return inventory();
    case "validate_assets":
      validateSurface(nodes, surface);
      await Promise.all(Object.values(surface.assets).map(checkImage));
      return {
        textures: Object.keys(surface.assets).length,
        materials: inventory().length,
      };
    case "validate_animation": {
      const keys = flattened();
      if (
        !joints.length ||
        keys.length < 2 ||
        keys.some(
          (k) =>
            k.p.length !== nodes.length ||
            k.p.some((v) => !v.every(Number.isFinite)),
        )
      )
        throw Error("Need a rig and two valid poses");
      return { keys: keys.length, bones: joints.length, end: end() };
    }
    case "delete_keyframe":
      if (
        !tl.keys.some((k) => k.t === a.frame) ||
        (!tracks.active && tracks.layers.length && tl.keys.length === 1)
      )
        throw Error("Missing or required key");
      change();
      tl.keys = tl.keys.filter((k) => k.t !== a.frame);
      tl.selected.clear();
      seek(tl.t);
      draw();
      return { deleted: a.frame };
    default:
      throw Error("Unsupported method");
  }
}
initLive(
  director({
    advanced,
    extra: () => [tracks, surface],
    nodes,
    joints,
    rest,
    groups,
    change,
    seek,
    onKeys: () => {
      targetKeys = true;
    },
    exportFile: async (format, bone) => {
      if (format === "glb") return exportScene(true);
      if (
        bone == null ||
        !joints.includes(nodes[bone]) ||
        !nodes[bone].isEnabled()
      )
        throw Error("Select a valid bone ID");
      const rig = rigs.get(nodes[bone])!;
      const path = await publish(
        input("clipname").value,
        rig.asset,
        nodes,
        rig.bones,
      );
      say(tr("Saved · ", "Сохранено · ") + path);
      return path;
    },
  }),
  () => document.dispatchEvent(new Event("live-settings")),
);
initSettings();
smoothing(change, seek, stop, () => {
  const pose = capture(nodes);
  return () => {
    apply(nodes, pose);
    refresh();
  };
});
onion(models, nodes, seek);
initPlugins((frames) => {
  const t = Math.round(tl.t);
  if (t + frames > 36000 || tl.keys.some((k) => k.t >= t && k.t <= t + frames))
    throw Error("Сдвиньте курсор на свободный интервал");
  stop();
  change();
  tl.keys.push({ t, p: capture(nodes) }, { t: t + frames, p: capture(nodes) });
  tl.keys.sort((a, b) => a.t - b.t);
  input("end").value = String(end());
  seek(t + frames);
  draw();
});
fresh()
  .then(() => {
    $("welcome").inert = false;
    $("notice").textContent = "";
  })
  .catch((e) => {
    $("welcome").inert = false;
    notify(e);
  });
