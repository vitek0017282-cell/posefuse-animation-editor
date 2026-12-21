import {
  TransformNode as N,
  Mesh,
  Vector3 as V,
  Quaternion as Q,
  Matrix,
  PickingInfo,
  Space,
} from "@babylonjs/core";
import { scene, orbit, $, isDirect, project } from "./stage";
import { solveLimb } from "./solver";
import { activeTool, batchMode } from "./stage";
import { Move, RotateCw, Scaling, createElement } from "lucide";

function jointAt(pick: PickingInfo, m: Mesh) {
  const ids = m.getVerticesData("matricesIndices"),
    weights = m.getVerticesData("matricesWeights"),
    indices = m.getIndices();
  if (!ids || !weights || !indices || !m.skeleton) return;
  const sums = new Map<number, number>();
  const uv = [pick.bu, pick.bv, 1 - pick.bu - pick.bv];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 4; j++) {
      const k = indices[pick.faceId * 3 + i] * 4 + j;
      sums.set(ids[k], (sums.get(ids[k]) ?? 0) + weights[k] * uv[i]);
    }
  const id = [...sums].sort((a, b) => b[1] - a[1])[0][0];
  return m.skeleton.bones.find((b) => b.getIndex() === id)?.getTransformNode();
}
export const selection = new Set<N>();
export function direct(
  nodes: N[],
  joints: N[],
  dots: Map<N, HTMLButtonElement>,
  select: (n: N, add?: boolean) => void,
  change: () => void,
  refresh: () => void,
  stop: () => void,
) {
  const view = $("view"),
    canvas = view.querySelector("canvas")!;
  const handle = document.createElement("button");
  handle.id = "dragHandle";
  handle.title = "Перетащить выделение";
  handle.append(createElement(Move));
  view.append(handle);
  document.addEventListener("batch-tool", () => {
    handle.replaceChildren(
      createElement(
        activeTool() === "r" && batchMode
          ? RotateCw
          : activeTool() === "s" && batchMode
            ? Scaling
            : Move,
      ),
    );
  });
  let dragging = false;
  const top = () =>
    [...selection].filter(
      (n) => ![...selection].some((p) => n.isDescendantOf(p)),
    );
  function pickNode(p: PickingInfo, part: boolean) {
    const m = p?.pickedMesh;
    if (!(m instanceof Mesh) || !nodes.includes(m)) return;
    const joint = jointAt(p, m);
    if (joint) return joint;
    if (part) return m;
    let root: N = m;
    while (
      root.parent instanceof N &&
      nodes.includes(root.parent) &&
      !joints.includes(root.parent)
    )
      root = root.parent;
    return root;
  }
  scene.onPointerPick = (e, p) => {
    if (isDirect()) return;
    const n = pickNode(p, e.ctrlKey);
    if (n) select(n, e.shiftKey);
  };
  scene.onAfterRenderObservable.add(() => {
    const list = top();
    handle.hidden =
      !isDirect() ||
      !list.length ||
      (list.length === 1 && joints.includes(list[0]));
    if (handle.hidden) return;
    const points = list.map(project);
    const x = points.reduce((s, p) => s + p.x, 0) / points.length,
      y = points.reduce((s, p) => s + p.y, 0) / points.length;
    handle.hidden =
      x < 0 ||
      x > canvas.clientWidth * orbit.viewport.width ||
      y < 0 ||
      y > canvas.clientHeight;
    handle.style.left = x + "px";
    handle.style.top = y + "px";
  });
  view.addEventListener(
    "pointerdown",
    (e) => {
      if ((e.target as Element).closest("#shot")) return;
      if (!isDirect() || e.button !== 0 || dragging || e.altKey) return;
      const rect = canvas.getBoundingClientRect();
      const width = rect.width * orbit.viewport.width;
      if (e.clientX > rect.left + width) return;
      const ray = (event: PointerEvent) =>
        scene.createPickingRay(
          ((event.clientX - rect.left) * canvas.clientWidth) / rect.width,
          ((event.clientY - rect.top) * canvas.clientHeight) / rect.height,
          Matrix.Identity(),
          orbit,
        );
      const fromHandle = handle.contains(e.target as Node);
      const dot = [...dots].find(([, b]) => b === e.target)?.[0];
      const hit = fromHandle
        ? [...selection].at(-1)
        : (dot ??
          pickNode(
            scene.pickWithRay(
              ray(e),
              (m) =>
                m.isPickable &&
                m.isVisible &&
                m.isEnabled() &&
                nodes.includes(m),
              false,
            )!,
            e.ctrlKey,
          ));
      if (!hit) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      stop();
      if (e.shiftKey) {
        select(hit, true);
        return;
      }
      if (!selection.has(hit)) select(hit);
      const list = top();
      const tool = batchMode ? activeTool() : "d";
      const transform = groupTransform(list);
      const normal = orbit.getForwardRay().direction.normalize();
      const center = hit.getAbsolutePosition().clone();
      function point(ev: PointerEvent) {
        const r = ray(ev);
        return r.origin.add(
          r.direction.scale(
            V.Dot(center.subtract(r.origin), normal) /
              V.Dot(r.direction, normal),
          ),
        );
      }
      const start = point(e);
      // Use absolute start positions. A child of a selected parent must not move twice.
      const movers = list.map((n) => {
        const origin = n.getAbsolutePosition().clone(),
          parent = n.parent as N | null;
        if (joints.includes(n) && parent && joints.includes(parent)) {
          const grand = parent.parent as N;
          if (
            /hand|foot|wrist|ankle/i.test(n.name) &&
            !/(index|thumb|ring|middle|little|pinky)/i.test(n.name) &&
            joints.includes(grand)
          ) {
            const base = [parent, grand].map((b) =>
              b.rotationQuaternion!.clone(),
            );
            return (delta: V) => solveLimb(n, origin.add(delta), base, 1);
          }
          const base = parent.rotationQuaternion!.clone();
          return (delta: V) => {
            parent.rotationQuaternion = base.clone();
            parent.computeWorldMatrix(true);
            const a = origin.subtract(parent.getAbsolutePosition()),
              b = a.add(delta);
            const axis = V.Cross(a, b);
            if (axis.lengthSquared() > 1e-14)
              parent.rotate(
                axis.normalize(),
                Math.acos(
                  Math.min(
                    1,
                    Math.max(-1, V.Dot(a.normalize(), b.normalize())),
                  ),
                ),
                Space.WORLD,
              );
          };
        }
        return (delta: V) => n.setAbsolutePosition(origin.add(delta));
      });
      view.setPointerCapture(e.pointerId);
      dragging = true;
      let moved = false;
      function move(ev: PointerEvent) {
        if (ev.pointerId !== e.pointerId) return;
        if (!moved) {
          if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 3)
            return;
          change();
          moved = true;
        }
        const dx = ev.clientX - e.clientX;
        const snap = (v: number, step: number) =>
          ev.ctrlKey ? Math.round(v / step) * step : v;
        if (tool !== "d") {
          const v =
            tool === "r"
              ? snap(dx * 0.6, 15)
              : tool === "s"
                ? Math.max(
                    1,
                    snap(
                      100 * Math.exp(Math.max(-5, Math.min(5, dx / 160))),
                      10,
                    ),
                  )
                : snap(dx * 0.005, 0.05);
          transform(tool, v);
          $("batchValue").textContent =
            +v.toFixed(3) + (tool === "r" ? "°" : tool === "s" ? "%" : "");
          refresh();
          return;
        }
        const delta = point(ev).subtract(start);
        for (const fn of movers) fn(delta);
        refresh();
      }
      function end(ev: PointerEvent) {
        if (ev.pointerId !== e.pointerId) return;
        dragging = false;
        if ($("batchValue")) $("batchValue").textContent = "";
        view.removeEventListener("pointermove", move);
        view.removeEventListener("lostpointercapture", end);
      }
      view.addEventListener("pointermove", move);
      view.addEventListener("lostpointercapture", end);
    },
    true,
  );
}

