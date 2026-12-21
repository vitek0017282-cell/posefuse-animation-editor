import { Scene, SceneLoader, TransformNode } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
export type Asset = { name: string; url: string };
export function read(f: Blob) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(f);
  });
}
export async function assets(files: File[]) {
  return Promise.all(
    files
      .filter((f) => /\.gl(tf|b)$/i.test(f.name))
      .map(async (f) => {
        let blob: Blob = f;
        if (/gltf$/i.test(f.name)) {
          const doc = JSON.parse(await f.text());
          for (const item of [...(doc.buffers ?? []), ...(doc.images ?? [])])
            if (item.uri && !item.uri.startsWith("data:")) {
              const dep = files.find(
                (g) => g.name === decodeURIComponent(item.uri.split("/").pop()),
              );
              if (!dep) throw Error("Добавьте файл " + item.uri);
              item.uri = await read(dep);
            }
          blob = new Blob([JSON.stringify(doc)], { type: "model/gltf+json" });
        }
        return { name: f.name, url: await read(blob) };
      }),
  );
}
export async function load(scene: Scene, a: Asset) {
  if (a.url.startsWith("data:")) {
    const raw = atob(a.url.slice(a.url.indexOf(",") + 1)),
      bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    const doc = JSON.parse(
      new TextDecoder().decode(
        raw.startsWith("glTF")
          ? bytes.subarray(
              20,
              20 + new DataView(bytes.buffer).getUint32(12, true),
            )
          : bytes,
      ),
    );
    for (const r of [...(doc.images ?? []), ...(doc.buffers ?? [])])
      if (r.uri && !r.uri.startsWith("data:"))
        throw Error(
          "External resource blocked. Embed all textures and buffers.",
        );
    for (const skin of doc.skins ?? []) {
      if (
        !skin.joints?.length ||
        new Set(skin.joints).size !== skin.joints.length ||
        skin.joints.some((j: number) => !doc.nodes?.[j])
      )
        throw Error("Invalid skin joints");
    }
    const visiting = new Set<number>(),
      done = new Set<number>();
    function walk(i: number) {
      if (done.has(i)) return;
      if (visiting.has(i) || !doc.nodes[i])
        throw Error("Invalid node hierarchy");
      visiting.add(i);
      for (const child of doc.nodes[i].children ?? []) walk(child);
      visiting.delete(i);
      done.add(i);
    }
    doc.nodes?.forEach((_: unknown, i: number) => walk(i));
  }
  SceneLoader.OnPluginActivatedObservable.addOnce((plugin) => {
    if ("animationStartMode" in plugin) plugin.animationStartMode = 0;
  });
  const res = await SceneLoader.ImportMeshAsync(
    "",
    "",
    a.url,
    scene,
    undefined,
    /gltf$/i.test(a.name) ? ".gltf" : ".glb",
  );
  res.animationGroups.forEach((g) => {
    g.stop();
  });
  const nodes: TransformNode[] = [...res.meshes, ...res.transformNodes];
  nodes[0].name = a.name;
  const joints = res.skeletons.flatMap((s) =>
    s.bones
      .map((b) => b.getTransformNode())
      .filter((n): n is TransformNode => !!n),
  );
  const weighted = res.meshes.some(
    (m) =>
      m.skeleton &&
      m.isVerticesDataPresent("matricesIndices") &&
      m.getVerticesData("matricesWeights")?.some((v) => v > 0),
  );
  return { nodes, joints: weighted ? joints : [], groups: res.animationGroups };
}
export function download(name: string, value: unknown) {
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(value)], { type: "application/json" }),
  );
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
