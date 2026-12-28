import * as THREE from "three";
import { cloneModel } from "./scene3d-objects.js";
import { findAsset } from "./portrait-icons.js";
import { weaponIconRotation, weaponModel } from "./weapon-models.js";

const ICON_SIZE = 96;

function createRenderer() {
  try {
    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setSize(ICON_SIZE, ICON_SIZE, false);
    return renderer;
  } catch {
    return null;
  }
}

function buildWeaponScene(asset, modelName) {
  const model = cloneModel(asset);
  if (!model) {
    return null;
  }
  const scene = new THREE.Scene();
  const keyLight = new THREE.DirectionalLight(0xffe6c2, 2.2);
  keyLight.position.set(2, 4, 3);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0x7ea8d8, 0.9);
  rimLight.position.set(-2.5, 2.5, -2);
  scene.add(rimLight);
  const hemisphere = new THREE.HemisphereLight(0xfff0d8, 0x2a2018, 1.2);
  scene.add(hemisphere);
  const [rx, ry, rz] = weaponIconRotation(modelName);
  model.rotation.set(rx, ry, rz);
  scene.add(model);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  if (box.isEmpty()) {
    return null;
  }
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.05);
  const distance = (maxDim / 2 / Math.tan(THREE.MathUtils.degToRad(14))) * 1.25;
  return { scene, center, distance };
}

export function createWeaponIcons(assets, options = {}) {
  const sharedRenderer =
    options?.renderer !== null && typeof options?.renderer === "object"
      ? options.renderer
      : null;
  const rendererOwned = sharedRenderer === null;
  const cache = new Map();
  let renderer = sharedRenderer;
  let rendererReady = sharedRenderer !== null;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 1000);

  function capture(scene) {
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL("image/png");
  }

  function renderScene(scene) {
    if (rendererOwned) {
      return capture(scene);
    }
    const size = renderer.getSize(new THREE.Vector2());
    renderer.setSize(ICON_SIZE, ICON_SIZE, false);
    try {
      return capture(scene);
    } finally {
      renderer.setSize(size.x, size.y, false);
    }
  }

  function iconFor(weapon) {
    if (!weapon || weapon.unarmed === true) {
      return null;
    }
    const model = weaponModel(weapon.id).model;
    if (cache.has(model)) {
      return cache.get(model);
    }
    const asset = findAsset(assets, model);
    if (!asset) {
      return null;
    }
    if (!rendererReady) {
      rendererReady = true;
      renderer = createRenderer();
    }
    if (renderer === null) {
      return null;
    }
    let url = null;
    try {
      const built = buildWeaponScene(asset, model);
      if (built !== null) {
        camera.position.set(built.center.x, built.center.y, built.center.z + built.distance);
        camera.lookAt(built.center);
        url = renderScene(built.scene);
      }
    } catch {
      url = null;
    }
    cache.set(model, url);
    return url;
  }

  function dispose() {
    cache.clear();
    if (rendererOwned && renderer !== null) {
      renderer.dispose();
      renderer.forceContextLoss?.();
    }
    renderer = null;
    rendererReady = true;
  }

  return { iconFor, dispose };
}
