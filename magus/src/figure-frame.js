import * as THREE from "three";
import { figureSlots } from "./figure-look.js";

const HUMAN_HEAD = 0.94;

export function measureFigure(model) {
  if (model === null || model === undefined) {
    return { baseY: 0, height: 1, headY: 0.86 };
  }
  const slots = figureSlots(model);
  model.updateMatrixWorld(true);
  const excluded = new Set();
  for (const slot of [slots.l, slots.r]) {
    if (slot) {
      slot.traverse((node) => excluded.add(node));
    }
  }
  const box = new THREE.Box3();
  const part = new THREE.Box3();
  model.traverse((node) => {
    if (excluded.has(node) || node.geometry === undefined) {
      return;
    }
    if (node.geometry.boundingBox === null) {
      node.geometry.computeBoundingBox();
    }
    part.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld);
    box.union(part);
  });
  const rawHeight = box.isEmpty() ? 0 : box.max.y - box.min.y;
  const height = Math.max(0.4, rawHeight);
  const baseY = Number.isFinite(box.min.y) ? box.min.y : 0;
  let headY = baseY + 0.86 * height;
  if (slots.head !== null) {
    const world = slots.head.getWorldPosition(new THREE.Vector3());
    if (Number.isFinite(world.y)) {
      headY = world.y;
    }
  }
  return { baseY, height, headY };
}

export function bodyFrame(size, { fov, aspect }) {
  const height = Math.max(0.4, size.height);
  const baseY = Number.isFinite(size.baseY) ? size.baseY : 0;
  const tanHalf = Math.tan((fov * Math.PI) / 360);
  const targetY = baseY + 0.56 * height;
  const vertical = (height * 1.24) / 2 / tanHalf;
  const horizontal = (height * 0.75) / 2 / (tanHalf * Math.max(0.001, aspect));
  const dist = Math.max(vertical, horizontal) * 1.06;
  return {
    position: [dist * 0.18, targetY + height * 0.12, dist],
    target: [0, targetY, 0],
  };
}

export function headFrame(headPoint, height, { fov }) {
  const figureHeight = Math.max(0.4, height);
  const tanHalf = Math.tan((fov * Math.PI) / 360);
  const dist = (figureHeight * 0.34) / 2 / tanHalf;
  const target = [headPoint[0], headPoint[1] + figureHeight * 0.05, headPoint[2]];
  return {
    position: [
      target[0] + dist * 0.14,
      target[1] + figureHeight * 0.02,
      target[2] + dist,
    ],
    target,
  };
}

export function figureRise(model) {
  return Math.max(1, measureFigure(model).headY / HUMAN_HEAD);
}

export function figureStats(model) {
  let triangles = 0;
  const materials = new Set();
  const visit = (node) => {
    if (!node.visible) {
      return;
    }
    if (node.isMesh && node.geometry) {
      const geometry = node.geometry;
      const count = geometry.index
        ? geometry.index.count
        : geometry.attributes?.position?.count ?? 0;
      triangles += Math.floor(count / 3);
      const list = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of list) {
        if (material) {
          materials.add(material);
        }
      }
    }
    for (const child of node.children) {
      visit(child);
    }
  };
  visit(model);
  return { triangles, materials: materials.size };
}
