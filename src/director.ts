import {
  TransformNode as Node,
  Quaternion as Q,
  Vector3 as V,
  AnimationGroup,
} from "@babylonjs/core";
import { capture, apply, sample, type Pose, type Key } from "./animation";
import { closed } from "./hand";
import { solveLimb } from "./solver";
import { amount } from "./smooth";
import { scene, $, input, say } from "./stage";
import { tl, draw, ease, end } from "./timeline";
import { curves } from "./game/contract";
import { tr } from "./studio";

type Edit = {
  id: number;
  rotate?: number[];
  offset?: number[];
  target?: number[];
  grip?: number;
};
type Point = { frame: number; edits: Edit[]; sourceFrame?: number };
type Motion = {
  blendIn?: number;
  blendOut?: number;
  start: number;
  end: number;
  source?: number;
  keys: Point[];
  sampleEvery?: number;
  replace?: boolean;
  overwrite?: boolean;
  interpolation?: string;
  name: string;
};
import { tracks } from "./timeline";
import { composed, layerInfo } from "./layers";
type Context = {
  advanced: (method: string, a: any) => Promise<unknown>;
  extra: () => unknown;
  nodes: Node[];
  joints: Node[];
  groups: AnimationGroup[];
  rest: Pose;
  change: () => void;
  seek: (frame: number) => void;
  onKeys: () => void;
  exportFile: (format: string, bone?: number) => Promise<string | undefined>;
};
function mix(a: Pose, b: Pose, x: number): Pose {
  if (x <= 0) return a;
  if (x >= 1) return b;
  return sample(
    [
      { t: 0, p: a },
      { t: 1, p: b },
    ],
    x,
    0,
  );
}
export function director({
  advanced,
  extra,
  nodes,
  joints,
  groups,
  rest,
  change,
  seek,
  onKeys,
  exportFile,
}: Context) {
  let revision = "",
    signature = "",
    root: Node | undefined;
  const node = (id: number) => {
    const n = nodes[id];
    if (!n?.isEnabled()) throw Error("Missing node " + id);
    return n;
  };
  function current() {
    const state = JSON.stringify([
      input("clipname").value,
      extra(),
      end(),
      ease(),
      amount,
      nodes.map((n) => [n.isEnabled(), nodes.indexOf(n.parent as Node)]),
      tl.playing ? null : capture(nodes),
    ]);
    if (signature !== state || root !== nodes[0]) {
      signature = state;
      root = nodes[0];
      revision = crypto.randomUUID();
    }
    return revision;
  }
  function inspect() {
    return {
      activeLayer: tracks.active,
      layers: layerInfo(),
      revision: current(),
      name: input("clipname").value,
      fps: 60,
      frame: Math.round(tl.t),
      end: end(),
      playing: tl.playing,
      interpolation: curves[ease()],
      keys: tl.keys.map((k) => k.t),
      nodes: nodes.flatMap((n, id) =>
        n.isEnabled()
          ? [
              {
                id,
                name: n.name,
                parent: nodes.indexOf(n.parent as Node),
                bone: joints.includes(n),
                world: n
                  .computeWorldMatrix(true)
                  .getTranslation()
                  .asArray()
                  .map((x) => +x.toFixed(5)),
              },
            ]
          : [],
      ),
      sources: groups.map((g, id) => ({
        id,
        name: g.name,
        frames: g.to - g.from,
      })),
    };
  }
  function at(t: number) {
    return tracks.base.length ? composed(t) : capture(nodes);
  }
  function edit(e: Edit) {
    const n = node(e.id);
    if (e.offset) n.position.addInPlace(V.FromArray(e.offset));
    if (e.rotate)
      n.rotationQuaternion = n
        .rotationQuaternion!.multiply(
          Q.FromEulerVector(V.FromArray(e.rotate).scale(Math.PI / 180)),
        )
        .normalize();
    if (e.target) {
      const p = n.parent as Node,
        g = p?.parent as Node;
      if (
        !/hand|foot|wrist|ankle/i.test(n.name) ||
        !joints.includes(n) ||
        !joints.includes(p) ||
        !joints.includes(g)
      )
        throw Error("IK requires a hand or foot and two parent joints");
      solveLimb(
        n,
        V.FromArray(e.target),
        [p.rotationQuaternion!.clone(), g.rotationQuaternion!.clone()],
        1,
      );
    }
    if (e.grip != null) {
      if (!/hand|wrist/i.test(n.name)) throw Error("Select the hand for grip");
      const fingers = joints.filter(
        (c) =>
          c.isDescendantOf(n) &&
          /thumb|index|middle|ring|little|pinky/i.test(c.name),
      );
      if (!fingers.length) throw Error("Finger chain unavailable");
      for (const f of fingers) {
        const base = Q.FromArray(rest[nodes.indexOf(f)], 3);
        f.rotationQuaternion = Q.Slerp(
          base,
          closed.get(f) ?? base.multiply(Q.RotationAxis(V.Right(), 1.25)),
          e.grip,
        );
      }
    }
  }
  function create(m: Motion) {
    if (m.end <= m.start) throw Error("end must exceed start");
    const source = m.source === undefined ? undefined : groups[m.source];
    if (m.source !== undefined && !source) throw Error("Unknown source");
    const points = new Map<number, Point>();
    for (const k of m.keys) {
      if (k.frame < m.start || k.frame > m.end || points.has(k.frame))
        throw Error("Invalid or duplicate frame " + k.frame);
      if (k.sourceFrame !== undefined && !source)
        throw Error("Missing motion source");
      points.set(k.frame, k);
    }
    const authored = [...points.values()].sort((a, b) => a.frame - b.frame);
    if (source) {
      const step = m.sampleEvery ?? 3;
      if ((m.end - m.start) / step > 600) throw Error("Increase sampleEvery");
      for (let t = m.start; t < m.end; t += step)
        if (!points.has(t)) points.set(t, { frame: t, edits: [] });
      if (!points.has(m.end)) points.set(m.end, { frame: m.end, edits: [] });
    }
    if (!points.size || points.size * nodes.length > 150000)
      throw Error("Expected a non-empty, smaller batch");
    if (!m.replace && !m.overwrite && tl.keys.some((k) => points.has(k.t)))
      throw Error(
        "Occupied key. Append after the last frame or explicitly set overwrite",
      );
    const before = capture(nodes),
      result: Key[] = [];
    const channels =
      source?.targetedAnimations.filter(
        (c) =>
          nodes.includes(c.target) &&
          c.target.isEnabled() &&
          ["position", "rotationQuaternion", "scaling"].includes(
            c.animation.targetProperty,
          ),
      ) ?? [];
    if (source && !channels.length)
      throw Error("Source has no editable transforms");
    try {
      for (const k of [...points.values()].sort((a, b) => a.frame - b.frame)) {
        const base = tl.keys.length ? at(k.frame) : before;
        apply(nodes, base);
        if (source) {
          const u = k.sourceFrame ?? (k.frame - m.start) / (m.end - m.start);
          for (const { animation, target } of channels) {
            const v = animation.evaluate(
              source.from + (source.to - source.from) * u,
            );
            if (v instanceof Q || v instanceof V)
              target[animation.targetProperty] = v.clone();
          }
        }
        // Both corrections are evaluated on this frame's moving skeleton.
        // Interpolate their local transforms to retain the underlying motion.
        const left = authored.filter((point) => point.frame < k.frame).at(-1);
        const right = authored.find((point) => point.frame > k.frame);
        if (source && !authored.includes(k) && (left || right)) {
          const skeleton = capture(nodes);
          for (const e of left?.edits ?? []) edit(e);
          const from = capture(nodes);
          apply(nodes, skeleton);
          for (const e of right?.edits ?? []) edit(e);
          const a = left?.frame ?? m.start,
            b = right?.frame ?? m.end;
          apply(nodes, mix(from, capture(nodes), (k.frame - a) / (b - a)));
        } else for (const e of k.edits) edit(e);
        if (m.blendIn || m.blendOut) {
          const weight = Math.min(
            m.blendIn ? (k.frame - m.start) / m.blendIn : 1,
            m.blendOut ? (m.end - k.frame) / m.blendOut : 1,
          );
          apply(nodes, mix(base, capture(nodes), weight));
        }
        const p = capture(nodes);
        if (p.some((v) => !v.every(Number.isFinite)))
          throw Error("Invalid pose");
        result.push({ t: k.frame, p });
      }
    } finally {
      apply(nodes, before);
    }
    const next = (m.replace ? [] : tl.keys.filter((k) => !points.has(k.t)))
      .concat(result)
      .sort((a, b) => a.t - b.t);
    const initial = tl.keys.length === 0;
    change();
    tl.keys = next;
    input("end").value = String(
      m.replace || initial ? m.end : Math.max(end(), m.end),
    );
    input("clipname").value = m.name;
    if (m.interpolation)
      ($("ease") as HTMLSelectElement).selectedIndex = curves.indexOf(
        m.interpolation,
      );
    const first = result[0].t;
    tl.selected = new Set([first]);
    onKeys();
    seek(first);
    draw();
    $("scroll").scrollLeft = Math.max(0, first * tl.zoom - 40);
    say(
      "MCP · " +
        m.name +
        " · " +
        result.length +
        tr(" keys · Ctrl+Z to undo", " ключ. · Ctrl+Z отменить"),
    );
    return {
      revision: current(),
      created: result.length,
      keys: next.map((k) => k.t),
      end: end(),
      saved: false,
    };
  }
  return async (method: string, args: Record<string, unknown>) => {
    if (!$("welcome").hidden || !nodes.length)
      throw Error("Open a PoseFuse project first");
    if (method === "get_status")
      return { status: "ready", project: input("clipname").value };
    if (method === "get_scene") return inspect();
    if (method === "capture_view") {
      const frames = args.frames as number[] | undefined;
      if (frames) {
        if (args.revision !== current()) throw Error("Refresh get_scene first");
        if (
          tl.playing ||
          groups.some((g) => g.isPlaying) ||
          !tracks.base.length ||
          frames.some((t) => t > end())
        )
          throw Error("Pause and select frames inside the animation");
      }
      const canvas = scene.getEngine().getRenderingCanvas()!;
      const image = document.createElement("canvas");
      const count = frames?.length ?? 1;
      const cols = count > 4 ? 3 : Math.min(2, count);
      const w = Math.min(canvas.width, Math.floor(1260 / cols));
      const h = Math.min(
        900,
        Math.max(1, Math.round((canvas.height * w) / canvas.width)),
      );
      image.width = w * cols;
      image.height = h * Math.ceil(count / cols);
      const ctx = image.getContext("2d")!;
      const original = capture(nodes);
      const previous = scene.metadata;
      try {
        scene.metadata = { ...previous, comparing: true };
        for (let i = 0; i < count; i++) {
          if (frames) apply(nodes, at(frames[i]));
          scene.render();
          const x = (i % cols) * w,
            y = Math.floor(i / cols) * h;
          ctx.drawImage(canvas, x, y, w, h);
          if (frames) {
            ctx.strokeStyle = "#383c41";
            ctx.strokeRect(x, y, w, h);
            ctx.fillStyle = "#b8f83a";
            ctx.font = "bold 15px monospace";
            ctx.fillText("F " + frames[i], x + 14, y + 24);
          }
        }
        return image.toDataURL("image/jpeg", 0.88).split(",")[1];
      } finally {
        scene.metadata = previous;
        if (frames) {
          apply(nodes, original);
          scene.render();
        }
      }
    }
    if (
      document.querySelector(
        "dialog[open],:active:is(input,canvas,#dragHandle,#markers button)",
      ) ||
      window.onpointermove
    )
      throw Error("Finish editing or close the dialog first");
    if (args.revision !== current())
      throw Error("Scene changed. Call get_scene first");
    if (method === "inspect_model") return inspect().nodes;
    if (method === "get_skeleton") {
      if (!joints.length) throw Error("No skinned rig");
      return inspect().nodes.filter((n) => n.bone);
    }
    if (method === "list_motion_clips") return inspect().sources;
    if (method === "get_project_info") return inspect();
    if (method === "get_pose") method = "sample_pose";
    if (
      method === "save_animation" ||
      method === "export_project_assets" ||
      method === "export_animation"
    ) {
      args.format =
        method === "save_animation" ? "clip" : (args.format ?? "glb");
      method = "export_motion";
    }
    const frame = Number(args.frame);
    if (method === "sample_pose") {
      const original = capture(nodes);
      try {
        apply(nodes, at(frame));
        const p = capture(nodes);
        return (
          (args.ids as number[] | undefined) ??
          nodes.flatMap((n, i) => (n.isEnabled() ? [i] : []))
        ).map((id) => ({
          id,
          world: node(id).computeWorldMatrix(true).getTranslation().asArray(),
          local: p[id],
        }));
      } finally {
        apply(nodes, original);
      }
    }
    if (method === "preview_motion") {
      if (!tracks.base.length || frame > end())
        throw Error("No animation at this time");
      seek(frame);
      tl.selected.clear();
      draw();
      if (args.play) $("play").click();
      return { revision: current(), playing: tl.playing, frame: tl.t };
    }
    if (tl.playing || groups.some((g) => g.isPlaying))
      throw Error("Pause playback with preview_motion before editing");
    if (method === "create_motion") {
      if (
        (args.replace || args.overwrite) &&
        !confirm("Replace keys / Заменить ключи")
      )
        throw Error("Cancelled");
      return create(args as Motion);
    }
    if (method === "set_bone_transform") {
      const e = args.edit as Edit;
      if (!joints.includes(node(e.id))) throw Error("Select a bone");
      const before = capture(nodes);
      try {
        edit(e);
        const after = capture(nodes);
        apply(nodes, before);
        change();
        apply(nodes, after);
      } catch (err) {
        apply(nodes, before);
        throw err;
      }
      return { revision: current() };
    }
    if (
      ["update_keyframe", "delete_keyframe"].includes(method) &&
      !confirm("Change existing key / Изменить ключ")
    )
      throw Error("Cancelled");
    if (method === "create_keyframe" || method === "update_keyframe") {
      if (tl.keys.some((k) => k.t === frame) !== (method === "update_keyframe"))
        throw Error("Check key existence");
      change();
      tl.keys = tl.keys
        .filter((k) => k.t !== frame)
        .concat({ t: frame, p: capture(nodes) })
        .sort((a, b) => a.t - b.t);
      input("end").value = String(end());
      tl.selected = new Set([frame]);
      onKeys();
      seek(frame);
      draw();
      return { revision: current(), frame };
    }
    if (method !== "export_motion")
      return { result: await advanced(method, args), revision: current() };
    if (method === "export_motion") {
      if (tracks.base.length < 2) throw Error("Add at least two keys");
      const path = await exportFile(
        String(args.format),
        args.bone as number | undefined,
      );
      if (!path) throw Error("Export failed. Check editor status");
      return { path, name: path.split("/").at(-1) };
    }
    throw Error("Unknown command");
  };
}
