import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { lightFigure } from "./figure-light.js";
import { applyLook, resolveLook } from "./figure-look.js";
import { pieceLook, pieceSpec, wearPiece } from "./figure-piece.js";

function stripDots(name) {
  return String(name ?? "").replace(/\./g, "");
}

let sourceCaches = new WeakMap();
let cacheOwners = new Set();

function cacheOwner(source) {
  let owner = sourceCaches.get(source);
  if (owner === undefined) {
    owner = {
      entries: new Map(),
      dispose() {
        for (const geometry of this.entries.values()) {
          geometry.dispose();
        }
        this.entries.clear();
      },
    };
    sourceCaches.set(source, owner);
    cacheOwners.add(owner);
  }
  return owner;
}

function disposeAllCaches() {
  for (const owner of cacheOwners) {
    owner.dispose();
  }
  cacheOwners = new Set();
  sourceCaches = new WeakMap();
}

export const figureGeometryCache = {
  clear(source) {
    if (source === undefined) {
      disposeAllCaches();
      return;
    }
    const owner = sourceCaches.get(source);
    if (owner === undefined) {
      return;
    }
    owner.dispose();
    cacheOwners.delete(owner);
    sourceCaches.delete(source);
  },
  dispose() {
    disposeAllCaches();
  },
};

function collectMaterials(object, output) {
  object.traverse((node) => {
    if (!node.isMesh || !node.material) {
      return;
    }
    const list = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of list) {
      if (material) {
        output.add(material);
      }
    }
  });
  return output;
}

function attributeKey(geometry) {
  const attributes = Object.keys(geometry.attributes)
    .sort()
    .map((name) => {
      const attribute = geometry.attributes[name];
      return [
        name,
        attribute.itemSize,
        attribute.normalized === true ? 1 : 0,
        attribute.array?.constructor?.name ?? "",
      ].join(":");
    })
    .join(",");
  return `${geometry.index !== null ? "i" : "n"}|${attributes}`;
}

function hasMorphTargets(mesh) {
  const morphAttributes = mesh.geometry?.morphAttributes ?? {};
  for (const list of Object.values(morphAttributes)) {
    if (Array.isArray(list) && list.length > 0) {
      return true;
    }
  }
  return false;
}

function matrixKey(matrix) {
  return matrix.elements.join(",");
}

function visibleInTree(node, root) {
  let current = node;
  while (current !== null && current !== undefined) {
    if (current.visible === false) {
      return false;
    }
    if (current === root) {
      break;
    }
    current = current.parent;
  }
  return true;
}

function dropHidden(node, hidden) {
  for (const child of [...node.children]) {
    if (hidden.has(stripDots(child.name))) {
      child.removeFromParent();
      continue;
    }
    dropHidden(child, hidden);
  }
}

function skeletonKey(skeleton) {
  const bones = skeleton.bones.map((bone) => bone.uuid).join(",");
  const inverses = skeleton.boneInverses
    .map((matrix) => matrix.elements.join(","))
    .join(";");
  return `${bones}|${inverses}`;
}

function shareSkeletons(skinnedMeshes) {
  const groups = new Map();
  for (const mesh of skinnedMeshes) {
    const skeleton = mesh.skeleton;
    if (!skeleton) {
      continue;
    }
    const key = skeletonKey(skeleton);
    let group = groups.get(key);
    if (group === undefined) {
      group = { skeleton, meshes: [], index: groups.size };
      groups.set(key, group);
    }
    group.meshes.push(mesh);
  }
  const indexOf = new Map();
  const owned = [];
  for (const group of groups.values()) {
    const shared = group.skeleton;
    owned.push(shared);
    const extra = new Set();
    for (const mesh of group.meshes) {
      indexOf.set(mesh, group.index);
      if (mesh.skeleton !== shared) {
        extra.add(mesh.skeleton);
      }
      const bindMatrix = mesh.bindMatrix.clone();
      const bindMode = mesh.bindMode;
      mesh.bind(shared, bindMatrix);
      mesh.bindMode = bindMode;
    }
    for (const skeleton of extra) {
      skeleton.dispose();
    }
  }
  return { indexOf, owned };
}

