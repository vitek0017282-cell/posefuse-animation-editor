import type { TransformNode } from "@babylonjs/core";
import { apply, sample } from "../animation";
import { validate, curves, type Clip } from "./contract";
export function parents(bones: TransformNode[]) {
  return bones.map((n) => {
    let p = n.parent;
    while (p && !bones.includes(p as TransformNode)) p = p.parent;
    return bones.indexOf(p as TransformNode);
  });
}
export function bindClip(c: Clip, id: string, joints: TransformNode[]) {
  validate(c);
  if (id !== c.modelId) throw Error("Клип для другой модели");
  const byName = new Map(joints.map((n) => [n.name, n]));
  const ordered = c.bones.map((name) => {
    const n = byName.get(name);
    if (!n) throw Error("Отсутствует кость " + name);
    return n;
  });
  if (
    joints.length !== ordered.length ||
    parents(ordered).some((p, i) => p !== c.parents[i])
  )
    throw Error("Несовместимая иерархия");
  return (seconds: number, loop = false) => {
    const frame = Math.max(0, seconds * c.fps);
    apply(
      ordered,
      sample(
        c.keys,
        loop ? frame % c.durationFrames : Math.min(frame, c.durationFrames),
        curves.indexOf(c.interpolation),
        c.strength,
      ),
    );
  };
}
