import { solveLimb } from "./src/solver";
import { Vector3 } from "@babylonjs/core";
import { NullEngine, Scene } from "@babylonjs/core";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { load } from "./src/io";
import { bindClip } from "./src/game/player";
import { validate, type Clip } from "./src/game/contract";
import { capture } from "./src/animation";
async function main() {
  const dir = "game/animations/";
  const file =
    process.argv[2] ??
    readdirSync(dir)
      .filter((n) => n.endsWith(".echoanim.json"))
      .map((n) => dir + n)
      .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
  if (!file) throw Error("Нет клипов");
  const c: Clip = JSON.parse(readFileSync(file, "utf8"));
  validate(c);
  const name = c.modelId + "." + c.extension,
    bytes = readFileSync("game/models/" + name);
  const id = createHash("sha256").update(bytes).digest("hex");
  const engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  try {
    const { joints } = await load(scene, {
      name,
      url: "data:;base64," + bytes.toString("base64"),
    });
    for (const hand of joints.filter((n) => /^DEF-hand\.[LR]$/.test(n.name))) {
      hand.computeWorldMatrix(true);
      const goal = hand.getAbsolutePosition().add(new Vector3(0, -0.12, 0.1));
      const chain = [hand.parent, hand.parent?.parent] as typeof joints;
      const base = chain.map((n) => n.rotationQuaternion!.clone());
      solveLimb(hand, goal, base, 1);
      hand.computeWorldMatrix(true);
      assert(Vector3.Distance(hand.getAbsolutePosition(), goal) < 0.05);
      solveLimb(hand, goal, base, 0);
      chain.forEach((n, i) =>
        assert(n.rotationQuaternion!.equalsWithEpsilon(base[i], 0.00001)),
      );
      console.log("IK", hand.name, "OK");
    }
    const play = bindClip(c, id, [...joints].reverse());
    assert.throws(() => bindClip(c, "wrong", joints), /другой/);
    assert.throws(() => bindClip(c, id, joints.slice(1)), /кость/);
    assert.throws(
      () => bindClip({ ...c, parents: c.parents.map(() => -1) }, id, joints),
      /иерархия/,
    );
    const ordered = c.bones.map((n) => joints.find((j) => j.name === n)!);
    for (const key of c.keys) {
      play(key.t / c.fps);
      const actual = capture(ordered);
      actual.forEach((v, i) => {
        const w = key.p[i];
        assert(
          Math.abs(
            Math.abs(v.slice(3, 7).reduce((s, x, j) => s + x * w[j + 3], 0)) -
              1,
          ) < 0.002,
        );
        for (const j of [0, 1, 2, 7, 8, 9])
          assert(Math.abs(v[j] - w[j]) < 1e-5);
      });
    }
    for (let t = 0; t <= c.durationFrames; t++) {
      play(t / c.fps);
      assert(capture(joints).flat().every(Number.isFinite));
    }
    console.log(
      "OK",
      file,
      c.name,
      c.bones.length,
      "bones",
      c.keys.length,
      "keys",
      c.durationFrames,
      "frames",
    );
  } finally {
    engine.dispose();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
