import type { Key } from "../animation";
export const curves = ["smoothstep", "linear", "ease-in", "ease-out"];
export type Clip = {
  version: 1;
  strength?: number;
  name: string;
  modelId: string;
  extension: string;
  bones: string[];
  parents: number[];
  fps: number;
  durationFrames: number;
  interpolation: string;
  keys: Key[];
};
export function validate(c: Clip) {
  if (
    c.version !== 1 ||
    (c.strength !== undefined &&
      (!Number.isFinite(c.strength) || c.strength < 0 || c.strength > 1)) ||
    !/^[a-f0-9]{64}$/.test(c.modelId) ||
    !["glb", "gltf"].includes(c.extension) ||
    !/^[\p{L}\p{N}_-]{1,48}$/u.test(c.name) ||
    c.fps !== 60 ||
    !Number.isSafeInteger(c.durationFrames) ||
    c.durationFrames < 1 ||
    c.durationFrames > 36000 ||
    !curves.includes(c.interpolation)
  )
    throw Error("Неверный заголовок клипа");
  if (
    !c.bones.length ||
    new Set(c.bones).size !== c.bones.length ||
    c.bones.some((n) => !n || typeof n !== "string") ||
    c.parents.length !== c.bones.length
  )
    throw Error("Имена костей должны быть уникальными");
  let last = -1;
  if (c.keys.length < 2) throw Error("Нужны две позы");
  for (const { t, p } of c.keys) {
    if (
      !Number.isInteger(t) ||
      t <= last ||
      t > c.durationFrames ||
      p.length !== c.bones.length ||
      p.some(
        (v) =>
          v.length !== 10 ||
          !v.every(Number.isFinite) ||
          Math.abs(Math.hypot(...v.slice(3, 7)) - 1) > 0.001,
      )
    )
      throw Error("Повреждена поза " + t);
    last = t;
  }
}
