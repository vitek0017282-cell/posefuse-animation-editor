import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  FreeCamera,
  HemisphericLight,
  MeshBuilder,
  Scene,
  StandardMaterial,
  ShadowGenerator,
  Mesh,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { GLTF2Export } from "@babylonjs/serializers/glTF";
import { apply, sample, type Key } from "./animation";
import { type Asset, load, read } from "./io";
import { cameraState, orbit, scene } from "./stage";
import { tr } from "./studio";

export async function prop(
  shape: string,
  color: string,
  size: number,
  name: string,
) {
  const world = new Scene(scene.getEngine(), { virtual: true });
  world.useRightHandedSystem = true;
  try {
    const mesh =
      shape === "sphere"
        ? MeshBuilder.CreateSphere(name, { diameter: size }, world)
        : shape === "cylinder"
          ? MeshBuilder.CreateCylinder(
              name,
              { height: size, diameter: size * 0.55, tessellation: 48 },
              world,
            )
          : MeshBuilder.CreateBox(name, { size }, world);
    const m = new StandardMaterial("Finish", world);
    m.diffuseColor = Color3.FromHexString(color);
    mesh.material = m;
    mesh.position.y = size / 2;
    const file = await GLTF2Export.GLBAsync(world, name, {
      exportWithoutWaitingForScene: true,
    });
    return {
      name: name + ".glb",
      url: await read(file.glTFFiles[name + ".glb"] as Blob),
    };
  } finally {
    world.dispose();
  }
}
import { applySurface, type Surface } from "./materials";
type Movie = {
  models: Asset[];
  state: {
    surface: Surface;
    parents: number[];
    keys: Key[];
    end: number;
    ease: number;
    strength: number;
  };
};
// Driver capability reports can succeed even when the encoder cannot start.
async function canEncode(c: VideoEncoderConfig, canvas: HTMLCanvasElement) {
  let valid = false;
  const probe = new VideoEncoder({
    output: () => (valid = true),
    error: () => (valid = false),
  });
  try {
    probe.configure(c);
    const frame = new VideoFrame(canvas, { timestamp: 0, duration: 33333 });
    try {
      probe.encode(frame, { keyFrame: true });
    } finally {
      frame.close();
    }
    await probe.flush();
    return valid;
  } catch {
    return false;
  } finally {
    if (probe.state !== "closed") probe.close();
  }
}
export async function film(
  doc: Movie,
  width: number,
  rate: number,
  view: string,
  ground: boolean,
  signal: AbortSignal,
  report: (n: number, mode: string) => void,
) {
  if (!window.VideoEncoder)
    throw Error(tr("WebCodecs unavailable", "WebCodecs недоступен"));
  const height = (width * 9) / 16;
  const count = Math.ceil((doc.state.end * rate) / 60);
  if (count * width * height > 14e9)
    throw Error(
      tr(
        "Shorten the clip or reduce resolution",
        "Уменьшите разрешение или длину ролика",
      ),
    );
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const engine = new Engine(canvas, true, {
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  let encoder: VideoEncoder | undefined;
  try {
    engine.setSize(width, height);
    const s = new Scene(engine);
    s.useRightHandedSystem = true;
    s.clearColor = new Color4(0.087, 0.099, 0.124, 1);
    const nodes: TransformNode[] = [];
    for (const a of doc.models) {
      signal.throwIfAborted();
      const model = await load(s, a);
      nodes.push(...model.nodes);
      model.groups.forEach((g) => g.dispose());
    }
    if (nodes.length !== doc.state.parents.length)
      throw Error("Model hierarchy changed");
    nodes.forEach((n, i) => (n.parent = nodes[doc.state.parents[i]] ?? null));
    const cam = new ArcRotateCamera(
      "Shot",
      orbit.alpha,
      orbit.beta,
      orbit.radius,
      orbit.target.clone(),
      s,
    );
    cam.minZ = orbit.minZ;
    cam.fov = orbit.fov;
    s.activeCamera = cam;
    if (view === "fps") {
      const values = cameraState(),
        eye = new FreeCamera("Player", Vector3.FromArray(values), s);
      eye.fov = values[3];
      eye.rotation.set(values[4], values[5], 0);
      eye.minZ = 0.08;
      s.activeCamera = eye;
    }
    new HemisphericLight("Fill", Vector3.Up(), s).intensity = 0.7;
    const keyLight = new DirectionalLight("Key", new Vector3(-1, -2, -1), s);
    keyLight.intensity = 1.1;
    if (ground) {
      keyLight.position = new Vector3(4, 8, 4);
      keyLight.shadowMinZ = 0.1;
      keyLight.shadowMaxZ = 30;
      const shadow = new ShadowGenerator(1536, keyLight);
      shadow.useBlurExponentialShadowMap = true;
      shadow.blurKernel = 24;
      shadow.bias = 0.0002;
      for (const n of nodes)
        if (n instanceof Mesh && n.getTotalVertices() > 0)
          shadow.addShadowCaster(n, false);
      const floor = MeshBuilder.CreateGround(
        "Studio floor",
        { width: 160, height: 160 },
        s,
      );
      floor.position.y = -0.006;
      floor.receiveShadows = true;
      const mat = new StandardMaterial("Slate", s);
      mat.diffuseColor = new Color3(0.155, 0.176, 0.208);
      mat.specularColor = Color3.Black();
      floor.material = mat;
      s.fogMode = Scene.FOGMODE_EXP2;
      s.fogDensity = 0.066;
      s.fogColor = new Color3(0.087, 0.099, 0.124);
    }
    const rim = new DirectionalLight("Rim", new Vector3(1, -0.5, 1), s);
    rim.diffuse = new Color3(0.74, 0.83, 1);
    rim.intensity = 0.76;
    applySurface(nodes, doc.state.surface);
    await s.whenReadyAsync();
    let config: VideoEncoderConfig | undefined;
    for (const hw of [
      "prefer-hardware",
      "prefer-software",
      "no-preference",
    ] as const) {
      for (const codec of ["avc1.42002a", "vp09.00.41.08", "vp8"]) {
        const c: VideoEncoderConfig = {
          codec,
          width,
          height,
          framerate: rate,
          bitrate: Math.round(width * height * rate * 0.17),
          hardwareAcceleration: hw,
          ...(codec.startsWith("avc")
            ? { avc: { format: "avc" as const } }
            : {}),
        };
        if (
          (await VideoEncoder.isConfigSupported(c).catch(() => null))?.supported
        ) {
          signal.throwIfAborted();
          if (!(await canEncode(c, canvas))) continue;
          config = c;
          break;
        }
      }
      if (config) break;
    }
    if (!config)
      throw Error(
        tr("No supported video encoder", "Нет доступного видеокодера"),
      );
    const mp4 = config.codec.startsWith("avc"),
      extension = mp4 ? "mp4" : "webm";
    const mode =
      extension.toUpperCase() +
      " · " +
      config.codec.split(".")[0] +
      " · " +
      config.hardwareAcceleration +
      " · " +
      engine.getGlInfo().renderer;
    const mux = mp4
      ? await import("mp4-muxer").then(
          (m) =>
            new m.Muxer({
              target: new m.ArrayBufferTarget(),
              fastStart: "in-memory",
              video: { codec: "avc", width, height },
            }),
        )
      : await import("webm-muxer").then(
          (m) =>
            new m.Muxer({
              target: new m.ArrayBufferTarget(),
              video: {
                codec: config!.codec === "vp8" ? "V_VP8" : "V_VP9",
                width,
                height,
              },
            }),
        );
    let failure: Error | undefined;
    encoder = new VideoEncoder({
      output: (chunk, meta) => {
        try {
          mux.addVideoChunk(chunk, meta);
        } catch (e) {
          failure = e as Error;
        }
      },
      error: (e) => (failure = e),
    });
    encoder.configure(config);
    const start = orbit.alpha;
    for (let i = 0; i < count; i++) {
      signal.throwIfAborted();
      if (failure) throw failure;
      const f = (i * 60) / rate;
      apply(
        nodes,
        sample(doc.state.keys, f, doc.state.ease, doc.state.strength),
      );
      if (view === "turn") cam.alpha = start + (i / count) * Math.PI * 2;
      s.render();
      const timestamp = Math.round((i * 1e6) / rate);
      const frame = new VideoFrame(canvas, {
        timestamp,
        duration: Math.round(((i + 1) * 1e6) / rate) - timestamp,
      });
      try {
        encoder.encode(frame, { keyFrame: i % (rate * 2) === 0 });
      } finally {
        frame.close();
      }
      if (encoder.encodeQueueSize > 5) await encoder.flush();
      if (i % 3 === 0) {
        report((i + 1) / count, mode);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    await encoder.flush();
    if (failure) throw failure;
    signal.throwIfAborted();
    mux.finalize();
    return {
      extension,
      blob: new Blob([mux.target.buffer], { type: "video/" + extension }),
      mode,
    };
  } finally {
    if (encoder && encoder.state !== "closed") encoder.close();
    engine.dispose();
  }
}
