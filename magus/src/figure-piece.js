import * as THREE from "three";

const WORN = "worn";
const CLOAK_AXIS = 0.05;
const SHOULDER_HEIGHT = 1.35;

export function pieceSpec(lookSpec) {
  const armor = lookSpec?.parts?.armor;
  if (armor === undefined) {
    return lookSpec;
  }
  return {
    ...lookSpec,
    parts: { ...lookSpec.parts, armor: { default: WORN, options: { ...armor.options, [WORN]: [] } } },
  };
}

export function pieceLook(look) {
  return { ...(look ?? {}), parts: { ...(look?.parts ?? {}), armor: WORN } };
}

function strippedIndex(geometry, bones, prefixes) {
  const { skinIndex, skinWeight } = geometry.attributes;
  const covered = Array.from({ length: skinIndex.count }, (_, vertex) => {
    let share = 0;
    for (let slot = 0; slot < 4; slot += 1) {
      const name = bones[skinIndex.getComponent(vertex, slot)]?.name ?? "";
      if (prefixes.some((prefix) => name.startsWith(prefix))) {
        share += skinWeight.getComponent(vertex, slot);
      }
    }
    return share > 0.5;
  });
  const kept = [];
  const { index } = geometry;
  for (let corner = 0; corner < index.count; corner += 3) {
    const face = [index.getX(corner), index.getX(corner + 1), index.getX(corner + 2)];
    if (!face.every((vertex) => covered[vertex])) {
      kept.push(...face);
    }
  }
  return kept;
}

function stripBody(model, strip, cache) {
  const emptied = [];
  model.traverse((node) => {
    if (!node.isSkinnedMesh || node.geometry.index === null) {
      return;
    }
    const prefixes = strip.filter(({ materials }) => materials.includes(node.material?.name)).flatMap(({ bones }) => bones);
    if (prefixes.length === 0) {
      return;
    }
    const key = `strip|${prefixes.join(",")}|${node.geometry.uuid}`;
    let geometry = cache.get(key);
    if (geometry === undefined) {
      geometry = node.geometry.clone();
      geometry.setIndex(strippedIndex(geometry, node.skeleton.bones, prefixes));
      cache.set(key, geometry);
    }
    node.geometry = geometry;
    if (geometry.index.count === 0) {
      emptied.push(node);
    }
  });
  for (const node of emptied) {
    node.removeFromParent();
  }
}

function loosened(geometry, room) {
  const { position } = geometry.attributes;
  const loose = geometry.clone();
  const moved = new Float32Array(position.count * 3);
  const point = new THREE.Vector3();
  const away = new THREE.Vector3();
  for (let vertex = 0; vertex < position.count; vertex += 1) {
    point.fromBufferAttribute(position, vertex);
    away.set(point.x, Math.max(0, point.y - SHOULDER_HEIGHT), point.z - CLOAK_AXIS).normalize();
    point.addScaledVector(away, room).toArray(moved, vertex * 3);
  }
  loose.setAttribute("position", new THREE.BufferAttribute(moved, 3));
  return loose;
}

function loosenCloak(model, lookSpec, room, cache) {
  const names = new Set(Object.values(lookSpec?.parts?.cloak?.options ?? {}).flat());
  model.traverse((node) => {
    if (!node.isSkinnedMesh || !(names.has(node.name) || names.has(node.parent?.name))) {
      return;
    }
    const key = `loose|${node.geometry.uuid}`;
    let geometry = cache.get(key);
    if (geometry === undefined) {
      geometry = loosened(node.geometry, room);
      cache.set(key, geometry);
    }
    node.geometry = geometry;
  });
}

function namedMaterials(model) {
  const materials = new Map();
  model.traverse((node) => {
    if (node.isMesh && node.material?.name && !materials.has(node.material.name)) {
      materials.set(node.material.name, node.material);
    }
  });
  return materials;
}

export function wearPiece(model, piece, { lookSpec, look }, cache) {
  const materials = namedMaterials(model);
  stripBody(model, piece.strip, cache);
  loosenCloak(model, lookSpec, piece.cloakRoom, cache);
  const bones = new Map();
  let parent = model;
  model.traverse((node) => {
    if (!node.isBone) {
      return;
    }
    bones.set(node.name, node);
    if (!node.parent.isBone) {
      parent = node.parent;
    }
  });
  const metal = look?.colors?.metal;
  const tinted = new Map();
  const materialFor = (own) => {
    if (materials.has(own.name)) {
      return materials.get(own.name);
    }
    if (typeof metal !== "string") {
      return own;
    }
    if (!tinted.has(own)) {
      const copy = own.clone();
      copy.color.set(metal);
      tinted.set(own, copy);
    }
    return tinted.get(own);
  };
  piece.scene.updateMatrixWorld(true);
  piece.scene.traverse((node) => {
    if (!node.isSkinnedMesh) {
      return;
    }
    const mesh = new THREE.SkinnedMesh(node.geometry, materialFor(node.material));
    mesh.name = node.name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    parent.add(mesh);
    mesh.bind(
      new THREE.Skeleton(
        node.skeleton.bones.map((bone) => bones.get(bone.name)),
        node.skeleton.boneInverses,
      ),
      new THREE.Matrix4(),
    );
  });
}
