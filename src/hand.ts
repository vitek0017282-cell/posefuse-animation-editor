import {
  TransformNode as Node,
  Quaternion as Q,
  Vector3 as V,
} from "@babylonjs/core";
import { type Pose } from "./animation";
import { $ } from "./stage";
// Calibrate each joint against the rig's own fist, including thumb opposition.
export const closed = new WeakMap<Node, Q>();
const fingers = ["thumb", "index", "middle", "ring", "pinky"];
export function hand(
  selected: Node,
  nodes: Node[],
  joints: Node[],
  rest: Pose,
  change: () => void,
  refresh: () => void,
  button: (id: string, title: string, fn: () => void) => void,
) {
  let syncHand = () => {};
  const h = $("hand");
  h.replaceChildren();
  const side = (n: Node) => /left|[._-]l\b/i.test(n.name);
  const list = joints.filter((n) => side(n) === side(selected));
  const sets = fingers.map((f) =>
    list.filter((n) =>
      n.name.toLowerCase().replace("little", "pinky").includes(f),
    ),
  );
  if (!sets.flat().length) return syncHand;
  h.innerHTML = "<h3>Кисть</h3>";
  const sliders: HTMLInputElement[] = [];
  function curl(i: number, v: number) {
    sliders[i + 1].value = String(v);
    sets[i].forEach((n, j) => {
      const q = Q.FromArray(rest[nodes.indexOf(n)], 3);
      const target = closed.get(n);
      n.rotationQuaternion = target
        ? Q.Slerp(q, target, v / 100)
        : q.multiply(
            Q.RotationAxis(
              V.Right(),
              v * 0.01 * (i === 0 ? 0.83 : j === 1 ? 1.65 : 1.28),
            ),
          );
    });
    refresh();
  }
  for (const [i, title] of [
    "Вся кисть",
    "Большой",
    "Указательный",
    "Средний",
    "Безымянный",
    "Мизинец",
  ].entries()) {
    const l = document.createElement("label"),
      s = document.createElement("input");
    l.append(title, s);
    h.append(l);
    s.type = "range";
    s.value = "0";
    sliders.push(s);
    s.onpointerdown = change;
    s.onkeydown = (e) => {
      if (e.key.startsWith("Arrow")) {
        e.stopPropagation();
        change();
      }
    };
    s.oninput = () => {
      if (!s.matches(":active") && document.activeElement !== s) change();

      if (i) curl(i - 1, +s.value);
      else {
        const value = +s.value;
        sets.forEach((_, j) => curl(j, value));
      }
    };
  }
  syncHand = () => {
    let total = 0;
    sets.forEach((set, i) => {
      const n = set[0];
      if (!n) return;
      const q = Q.FromArray(rest[nodes.indexOf(n)], 3)
        .conjugate()
        .multiply(n.rotationQuaternion!);
      const target = closed.get(n);
      const base = Q.FromArray(rest[nodes.indexOf(n)], 3);
      const distance = (r: Q) =>
        Math.acos(Math.min(1, Math.abs(Q.Dot(base, r))));
      const v = target
        ? Math.min(
            100,
            Math.round(
              (100 * distance(n.rotationQuaternion!)) /
                Math.max(0.0001, distance(target)),
            ),
          )
        : Math.max(
            0,
            Math.min(
              100,
              Math.round((q.toEulerAngles().x * 100) / (i === 0 ? 0.83 : 1.28)),
            ),
          );
      sliders[i + 1].value = String(v);
      total += v;
    });
    sliders[0].value = String(total / 5);
  };
  syncHand();
  for (const [title, values] of Object.entries({
    Ладонь: [0, 0, 0, 0, 0],
    Свободно: [20, 18, 25, 32, 39],
    Кулак: [100, 100, 100, 100, 100],
    Пистолет: [58, 30, 77, 83, 86],
    Винтовка: [52, 45, 60, 64, 70],
  }))
    button("hand", title, () => {
      change();
      values.forEach((v, i) => curl(i, v));
    });
  return syncHand;
}
