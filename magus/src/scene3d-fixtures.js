import * as THREE from "three";

const PLATE_COLOR = 0x5b5f66;
const IRON_COLOR = 0x2f3236;
const WOOD_COLOR = 0x7a4a24;
const PARCHMENT_COLOR = 0xebd9b4;
const PARCHMENT_EDGE_COLOR = 0xd6bd8d;
const INK_COLOR = 0x4a3525;
const SEAL_COLOR = 0x9e1b24;
const FLAME_COLOR = 0xffb347;
const FLAME_EMISSIVE = 0xff7a1a;
const TORCH_LIGHT_COLOR = 0xff9a3c;
const TORCH_LIGHT_INTENSITY = 5;
const TORCH_LIGHT_DISTANCE = 6;
const LEVER_TILT = Math.PI / 5;
export const INTERACTABLE_RING_COLOR = 0x38b6ff;
export const INTERACTABLE_RING_ACCENT = 0x8be2ff;

function mesh(geometry, material, x, y, z) {
  const node = new THREE.Mesh(geometry, material);
  node.position.set(x, y, z);
  node.castShadow = true;
  node.receiveShadow = true;
  return node;
}

export function createLeverModel() {
  const plate = new THREE.MeshStandardMaterial({ color: PLATE_COLOR, roughness: 0.85 });
  const iron = new THREE.MeshStandardMaterial({ color: IRON_COLOR, roughness: 0.5, metalness: 0.6 });
  const wood = new THREE.MeshStandardMaterial({ color: WOOD_COLOR, roughness: 0.8 });
  const group = new THREE.Group();
  group.add(mesh(new THREE.BoxGeometry(0.7, 1, 0.12), plate, 0, 0, 0.06));
  const pivot = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.4, 12), iron, 0, 0, 0.2);
  pivot.rotation.x = Math.PI / 2;
  group.add(pivot);
  const arm = new THREE.Group();
  arm.position.set(0, 0, 0.32);
  arm.rotation.x = LEVER_TILT;
  arm.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.8, 8), iron, 0, 0.4, 0));
  arm.add(mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.26, 10), wood, 0, 0.82, 0));
  group.add(arm);
  return group;
}

export function createParchmentModel() {
  const sheet = new THREE.MeshStandardMaterial({ color: PARCHMENT_COLOR, roughness: 0.9 });
  const edge = new THREE.MeshStandardMaterial({ color: PARCHMENT_EDGE_COLOR, roughness: 0.92 });
  const ink = new THREE.MeshStandardMaterial({ color: INK_COLOR, roughness: 0.95 });
  const seal = new THREE.MeshStandardMaterial({ color: SEAL_COLOR, roughness: 0.45 });
  const group = new THREE.Group();
  group.rotation.y = 0.24;
  group.add(mesh(new THREE.BoxGeometry(0.56, 0.025, 0.72), sheet, 0, 0.015, 0));
  for (const z of [-0.35, 0.35]) {
    const roll = mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.58, 10), edge, 0, 0.036, z);
    roll.rotation.z = Math.PI / 2;
    group.add(roll);
  }
  for (const [z, width] of [
    [-0.2, 0.36],
    [-0.1, 0.4],
    [0, 0.32],
    [0.1, 0.26],
  ]) {
    group.add(mesh(new THREE.BoxGeometry(width, 0.008, 0.032), ink, -0.04, 0.03, z));
  }
  group.add(mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.024, 14), seal, 0.14, 0.035, 0.2));
  return group;
}

export function createFlame() {
  const material = new THREE.MeshStandardMaterial({
    color: FLAME_COLOR,
    emissive: FLAME_EMISSIVE,
    emissiveIntensity: 2.2,
    transparent: true,
    opacity: 0.9,
  });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 8), material);
  flame.castShadow = false;
  return flame;
}

export function createTorchLight() {
  const light = new THREE.PointLight(TORCH_LIGHT_COLOR, TORCH_LIGHT_INTENSITY, TORCH_LIGHT_DISTANCE, 2);
  light.castShadow = false;
  return light;
}

export function createInteractableRing() {
  const group = new THREE.Group();
  const materials = [];
  const geometries = [];
  const innerMaterial = new THREE.MeshBasicMaterial({
    color: INTERACTABLE_RING_COLOR,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const arcMaterial = new THREE.MeshBasicMaterial({
    color: INTERACTABLE_RING_ACCENT,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  materials.push(innerMaterial);
  materials.push(arcMaterial);
  const innerGeometry = new THREE.RingGeometry(0.30, 0.35, 32);
  geometries.push(innerGeometry);
  const inner = new THREE.Mesh(innerGeometry, innerMaterial);
  inner.rotation.x = -Math.PI / 2;
  inner.renderOrder = 3;
  inner.castShadow = false;
  inner.receiveShadow = false;
  group.add(inner);
  for (let i = 0; i < 4; i += 1) {
    const arcGeometry = new THREE.RingGeometry(0.40, 0.46, 12, 1, i * (Math.PI / 2), Math.PI / 3);
    geometries.push(arcGeometry);
    const arc = new THREE.Mesh(arcGeometry, arcMaterial);
    arc.rotation.x = -Math.PI / 2;
    arc.renderOrder = 3;
    arc.castShadow = false;
    arc.receiveShadow = false;
    group.add(arc);
  }
  return { group, materials, geometries };
}

export function animateInteractableRing(ring, now, phase = 0) {
  ring.group.rotation.y = (now * 0.0014 + phase) % (Math.PI * 2);
  const wave = 0.5 + 0.5 * Math.sin(now * 0.0045 + phase);
  ring.group.scale.setScalar(0.94 + 0.14 * wave);
  ring.materials[0].opacity = 0.55 + 0.35 * wave;
  ring.materials[1].opacity = 0.68 + 0.32 * wave;
}

export const TORCH_BASE_INTENSITY = TORCH_LIGHT_INTENSITY;
