import {
  PBRMaterial,
  Color3,
  Texture,
  Mesh,
  TransformNode,
} from "@babylonjs/core";
export type MaterialEdit = {
  color?: string;
  emissive?: string;
  metallic?: number;
  roughness?: number;
  scale?: number;
  angle?: number;
  base?: string;
  normal?: string;
  glow?: string;
  mr?: string;
};
export type Surface = {
  assets: Record<string, string>;
  values: Record<number, MaterialEdit>;
};
export const empty = (): Surface => ({ assets: {}, values: {} });
export function materials(nodes: TransformNode[]) {
  const result = new Map<number, PBRMaterial>();
  nodes.forEach((n, i) => {
    if (
      n instanceof Mesh &&
      n.isEnabled() &&
      n.material instanceof PBRMaterial &&
      ![...result.values()].includes(n.material)
    )
      result.set(i, n.material);
  });
  return result;
}
const original = new WeakMap<PBRMaterial, PBRMaterial>();
const slots = {
  base: "albedoTexture",
  normal: "bumpTexture",
  glow: "emissiveTexture",
  mr: "metallicTexture",
} as const;
export function validateSurface(nodes: TransformNode[], data: Surface) {
  for (const url of Object.values(data.assets))
    if (!/^data:image\/(png|jpeg);base64,[a-zA-Z0-9+/=]+$/.test(url))
      throw Error("Expected embedded PNG/JPEG");
  for (const [id, v] of Object.entries(data.values)) {
    if (!materials(nodes).has(+id)) throw Error("Missing material " + id);
    for (const slot of Object.keys(slots) as (keyof typeof slots)[])
      if (v[slot] && !Object.hasOwn(data.assets, v[slot]!))
        throw Error("Missing texture " + v[slot]);
    for (const val of [v.color, v.emissive])
      if (val && !/^#[0-9a-f]{6}$/i.test(val)) throw Error("Invalid color");
    for (const val of [v.metallic, v.roughness, v.scale, v.angle])
      if (val !== undefined && !Number.isFinite(val))
        throw Error("Invalid material value");
  }
}
export function applySurface(nodes: TransformNode[], data: Surface) {
  for (const [i, m] of materials(nodes)) {
    const v = data.values[i] ?? {};
    if (!original.has(m) && !data.values[i]) continue;
    if (!original.has(m)) original.set(m, m.clone("PoseFuse original", false)!);
    const src = original.get(m)!;
    m.albedoColor = v.color
      ? Color3.FromHexString(v.color)
      : src.albedoColor.clone();
    m.emissiveColor = v.emissive
      ? Color3.FromHexString(v.emissive)
      : src.emissiveColor.clone();
    m.metallic = v.metallic ?? src.metallic;
    m.roughness = v.roughness ?? src.roughness;
    for (const slot of Object.keys(slots) as (keyof typeof slots)[]) {
      const prop = slots[slot],
        name = v[slot],
        old = m[prop];
      if (
        old?.metadata?.posefuse &&
        old.metadata.url !== data.assets[name ?? ""]
      )
        old.dispose();
      if (!name) {
        m[prop] = src[prop];
        continue;
      }
      const url = data.assets[name];
      const tex =
        old instanceof Texture && old.metadata?.url === url
          ? old
          : new Texture(url, m.getScene(), false, false);
      tex.metadata = { posefuse: true, url };
      tex.name = name;
      tex.gammaSpace = slot === "base" || slot === "glow";
      tex.uScale = tex.vScale = v.scale ?? 1;
      tex.wAng = ((v.angle ?? 0) * Math.PI) / 180;
      m[prop] = tex;
      if (slot === "mr") {
        m.useRoughnessFromMetallicTextureAlpha = false;
        m.useRoughnessFromMetallicTextureGreen = true;
        m.useMetallnessFromMetallicTextureBlue = true;
      }
    }
  }
}
export async function checkImage(url: string) {
  if (!/^data:image\/(png|jpeg);base64,/.test(url) || url.length > 12000000)
    throw Error("PNG/JPEG up to 9 MB");
  const image = new Image();
  image.src = url;
  await image.decode();
  if (image.width > 8192 || image.height > 8192) throw Error("Maximum 8192 px");
}
