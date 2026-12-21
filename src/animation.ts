import {
  Quaternion as Q,
  Vector3 as V,
  TransformNode,
  Animation,
  AnimationGroup,
  Scene,
} from "@babylonjs/core";
export type Pose = number[][];
export type Key = { t: number; p: Pose };
export function capture(nodes: TransformNode[]) {
  return nodes.map((n) => [
    ...n.position.asArray(),
    ...(n.rotationQuaternion ??= Q.FromEulerVector(n.rotation)).asArray(),
    ...n.scaling.asArray(),
  ]);
}
export function apply(nodes: TransformNode[], p: Pose) {
  p.forEach((v, i) => {
    const n = nodes[i];
    if (n) {
      n.position.copyFromFloats(v[0], v[1], v[2]);
      n.rotationQuaternion = Q.FromArray(v, 3);
      n.scaling.copyFromFloats(v[7], v[8], v[9]);
    }
  });
}
export function curve(x: number, mode: number, strength = 1) {
  const y = [x * x * (3 - 2 * x), x, x * x, 1 - (1 - x) ** 2][mode];
  return x + (y - x) * strength;
}
export function sample(keys: Key[], t: number, mode: number, strength = 1) {
  const i = keys.findIndex((k) => k.t >= t);
  if (i <= 0) return keys[i < 0 ? keys.length - 1 : 0].p;
  const a = keys[i - 1],
    b = keys[i],
    x = (t - a.t) / (b.t - a.t),
    u = curve(x, mode, strength);
  return a.p.map((v, j) => {
    const w = b.p[j] ?? v,
      r = v.map((z, k) => z + (w[k] - z) * u);
    r.splice(
      3,
      4,
      ...Q.Slerp(Q.FromArray(v, 3), Q.FromArray(w, 3), u).asArray(),
    );
    return r;
  });
}
export function bake(
  scene: Scene,
  nodes: TransformNode[],
  keys: Key[],
  mode: number,
  strength = 1,
  duration = keys.at(-1)!.t,
) {
  const group = new AnimationGroup("PoseFuse", scene);
  const frames = Array.from({ length: keys.at(-1)!.t + 1 }, (_, t) =>
    sample(keys, t, mode, strength),
  );
  if (duration > keys.at(-1)!.t) frames.push(frames.at(-1)!);
  nodes.forEach((n, i) =>
    ["position", "rotationQuaternion", "scaling"].forEach((path, k) => {
      const anim = new Animation(path, path, 60, k === 1 ? 2 : 1, 1);
      const values = frames.map((p, frame) => ({
        frame: frame === frames.length - 1 ? duration : frame,
        value: k === 1 ? Q.FromArray(p[i], 3) : V.FromArray(p[i], k ? 7 : 0),
      }));
      if (values.some((v) => !v.value.equals(values[0].value as V & Q))) {
        anim.setKeys(values);
        group.addTargetedAnimation(anim, n);
      }
    }),
  );
  return group;
}
