import { clone } from "three/addons/utils/SkeletonUtils.js";
import { lightFigure } from "./figure-light.js";

export const GLOW_INTENSITY = 0.01;

export function cloneModel(source) {
  if (source === undefined) {
    return null;
  }
  const object = clone(source);
  object.traverse((node) => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  return lightFigure(object);
}

export function addCloned(board, source, position, scale, configureMesh) {
  if (source === undefined) {
    return null;
  }
  const object = source.clone(true);
  object.position.copy(position);
  if (typeof scale === "number") {
    object.scale.setScalar(scale);
  } else {
    object.scale.copy(scale);
  }
  object.traverse((node) => {
    if (node.isMesh) {
      configureMesh(node);
    }
  });
  board.add(object);
  return object;
}

function glowMaterial(material, glow) {
  if (material.emissive === undefined) {
    return material;
  }
  const cloned = material.clone();
  if (cloned.emissive.getHex() === 0) {
    cloned.emissive.copy(cloned.color);
    cloned.emissiveIntensity = glow;
  } else {
    cloned.emissiveIntensity = Math.max(cloned.emissiveIntensity ?? 1, glow);
  }
  return cloned;
}

export function addStatic(board, source, position, scale, casts, yaw = 0, glow = 0, glowMaterials = []) {
  const object = addCloned(board, source, position, scale, (node) => {
    node.receiveShadow = true;
    node.castShadow = casts;
    if (glow <= 0 || node.material === undefined) {
      return;
    }
    const original = node.material;
    const list = Array.isArray(original) ? original : [original];
    const cloned = list.map((material) => {
      const copy = glowMaterial(material, glow);
      if (copy !== material) {
        glowMaterials.push(copy);
      }
      return copy;
    });
    node.material = Array.isArray(original) ? cloned : cloned[0];
  });
  if (object !== null) {
    object.rotation.y = yaw;
  }
  return object;
}
