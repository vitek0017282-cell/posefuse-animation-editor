import { $, input } from "./stage";
import type { Key } from "./animation";
export type Layer = {
  name: string;
  enabled: boolean;
  weight: number;
  mask: number[];
  keys: Key[];
};
export const tracks = { active: 0, base: [] as Key[], layers: [] as Layer[] };
export function allTracks() {
  return [tracks.base, ...tracks.layers.map((l) => l.keys)];
}
export const tl = {
  t: 0,
  get keys(): Key[] {
    return tracks.active ? tracks.layers[tracks.active - 1].keys : tracks.base;
  },
  set keys(k: Key[]) {
    if (tracks.active) tracks.layers[tracks.active - 1].keys = k;
    else tracks.base = k;
  },
  playing: false,
  selected: new Set<number>(),
  zoom: 8,
};
let clipboard: Key[] = [];
export function clearClipboard() {
  clipboard = [];
}
export const ease = () => ($("ease") as HTMLSelectElement).selectedIndex;
export const end = () =>
  Math.max(
    1,
    Math.min(36000, Math.round(+input("end").value)),
    ...allTracks().map((k) => k.at(-1)?.t ?? 0),
  );
export function position() {
  $("time").textContent = Math.round(tl.t) + " / " + end();
  const cursor = $("track").querySelector("u");
  if (cursor) cursor.style.left = 16 + tl.t * tl.zoom + "px";
}
export function draw() {
  const track = $("track");
  track.replaceChildren();
  track.dataset.count = String(tl.keys.length);
  const meter = document.getElementById("keyCount");
  if (meter)
    meter.textContent =
      (document.documentElement.lang === "ru" ? "Ключи · " : "Keys · ") +
      tl.keys.length;
  track.classList.toggle("empty", !tl.keys.length);
  track.style.setProperty(
    "--tick",
    Math.ceil(40 / tl.zoom / 5) * 5 * tl.zoom + "px",
  );
  track.style.width = 32 + end() * tl.zoom + "px";
  for (let t = 0; t <= end(); t += Math.ceil(40 / tl.zoom / 5) * 5) {
    const s = document.createElement("span");
    s.textContent = "│ " + t;
    s.style.left = 13 + t * tl.zoom + "px";
    track.append(s);
  }
  for (const k of tl.keys) {
    const d = document.createElement("em");
    d.dataset.t = String(k.t);
    d.title = "◆  " + k.t;
    d.style.left = 16 + k.t * tl.zoom + "px";
    d.classList.toggle("on", tl.selected.has(k.t));
    track.append(d);
  }
  track.append(document.createElement("u"));
  position();
}
export function setup(seek: (t: number) => void, change: () => void) {
  const track = $("track");
  const frame = (e: PointerEvent) =>
    Math.min(
      end(),
      Math.max(
        0,
        Math.round(
          (e.clientX - track.getBoundingClientRect().left - 16) / tl.zoom,
        ),
      ),
    );
  track.onpointerdown = (e) => {
    if (e.button !== 0) return;
    const value = (e.target as HTMLElement).dataset.t;
    if (value === undefined) {
      tl.selected.clear();
      seek(frame(e));
      draw();
      window.onpointermove = (e) => {
        const next = frame(e);
        if (tl.t !== next) seek(next);
      };
    } else {
      const t = +value;
      if (e.shiftKey && tl.selected.has(t)) {
        tl.selected.delete(t);
        draw();
        return;
      }
      if (!e.shiftKey && !tl.selected.has(t)) tl.selected.clear();
      tl.selected.add(t);
      seek(t);
      draw();
      const moving = tl.keys.filter((k) => tl.selected.has(k.t)),
        start = moving.map((k) => k.t),
        limit = end();
      const diamonds = Array.from(track.querySelectorAll<HTMLElement>("em.on"));
      const blocked = new Set(
        tl.keys.filter((k) => !tl.selected.has(k.t)).map((k) => k.t),
      );
      let changed = false,
        previous = 0;
      window.onpointermove = (e) => {
        const delta = Math.max(
          -start[0],
          Math.min(limit - start.at(-1)!, frame(e) - t),
        );
        if (delta === previous || start.some((t) => blocked.has(t + delta)))
          return;
        previous = delta;
        if (!changed) change();
        changed = true;
        moving.forEach((k, i) => (k.t = start[i] + delta));
        tl.selected = new Set(moving.map((k) => k.t));
        tl.keys.sort((a, b) => a.t - b.t);
        seek(t + delta);
        diamonds.forEach((el, i) => {
          el.dataset.t = String(moving[i].t);
          el.style.left = 16 + moving[i].t * tl.zoom + "px";
        });
      };
    }
    const finish = () => {
      window.onpointermove = null;
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      window.removeEventListener("blur", finish);
      draw();
    };
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("blur", finish);
  };
  $("minus").onclick = () => {
    tl.zoom = Math.max(1, tl.zoom / 1.5);
    draw();
  };
  $("plus").onclick = () => {
    tl.zoom = Math.min(64, tl.zoom * 1.5);
    draw();
  };
  $("end").onchange = () => {
    change();
    input("end").value = String(end());
    seek(tl.t);
    draw();
  };
  return (op: string) => {
    if (op === "copy")
      clipboard = structuredClone(tl.keys.filter((k) => tl.selected.has(k.t)));
    else if (op === "delete" || clipboard.length) {
      change();
      if (op === "delete") {
        const first = Math.min(...tl.selected);
        if (
          !tracks.active &&
          tracks.layers.length &&
          tl.keys.every((k) => tl.selected.has(k.t))
        ) {
          alert("Keep one base key or clear animation");
          return;
        }
        tl.keys = tl.keys.filter((k) => !tl.selected.has(k.t));
        tl.selected.clear();
        const next =
          [...tl.keys].reverse().find((k) => k.t < first) ?? tl.keys[0];
        if (next) tl.selected.add(next.t);
        tl.t = next?.t ?? 0;
      } else {
        const pasted = clipboard.map((k) => ({
          ...k,
          t: Math.round(tl.t) + k.t - clipboard[0].t,
        }));
        if (pasted.some((k) => k.t > 36000)) return;
        if (
          pasted.some((k) => tl.keys.some((old) => old.t === k.t)) &&
          !confirm("Replace existing keys?")
        )
          return;
        tl.selected = new Set(pasted.map((k) => k.t));
        tl.keys = tl.keys
          .filter((k) => !tl.selected.has(k.t))
          .concat(pasted)
          .sort((a, b) => a.t - b.t);
      }
      seek(tl.t);
      draw();
    }
  };
}
