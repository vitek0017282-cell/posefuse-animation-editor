import { solveLimb } from "./solver";
import {
  Quaternion as Q,
  Vector3 as V,
  TransformNode,
  Space,
} from "@babylonjs/core";
import { scene, attach, mode, $ } from "./stage";
const target = new TransformNode("IK target", scene);
let tip: TransformNode | null = null;
const weight = document.createElement("input");
weight.type = "range";
weight.value = "100";
weight.title = "Вес IK";
const line = document.createElement("label");
const toggle = document.createElement("button");
toggle.textContent = "IK · 2 сустава (β)";
line.id = "ikControls";
line.append(toggle, weight);
$("props").insertBefore(line, $("camera"));
export function disableIK() {
  if (tip) attach(tip);
  tip = null;
  toggle.classList.remove("on");
}
export function bindIK(
  current: () => TransformNode,
  joints: TransformNode[],
  change: () => void,
) {
  toggle.onclick = () => {
    if (tip) return disableIK();
    const n = current();
    if (
      !joints.includes(n.parent as TransformNode) ||
      !joints.includes(n.parent?.parent as TransformNode)
    ) {
      $("status").textContent =
        "Выберите конечную кость с двумя родительскими суставами";
      return;
    }
    change();
    tip = n;
    last.setAll(NaN);
    base = [n.parent, n.parent!.parent].map((x) =>
      (x as TransformNode).rotationQuaternion!.clone(),
    );
    target.position.copyFrom(n.getAbsolutePosition());
    mode("g");
    attach(target);
    toggle.classList.add("on");
  };
}
let last = V.Zero(),
  base: Q[] = [];
weight.oninput = () => last.setAll(NaN);
export function solve() {
  if (!tip || last.equals(target.position)) return;
  last.copyFrom(target.position);
  solveLimb(tip, target.position, base, +weight.value / 100);
}
