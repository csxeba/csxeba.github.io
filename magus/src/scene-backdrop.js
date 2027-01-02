import * as THREE from "three";

export const FIELD_DEPTH = 5;
const FIELD_REACH = 26;
const RING_NEAR = 3;
const RING_FAR = 17;
const GROUND_COLOR = 0x2b2620;
const STONE_COLOR = 0x3d434b;
const TOWER_COLOR = 0x5b4430;
const TENT_COLOR = 0x7a6147;
const POLE_COLOR = 0x4a3220;
const SOLDIER_COLOR = 0x4b4a50;
const FLAME_COLOR = 0xffa040;
const TOWER_COUNT = 4;
const TENT_COUNT = 18;
const TORCH_COUNT = 28;
const SQUAD_COUNT = 10;
const SQUAD_ROWS = 4;
const SQUAD_FILES = 6;
const FLAME_LIGHT = 26;

function pseudo(index, salt) {
  const value = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function around(width, height, turn, distance) {
  const angle = turn * Math.PI * 2;
  const dx = Math.cos(angle);
  const dz = Math.sin(angle);
  const edge = Math.min(
    Math.abs(dx) < 1e-6 ? Infinity : width / 2 / Math.abs(dx),
    Math.abs(dz) < 1e-6 ? Infinity : height / 2 / Math.abs(dz),
  );
  const reach = edge + distance;
  return { x: width / 2 + dx * reach, z: height / 2 + dz * reach, yaw: Math.atan2(-dx, -dz) };
}

function spread(count, salt, near, far) {
  return Array.from({ length: count }, (_, index) => ({
    turn: (index + pseudo(index, salt) * 0.7) / count,
    distance: near + pseudo(index, salt + 1) * (far - near),
  }));
}

export function battlefieldLayout(width, height) {
  const place = (item) => around(width, height, item.turn, item.distance);
  const towers = spread(TOWER_COUNT, 1, RING_NEAR + 1, RING_NEAR + 3).map((item, index) => ({
    ...place(item),
    tall: 3 + pseudo(index, 3),
  }));
  const tents = spread(TENT_COUNT, 5, RING_NEAR + 9, RING_FAR).map((item, index) => ({
    ...place(item),
    tall: 1.1 + pseudo(index, 7) * 0.7,
  }));
  const torches = spread(TORCH_COUNT, 9, RING_NEAR, RING_FAR).map((item) => ({
    ...place(item),
    tall: 1.3,
  }));
  const squads = spread(SQUAD_COUNT, 13, RING_NEAR + 2, RING_NEAR + 5).map(place);
  return { towers, tents, torches, squads };
}

export function createBackdrop(threeScene, scene, width, height, { enabled = true } = {}) {
  if (scene?.backdrop !== "castle_battle") {
    return null;
  }
  const group = new THREE.Group();
  group.name = "castle-battle-backdrop";
  group.visible = enabled;
  group.position.y = -FIELD_DEPTH;
  const resources = [];
  const own = (resource) => {
    resources.push(resource);
    return resource;
  };
  const surface = (color) =>
    own(new THREE.MeshLambertMaterial({ color, flatShading: true }));
  const layout = battlefieldLayout(width, height);
  const dummy = new THREE.Object3D();

  function instanced(geometry, material, items, pose) {
    const mesh = own(new THREE.InstancedMesh(geometry, material, items.length));
    items.forEach((item, index) => {
      dummy.position.set(item.x, 0, item.z);
      dummy.rotation.set(0, item.yaw ?? 0, 0);
      dummy.scale.set(1, 1, 1);
      pose(dummy, item, index);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    return mesh;
  }

  const groundGeometry = own(new THREE.CircleGeometry(1, 48));
  groundGeometry.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeometry, surface(GROUND_COLOR));
  ground.position.set(width / 2, 0, height / 2);
  ground.scale.set(width / 2 + FIELD_REACH, 1, height / 2 + FIELD_REACH);
  const keepTall = FIELD_DEPTH - 0.45;
  const keepGeometry = own(new THREE.BoxGeometry(width - 0.1, keepTall, height - 0.1));
  const keep = new THREE.Mesh(keepGeometry, surface(STONE_COLOR));
  keep.position.set(width / 2, keepTall / 2, height / 2);

  const box = own(new THREE.BoxGeometry(1, 1, 1));
  const cone = own(new THREE.ConeGeometry(0.75, 1, 4));
  const pole = own(new THREE.CylinderGeometry(0.04, 0.06, 1, 5));
  const flame = own(new THREE.ConeGeometry(0.13, 0.42, 6));
  const body = own(new THREE.CylinderGeometry(0.1, 0.19, 0.72, 6));
  const wood = surface(TOWER_COLOR);
  const towers = instanced(box, wood, layout.towers, (target, item) => {
    target.position.y = item.tall / 2;
    target.scale.set(1.3, item.tall, 1.3);
  });
  const platforms = instanced(box, wood, layout.towers, (target, item) => {
    target.position.y = item.tall + 0.12;
    target.scale.set(1.7, 0.24, 1.7);
  });
  const tents = instanced(cone, surface(TENT_COLOR), layout.tents, (target, item) => {
    target.position.y = item.tall / 2;
    target.rotation.y += Math.PI / 4;
    target.scale.set(item.tall, item.tall, item.tall * 1.25);
  });
  const poles = instanced(pole, surface(POLE_COLOR), layout.torches, (target, item) => {
    target.position.y = item.tall / 2;
    target.scale.y = item.tall;
  });
  const flameMaterial = own(new THREE.MeshBasicMaterial({ color: FLAME_COLOR }));
  const flames = instanced(flame, flameMaterial, layout.torches, (target, item) => {
    target.position.y = item.tall + 0.18;
  });
  const soldierMaterial = surface(SOLDIER_COLOR);
  const members = Array.from({ length: SQUAD_ROWS * SQUAD_FILES }, (_, index) => ({
    x: ((index % SQUAD_FILES) - (SQUAD_FILES - 1) / 2) * 0.55 + (pseudo(index, 21) - 0.5) * 0.16,
    z: (Math.floor(index / SQUAD_FILES) - (SQUAD_ROWS - 1) / 2) * 0.6,
  }));
  const squads = layout.squads.map((item) => {
    const mesh = instanced(body, soldierMaterial, members, (target) => {
      target.position.y = 0.36;
    });
    mesh.position.set(item.x, 0, item.z);
    mesh.rotation.y = item.yaw;
    return mesh;
  });
  const lights = [0.12, 0.62].map((turn) => {
    const light = own(new THREE.PointLight(FLAME_COLOR, FLAME_LIGHT, 16, 1.4));
    const spot = around(width, height, turn, RING_NEAR + 3);
    light.position.set(spot.x, 2.4, spot.z);
    return light;
  });
  group.add(ground, keep, towers, platforms, tents, poles, flames, ...squads, ...lights);
  threeScene.add(group);

  function setEnabled(value) {
    group.visible = value !== false;
  }

  function update(now, reducedMotion = false) {
    if (!group.visible || reducedMotion) {
      return;
    }
    layout.torches.forEach((item, index) => {
      const flicker = 1 + Math.sin(now / 90 + index * 2.3) * 0.16;
      dummy.position.set(item.x, item.tall + 0.18, item.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, flicker, 1);
      dummy.updateMatrix();
      flames.setMatrixAt(index, dummy.matrix);
    });
    flames.instanceMatrix.needsUpdate = true;
    squads.forEach((mesh, index) => {
      const item = layout.squads[index];
      const advance = Math.sin(now / 5200 + index * 1.7) * 0.9;
      mesh.position.x = item.x + Math.sin(item.yaw) * advance;
      mesh.position.z = item.z + Math.cos(item.yaw) * advance;
    });
  }

  function dispose() {
    group.removeFromParent();
    for (const resource of resources) {
      resource.dispose();
    }
    group.clear();
  }

  return { group, setEnabled, update, dispose };
}