function mergeSkinnedMeshes(model, rootInverse, skeletonIndex, owner) {
  const meshes = [];
  model.traverse((node) => {
    if (node.isSkinnedMesh) {
      meshes.push(node);
    }
  });
  const metadata = new Map();
  const groups = new Map();
  for (const mesh of meshes) {
    if (!visibleInTree(mesh, model) || Array.isArray(mesh.material)) {
      continue;
    }
    if (!mesh.material || hasMorphTargets(mesh) || !mesh.geometry) {
      continue;
    }
    const relative = new THREE.Matrix4().multiplyMatrices(rootInverse, mesh.matrixWorld);
    const skeleton = skeletonIndex.get(mesh) ?? 0;
    const attributes = attributeKey(mesh.geometry);
    const transform = `${matrixKey(relative)}#${matrixKey(mesh.bindMatrix)}`;
    metadata.set(mesh, relative);
    const groupKey = `${skeleton}|${mesh.material.uuid}|${attributes}|${transform}`;
    let group = groups.get(groupKey);
    if (group === undefined) {
      group = { transform, meshes: [], first: mesh };
      groups.set(groupKey, group);
    }
    group.meshes.push(mesh);
  }
  for (const group of groups.values()) {
    if (group.meshes.length < 2) {
      continue;
    }
    const cacheKey = `${group.meshes.map((mesh) => mesh.geometry.uuid).join(",")}|${group.transform}`;
    let geometry = owner.entries.get(cacheKey);
    if (geometry === undefined) {
      const merged = mergeGeometries(
        group.meshes.map((mesh) => mesh.geometry),
        false,
      );
      if (merged === null) {
        continue;
      }
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      geometry = merged;
      owner.entries.set(cacheKey, geometry);
    }
    const first = group.first;
    const mergedMesh = new THREE.SkinnedMesh(geometry, first.material);
    mergedMesh.name = first.name;
    mergedMesh.castShadow = true;
    mergedMesh.receiveShadow = true;
    mergedMesh.frustumCulled = first.frustumCulled;
    mergedMesh.renderOrder = first.renderOrder;
    mergedMesh.matrixAutoUpdate = first.matrixAutoUpdate;
    metadata.get(first).decompose(
      mergedMesh.position,
      mergedMesh.quaternion,
      mergedMesh.scale,
    );
    mergedMesh.bind(first.skeleton, first.bindMatrix.clone());
    mergedMesh.bindMode = first.bindMode;
    for (const mesh of group.meshes) {
      mesh.removeFromParent();
    }
    model.add(mergedMesh);
  }
}

export function createFigure(source, ownSpec, ownLook, piece = null) {
  if (source === null || source === undefined) {
    return null;
  }
  const lookSpec = piece === null ? ownSpec : pieceSpec(ownSpec);
  const look = piece === null ? ownLook : pieceLook(ownLook);
  const model = clone(source);
  const sourceMaterials = collectMaterials(source, new Set());
  model.traverse((node) => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  applyLook(model, lookSpec, look);
  if (piece !== null) {
    collectMaterials(piece.scene, sourceMaterials);
    wearPiece(model, piece, { lookSpec, look }, cacheOwner(source).entries);
  }
  lightFigure(model);
  const ownedMaterials = new Set();
  model.traverse((node) => {
    if (!node.isMesh || !node.material) {
      return;
    }
    const list = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of list) {
      if (material && !sourceMaterials.has(material)) {
        ownedMaterials.add(material);
      }
    }
  });
  const resolved = resolveLook(lookSpec, look);
  const hidden = new Set([...resolved.hidden].map(stripDots));
  dropHidden(model, hidden);
  model.updateMatrixWorld(true);
  const rootInverse = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const skinnedMeshes = [];
  model.traverse((node) => {
    if (node.isSkinnedMesh) {
      skinnedMeshes.push(node);
    }
  });
  const { indexOf, owned: ownedSkeletons } = shareSkeletons(skinnedMeshes);
  mergeSkinnedMeshes(model, rootInverse, indexOf, cacheOwner(source));
  let disposed = false;
  return {
    model,
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      for (const material of ownedMaterials) {
        material.dispose?.();
      }
      for (const skeleton of ownedSkeletons) {
        skeleton.dispose?.();
      }
    },
  };
}
