import * as THREE from "three";
import { cloneModel } from "./scene3d-objects.js";
import { characterKey, FIGURE_SCALE } from "./scene3d-model.js";
import { weaponAttachRotation, weaponModel } from "./weapon-models.js";
import { primaryWeaponOf } from "./hero-preview-model.js";

const ICON_SIZE = 96;

export function findAsset(assets, name) {
  if (!assets || name === null || name === undefined) {
    return undefined;
  }
  const groups = [assets.characters, assets.models, assets.weapons];
  for (const group of groups) {
    if (!group) {
      continue;
    }
    if (typeof group.get === "function") {
      if (group.has(name)) {
        return group.get(name);
      }
      continue;
    }
    if (Object.hasOwn(group, name)) {
      return group[name];
    }
  }
  return undefined;
}

export function buildClipMap(clips) {
  const map = new Map();
  function add(name, clip) {
    if (!clip) {
      return;
    }
    if (Array.isArray(clip)) {
      for (const item of clip) {
        add(item?.name, item);
      }
      return;
    }
    if (clip.name) {
      map.set(clip.name, clip);
    }
    if (name) {
      map.set(name, clip);
    }
  }
  if (!clips) {
    return map;
  }
  if (Array.isArray(clips)) {
    for (const clip of clips) {
      add(clip?.name, clip);
    }
    return map;
  }
  if (typeof clips.get === "function") {
    for (const [name, clip] of clips) {
      add(name, clip);
    }
    return map;
  }
  if (typeof clips === "object") {
    for (const [name, clip] of Object.entries(clips)) {
      add(name, clip);
    }
  }
  return map;
}

export function handSlots(model) {
  if (!model) {
    return { l: null, r: null };
  }
  return {
    l: model.getObjectByName("handslot.l") ?? model.getObjectByName("handslotl") ?? null,
    r: model.getObjectByName("handslot.r") ?? model.getObjectByName("handslotr") ?? null,
  };
}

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

function weaponChoice(fighter) {
  const primaryWeapon = primaryWeaponOf(fighter);
  const weaponInfo = primaryWeapon
    ? weaponModel(primaryWeapon.id)
    : { model: null, grip: "1h", known: false };
  return { primaryWeapon, weaponInfo };
}

function buildScene(assets, clipMap, fighter, modelKey, weapon) {
  const scene = new THREE.Scene();
  const keyLight = new THREE.DirectionalLight(0xffe6c2, 2.2);
  keyLight.position.set(2, 4, 3);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0x7ea8d8, 0.9);
  rimLight.position.set(-2.5, 2.5, -2);
  scene.add(rimLight);
  const hemisphere = new THREE.HemisphereLight(0xfff0d8, 0x2a2018, 1.2);
  scene.add(hemisphere);

  const { primaryWeapon, weaponInfo } = weapon;
  const model = cloneModel(findAsset(assets, modelKey));
  if (!model) {
    return null;
  }
  model.scale.setScalar(FIGURE_SCALE);
  model.rotation.y = 0.25;
  scene.add(model);
  if (primaryWeapon && weaponInfo.model) {
    const weaponSource = findAsset(assets, weaponInfo.model) ?? findAsset(assets, primaryWeapon.id);
    const weaponObject = cloneModel(weaponSource);
    if (weaponObject) {
      const [rx, ry, rz] = weaponAttachRotation(weaponInfo.model);
      weaponObject.rotation.set(rx, ry, rz);
      const slots = handSlots(model);
      const hand = weaponInfo.grip === "bow" ? slots.l : slots.r;
      if (hand) {
        hand.add(weaponObject);
      } else {
        model.add(weaponObject);
      }
      weaponObject.visible = true;
    }
  }

  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const height = Math.max(0.4, box.max.y - box.min.y);
  const baseY = Number.isFinite(box.min.y) ? box.min.y : 0;
  const mixer = new THREE.AnimationMixer(model);
  const clip = clipMap.get("Idle_A");
  if (clip) {
    const action = mixer.clipAction(clip);
    action.reset();
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = false;
    action.play();
    mixer.setTime(0.2);
  }
  return { scene, model, mixer, height, baseY };
}

export function createPortraitIcons(assets, options = {}) {
  const sharedRenderer =
    options?.renderer !== null && typeof options?.renderer === "object"
      ? options.renderer
      : null;
  const rendererOwned = sharedRenderer === null;
  const cache = new Map();
  let renderer = sharedRenderer;
  let rendererReady = sharedRenderer !== null;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
  const clipMap = buildClipMap(assets?.clips);

  function capture(scene) {
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL("image/png");
  }

  function renderIcon(scene) {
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

  function iconFor(fighter) {
    if (!assets || !assets.manifest?.characters || fighter === undefined || fighter === null) {
      return null;
    }
    const modelKey = characterKey(fighter.appearance, assets.manifest);
    const weapon = weaponChoice(fighter);
    const cacheKey = `${modelKey}|${weapon.weaponInfo.model ?? ""}`;
    if (cache.has(cacheKey)) {
      return cache.get(cacheKey);
    }
    if (!rendererReady) {
      rendererReady = true;
      renderer = createRenderer();
    }
    if (renderer === null) {
      return null;
    }
    const built = buildScene(assets, clipMap, fighter, modelKey, weapon);
    if (built === null) {
      cache.set(cacheKey, null);
      return null;
    }
    const headY = built.baseY + built.height * 0.72;
    const dist = built.height * 1.05;
    camera.position.set(dist * 0.14, headY + built.height * 0.04, dist);
    camera.lookAt(0, headY, 0);
    let url = null;
    try {
      url = renderIcon(built.scene);
    } catch {
      url = null;
    }
    built.mixer.stopAllAction();
    built.mixer.uncacheRoot(built.model);
    cache.set(cacheKey, url);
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
