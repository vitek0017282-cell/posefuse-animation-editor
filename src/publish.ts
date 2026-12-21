import { flattened } from "./layers";
import { amount } from "./smooth";
import { type TransformNode } from "@babylonjs/core";
import { type Asset } from "./io";
import { tl, ease, end } from "./timeline";
import { bindClip, parents } from "./game/player";
import { curves, type Clip } from "./game/contract";
export async function publish(
  name: string,
  asset: Asset,
  nodes: TransformNode[],
  bones: TransformNode[],
) {
  const indices = bones.map((n) => nodes.indexOf(n));
  const response = await fetch(asset.url);
  if (!response.ok) throw Error("Модель недоступна");
  const data = await response.blob();
  const modelId = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await data.arrayBuffer()),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
  const clip: Clip = {
    version: 1,
    strength: amount,
    name,
    modelId,
    extension: asset.name.toLowerCase().endsWith(".gltf") ? "gltf" : "glb",
    fps: 60,
    durationFrames: end(),
    bones: bones.map((n) => n.name),
    parents: parents(bones),
    interpolation: curves[ease()],
    keys: flattened().map((k) => ({ t: k.t, p: indices.map((i) => k.p[i]) })),
  };
  bindClip(clip, modelId, bones);
  if (
    !clip.keys.some(
      (k) => JSON.stringify(k.p) !== JSON.stringify(clip.keys[0].p),
    )
  )
    throw Error("Позы костей одинаковы");
  const { read } = await import("./io");
  const r = await fetch("/__echo/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clip, model: (await read(data)).split(",")[1] }),
  });
  const path = await r.text();
  if (!r.ok || !path.startsWith("game/animations/"))
    throw Error(path.slice(0, 150) || "Запустите редактор из VS Code");
  return path;
}
