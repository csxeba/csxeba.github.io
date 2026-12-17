import * as THREE from "three";

const PLATE_COLOR = 0x5b5f66;
const IRON_COLOR = 0x2f3236;
const WOOD_COLOR = 0x7a4a24;
const FLAME_COLOR = 0xffb347;
const FLAME_EMISSIVE = 0xff7a1a;
const TORCH_LIGHT_COLOR = 0xff9a3c;
const TORCH_LIGHT_INTENSITY = 5;
const TORCH_LIGHT_DISTANCE = 6;
const LEVER_TILT = Math.PI / 5;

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

export const TORCH_BASE_INTENSITY = TORCH_LIGHT_INTENSITY;
