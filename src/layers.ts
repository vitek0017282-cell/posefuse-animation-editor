import {
  tracks,
  tl,
  draw,
  end,
  ease,
  allTracks,
  clearClipboard,
} from "./timeline";
import { sample, type Pose } from "./animation";
import { amount } from "./smooth";
export function composed(t: number): Pose {
  const base = sample(tracks.base, t, ease(), amount).slice();
  for (const layer of tracks.layers) {
    if (!layer.enabled || !layer.weight || !layer.keys.length) continue;
    const pose = sample(layer.keys, t, ease(), amount);
    for (const i of layer.mask)
      base[i] = sample(
        [
          { t: 0, p: [base[i]] },
          { t: 1, p: [pose[i]] },
        ],
        layer.weight,
        1,
      )[0];
  }
  return base;
}
export function flattened() {
  if (!tracks.layers.some((l) => l.enabled && l.keys.length && l.weight))
    return tracks.base;
  if ((end() + 1) * tracks.base[0].p.length > 500000)
    throw Error("Reduce duration before baking layers");
  return Array.from({ length: end() + 1 }, (_, t) => ({ t, p: composed(t) }));
}
export function activate(i: number) {
  if (!allTracks()[i]) throw Error("Unknown layer");
  tracks.active = i;
  tl.selected.clear();
  clearClipboard();
  draw();
}
export function layerInfo() {
  return tracks.layers.map(({ keys, ...l }, i) => ({
    ...l,
    id: i + 1,
    frames: keys.map((k) => k.t),
  }));
}
