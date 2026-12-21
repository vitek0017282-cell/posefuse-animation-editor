import {
  TransformNode,
  Vector3 as V,
  Quaternion as Q,
  Space,
} from "@babylonjs/core";
export function solveLimb(
  tip: TransformNode,
  goal: V,
  base: Q[],
  influence: number,
) {
  const chain = [tip.parent, tip.parent!.parent] as TransformNode[];
  const before = base;
  chain.forEach((n, i) => (n.rotationQuaternion = before[i].clone()));
  // CCD rotates each parent toward the world-space target, starting at the elbow.
  for (let pass = 0; pass < 12; pass++) {
    for (const n of chain) {
      tip.computeWorldMatrix(true);
      const origin = n.getAbsolutePosition(),
        a = tip.getAbsolutePosition().subtract(origin).normalize(),
        b = goal.subtract(origin).normalize();
      const axis = V.Cross(a, b);
      if (axis.lengthSquared() > 1e-10)
        n.rotate(
          axis.normalize(),
          Math.acos(Math.max(-1, Math.min(1, V.Dot(a, b)))),
          Space.WORLD,
        );
    }
  }
  chain.forEach(
    (n, i) =>
      (n.rotationQuaternion = Q.Slerp(
        before[i],
        n.rotationQuaternion!,
        influence,
      )),
  );
}
