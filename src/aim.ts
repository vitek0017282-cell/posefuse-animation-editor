import { Quaternion as Q, TransformNode, Vector3 as V } from "@babylonjs/core";
import { setCamera } from "./stage";
export function alignAim(rig: TransformNode[], weapon?: TransformNode) {
  function at(name: string) {
    const node = rig.find((n) => n.name === "DEF-" + name);
    if (!node) throw Error("Для этой настройки нужен Hero");
    node.computeWorldMatrix(true);
    return node.getAbsolutePosition().clone();
  }
  const head = at("head"),
    index = at("f_index.01.R"),
    little = at("f_pinky.01.R");
  const grip = V.Center(index, little);
  const forward = grip.subtract(head);
  forward.y = 0;
  forward.normalize();
  const eye = head.add(new V(0, 0.108, 0)).add(forward.scale(0.135));
  const yaw = Math.atan2(forward.x, forward.z);
  const sight = grip.add(new V(0, 0.115, 0));
  const pitch = Math.atan2(
    eye.y - sight.y,
    Math.hypot(eye.x - sight.x, eye.z - sight.z),
  );
  // Babylon right-handed FreeCamera looks along negative Z.
  setCamera([...eye.asArray(), 1.35, -pitch, yaw + Math.PI]);
  if (weapon) {
    weapon.parent = null;
    weapon.scaling.setAll(0.36);
    weapon.rotationQuaternion = Q.RotationYawPitchRoll(yaw, 0, 0);
    weapon.position.copyFrom(
      grip.add(forward.scale(0.055)).add(new V(0, 0.045, 0)),
    );
    weapon.computeWorldMatrix(true);
    weapon.setParent(rig.find((n) => n.name === "DEF-hand.R")!);
  }
}