export let groupAxis: "x" | "y" | "z" = "y";
export function axis(value: typeof groupAxis) {
  groupAxis = value;
}
export function groupTransform(list: N[]) {
  const items = list.map((n) => ({
    n,
    point: n.getAbsolutePosition().clone(),
    rotation: n.rotationQuaternion!.clone(),
    size: n.scaling.clone(),
  }));
  const pivot = items
    .reduce((v, i) => v.addInPlace(i.point), V.Zero())
    .scale(1 / items.length);
  const dir = V.Zero();
  dir[groupAxis] = 1;
  return (tool: string, v: number) => {
    const angle = tool === "r" ? (v * Math.PI) / 180 : 0;
    const scale = tool === "s" ? v / 100 : 1;
    const move = dir.scale(tool === "g" ? v : 0);
    const q = Q.RotationAxis(dir, angle);
    for (const { n, point, rotation, size } of items) {
      const offset = point.subtract(pivot).scale(scale);
      const rotated = V.Zero();
      offset.rotateByQuaternionToRef(q, rotated);
      n.rotationQuaternion = rotation.clone();
      if (angle) n.rotate(dir.clone(), angle, Space.WORLD);
      n.scaling.copyFrom(size.scale(scale));
      n.setAbsolutePosition(pivot.add(rotated).add(move));
      n.computeWorldMatrix(true);
    }
  };
}
