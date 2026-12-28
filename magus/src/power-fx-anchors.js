import * as THREE from "three";

const CHEST_FALLBACK = 0.72;
const HAND_FALLBACK = 0.7;
const HEAD_ABOVE_CHEST = 0.3;
const BLADE_FALLBACK = 0.7;
const scratch = new THREE.Vector3();
const bounds = new THREE.Box3();
const bladeLengths = new WeakMap();

export function point(x = 0, y = 0, z = 0) {
  return { x, y, z };
}

export function copyPoint(target, source) {
  target.x = source.x;
  target.y = source.y;
  target.z = source.z;
  return target;
}

function boneAt(bone, out) {
  bone.getWorldPosition(scratch);
  return copyPoint(out, scratch);
}

export function feetAt(view, out) {
  out.x = view.group.position.x;
  out.y = 0;
  out.z = view.group.position.z;
  return out;
}

export function chestAt(view, out) {
  if (view.chest) {
    return boneAt(view.chest, out);
  }
  feetAt(view, out);
  out.y = CHEST_FALLBACK;
  return out;
}

export function headAt(view, out) {
  chestAt(view, out);
  out.y += HEAD_ABOVE_CHEST;
  return out;
}

export function handAt(view, side, out) {
  const bone = view.bones?.[side];
  if (bone) {
    return boneAt(bone, out);
  }
  feetAt(view, out);
  out.y = HAND_FALLBACK;
  return out;
}

export function castingSide(view, toward) {
  if (!view.bones?.l || !view.bones?.r) {
    return view.bones?.l ? "l" : "r";
  }
  const dx = toward.x - view.group.position.x;
  const dz = toward.z - view.group.position.z;
  view.bones.l.getWorldPosition(scratch);
  const left = scratch.x * dx + scratch.z * dz;
  view.bones.r.getWorldPosition(scratch);
  return scratch.x * dx + scratch.z * dz > left ? "r" : "l";
}

function bladeLength(object) {
  let length = bladeLengths.get(object);
  if (length === undefined) {
    length = 0;
    const inverse = new THREE.Matrix4().copy(object.matrixWorld).invert();
    const local = new THREE.Matrix4();
    object.traverse((node) => {
      if (node.isMesh) {
        node.geometry.computeBoundingBox();
        local.multiplyMatrices(inverse, node.matrixWorld);
        bounds.copy(node.geometry.boundingBox).applyMatrix4(local);
        length = Math.max(length, bounds.max.y);
      }
    });
    bladeLengths.set(object, length);
  }
  return length;
}

export function weaponTip(view, out) {
  const weapon = view.weapons?.r?.object ?? null;
  if (weapon === null) {
    handAt(view, "r", out);
    out.y += BLADE_FALLBACK;
    return out;
  }
  scratch.set(0, bladeLength(weapon), 0).applyMatrix4(weapon.matrixWorld);
  return copyPoint(out, scratch);
}
