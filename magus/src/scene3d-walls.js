import * as THREE from "three";
import { occludingWallsAlong } from "./camera-model.js";
import {
  DOOR_FRAME_HEIGHT,
  DOOR_LEAF_HEIGHT,
  DOOR_LEAF_WIDTH,
  DOOR_POST_WIDTH,
} from "./scene3d-model.js";
import { GLOW_INTENSITY, addCloned } from "./scene3d-objects.js";

const WALL_FADE_OPACITY = 0.25;
const DOOR_LEAF_THICKNESS = 0.05;
const DOOR_FRAME_DEPTH = 0.16;
const STONE_COLOR = 0x8a8478;
const WOOD_COLOR = 0x8a4f22;
const WOOD_DARK = 0x5a3012;
const WOOD_LIGHT = 0xa8672e;
const IRON_COLOR = 0x24242a;
const BRASS_COLOR = 0x9c7a36;

function doorPart(group, width, height, depth, color, metalness, roughness, glow = 0) {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  const material = new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    emissive: color,
    emissiveIntensity: glow,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function rivet(group, x, y, z, radius, glow) {
  const geometry = new THREE.SphereGeometry(radius, 6, 6);
  const material = new THREE.MeshStandardMaterial({
    color: IRON_COLOR,
    metalness: 0.8,
    roughness: 0.3,
    emissive: IRON_COLOR,
    emissiveIntensity: glow,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function createDoorBody(width, height, thickness, glow) {
  const body = new THREE.Group();
  body.name = "door_leaf";
  const centerX = width / 2;
  const centerY = height / 2;
  const leaf = doorPart(body, width - 0.02, height, thickness, WOOD_COLOR, 0.02, 0.82, glow);
  leaf.position.set(centerX, centerY, 0);
  for (const x of [0.028, width - 0.028]) {
    const stile = doorPart(
      body,
      0.04,
      height - 0.02,
      thickness + 0.016,
      WOOD_DARK,
      0.02,
      0.76,
      glow,
    );
    stile.position.set(x, centerY, 0);
  }
  for (const y of [0.03, centerY, height - 0.03]) {
    const rail = doorPart(
      body,
      width - 0.02,
      y === centerY ? 0.028 : 0.04,
      thickness + 0.016,
      WOOD_DARK,
      0.02,
      0.76,
      glow,
    );
    rail.position.set(centerX, y, 0);
  }
  for (const y of [height * 0.28, height * 0.72]) {
    const panel = doorPart(
      body,
      width - 0.14,
      height * 0.2,
      thickness + 0.01,
      WOOD_LIGHT,
      0.02,
      0.88,
      glow,
    );
    panel.position.set(centerX, y, 0);
  }
  for (const y of [height * 0.16, centerY, height * 0.84]) {
    const band = doorPart(body, width - 0.02, 0.03, thickness + 0.03, IRON_COLOR, 0.78, 0.34, glow);
    band.position.set(centerX, y, 0);
    for (const x of [0.075, width - 0.075]) {
      rivet(body, x, y, thickness / 2 + 0.018, 0.012, glow);
    }
  }
  for (const y of [height * 0.24, height * 0.72]) {
    const strap = doorPart(body, 0.13, 0.034, thickness + 0.024, IRON_COLOR, 0.78, 0.34, glow);
    strap.position.set(0.065, y, 0);
    const geometry = new THREE.CylinderGeometry(0.019, 0.019, 0.12, 8);
    const material = new THREE.MeshStandardMaterial({
      color: IRON_COLOR,
      metalness: 0.82,
      roughness: 0.28,
      emissive: IRON_COLOR,
      emissiveIntensity: glow,
    });
    const hinge = new THREE.Mesh(geometry, material);
    hinge.position.set(0.008, y, 0);
    hinge.castShadow = true;
    hinge.receiveShadow = true;
    body.add(hinge);
  }
  const plateGeometry = new THREE.CylinderGeometry(0.027, 0.027, 0.018, 12);
  const plateMaterial = new THREE.MeshStandardMaterial({
    color: BRASS_COLOR,
    metalness: 0.85,
    roughness: 0.3,
    emissive: BRASS_COLOR,
    emissiveIntensity: glow,
  });
  const plate = new THREE.Mesh(plateGeometry, plateMaterial);
  plate.rotation.x = Math.PI / 2;
  plate.position.set(width - 0.09, centerY, thickness / 2 + 0.011);
  plate.castShadow = true;
  plate.receiveShadow = true;
  body.add(plate);
  const ringGeometry = new THREE.TorusGeometry(0.045, 0.011, 8, 20);
  const ringMaterial = new THREE.MeshStandardMaterial({
    color: BRASS_COLOR,
    metalness: 0.9,
    roughness: 0.24,
    emissive: BRASS_COLOR,
    emissiveIntensity: glow,
  });
  const ring = new THREE.Mesh(ringGeometry, ringMaterial);
  ring.position.set(width - 0.09, centerY, thickness / 2 + 0.04);
  ring.castShadow = true;
  ring.receiveShadow = true;
  body.add(ring);
  const keyhole = doorPart(body, 0.018, 0.045, 0.012, IRON_COLOR, 0.7, 0.35, glow);
  keyhole.position.set(width - 0.18, centerY, thickness / 2 + 0.004);
  return body;
}

export function doorFrameBody() {
  const glow = GLOW_INTENSITY;
  const frame = new THREE.Group();
  frame.name = "door_frame";
  const postHeight = DOOR_FRAME_HEIGHT;
  for (const side of [-1, 1]) {
    const post = doorPart(
      frame,
      DOOR_POST_WIDTH,
      postHeight,
      DOOR_FRAME_DEPTH,
      STONE_COLOR,
      0.05,
      0.9,
      glow,
    );
    post.position.set(side * (0.5 - DOOR_POST_WIDTH / 2), postHeight / 2, 0);
  }
  const lintel = doorPart(
    frame,
    1 + 0.04,
    DOOR_POST_WIDTH * 1.4,
    DOOR_FRAME_DEPTH + 0.03,
    STONE_COLOR,
    0.05,
    0.9,
    glow,
  );
  lintel.position.set(0, postHeight + DOOR_POST_WIDTH * 0.5, 0);
  return frame;
}

export function doorLeafBody() {
  return createDoorBody(DOOR_LEAF_WIDTH, DOOR_LEAF_HEIGHT, DOOR_LEAF_THICKNESS, GLOW_INTENSITY);
}

export function createWallLayer(board, disposables) {
  const views = [];
  const cells = [];
  const occluders = new Set();

  function add(source, position, cell, yaw, scale) {
    if (source === undefined) {
      return null;
    }
    const materials = [];
    const meshes = [];
    const object = addCloned(board, source, position, scale, (node) => {
      node.receiveShadow = true;
      node.castShadow = true;
      const cloned = Array.isArray(node.material)
        ? node.material.map((material) => material.clone())
        : node.material.clone();
      node.material = cloned;
      const list = Array.isArray(cloned) ? cloned : [cloned];
      for (const material of list) {
        material.transparent = true;
        materials.push(material);
        disposables.push(material);
      }
      meshes.push(node);
    });
    if (object === null) {
      return null;
    }
    object.rotation.y = yaw;
    views.push({ key: `${cell[0]},${cell[1]}`, materials, meshes });
    cells.push([cell[0], cell[1]]);
    return object;
  }

  function update(targets, directionX, directionZ) {
    occludingWallsAlong(cells, targets, directionX, directionZ, occluders);
    for (const view of views) {
      const faded = occluders.has(view.key);
      const opacity = faded ? WALL_FADE_OPACITY : 1;
      for (const material of view.materials) {
        material.opacity = opacity;
      }
      for (const mesh of view.meshes) {
        mesh.castShadow = !faded;
      }
    }
  }

  return { add, update };
}
