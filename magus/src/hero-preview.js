import * as THREE from "three";
import { cloneModel } from "./scene3d-objects.js";
import { characterKey, FIGURE_SCALE } from "./scene3d-model.js";
import { weaponAttachRotation, weaponModel } from "./weapon-models.js";
import { previewPhaseAt, primaryWeaponOf } from "./hero-preview-model.js";

const PREVIEW_WIDTH = 136;
const PREVIEW_HEIGHT = 160;
const ICON_SIZE = 96;
const FRAME_INTERVAL_MS = 33;
const CROSSFADE_SECONDS = 0.12;
const STATIC_ELAPSED_SEC = 0.3;

function findAsset(assets, name) {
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

function buildClipMap(clips) {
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

function handSlots(model) {
  if (!model) {
    return { l: null, r: null };
  }
  return {
    l: model.getObjectByName("handslot.l") ?? model.getObjectByName("handslotl") ?? null,
    r: model.getObjectByName("handslot.r") ?? model.getObjectByName("handslotr") ?? null,
  };
}

function disposeScene(scene) {
  const geometries = new Set();
  const materials = new Set();
  const skeletons = new Set();
  scene.traverse((node) => {
    if (!node.isMesh) {
      return;
    }
    if (node.geometry) {
      geometries.add(node.geometry);
    }
    if (node.isSkinnedMesh && node.skeleton) {
      skeletons.add(node.skeleton);
    }
    const list = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of list) {
      if (material) {
        materials.add(material);
      }
    }
  });
  for (const skeleton of skeletons) {
    skeleton.dispose?.();
  }
  for (const geometry of geometries) {
    geometry.dispose();
  }
  for (const material of materials) {
    material.dispose();
  }
}

export function createHeroPreviewStage(assets, roster, options = {}) {
  const reducedMotion = Boolean(
    options.reducedMotion ??
      globalThis.window?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ??
      false,
  );
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setSize(PREVIEW_WIDTH, PREVIEW_HEIGHT, false);

  const previewCamera = new THREE.PerspectiveCamera(
    32,
    PREVIEW_WIDTH / PREVIEW_HEIGHT,
    0.1,
    30,
  );
  previewCamera.position.set(0.45, 1.35, 3.65);
  previewCamera.lookAt(0, 0.82, 0);

  const portraitCamera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
  portraitCamera.position.set(0.18, 1.48, 1.65);
  portraitCamera.lookAt(0, 1.32, 0);

  const clipMap = buildClipMap(assets?.clips);
  const icons = new Map();
  const canvases = new Map();
  const entries = [];

  function buildEntry(hero, index) {
    const scene = new THREE.Scene();
    const keyLight = new THREE.DirectionalLight(0xffe6c2, 2.2);
    keyLight.position.set(2, 4, 3);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x7ea8d8, 0.9);
    rimLight.position.set(-2.5, 2.5, -2);
    scene.add(rimLight);
    const hemisphere = new THREE.HemisphereLight(0xfff0d8, 0x2a2018, 1.2);
    scene.add(hemisphere);

    const primaryWeapon = primaryWeaponOf(hero);
    const weaponInfo = primaryWeapon
      ? weaponModel(primaryWeapon.id)
      : { model: null, grip: "1h", known: false };
    const grip = weaponInfo.grip;

    const characterKeyName = characterKey(hero.appearance, assets.manifest);
    const model = cloneModel(findAsset(assets, characterKeyName));
    let weaponObject = null;
    if (model) {
      model.scale.setScalar(FIGURE_SCALE);
      model.rotation.y = 0.25;
      scene.add(model);
      if (primaryWeapon && weaponInfo.model) {
        const weaponSource =
          findAsset(assets, weaponInfo.model) ?? findAsset(assets, primaryWeapon.id);
        weaponObject = cloneModel(weaponSource);
        if (weaponObject) {
          const [rx, ry, rz] = weaponAttachRotation(weaponInfo.model);
          weaponObject.rotation.set(rx, ry, rz);
          const slots = handSlots(model);
          const hand = grip === "bow" ? slots.l : slots.r;
          if (hand) {
            hand.add(weaponObject);
          } else {
            model.add(weaponObject);
          }
          weaponObject.visible = true;
        }
      }
    }

    let baseY = 0;
    let height = 1;
    if (model) {
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      height = Math.max(0.4, box.max.y - box.min.y);
      baseY = Number.isFinite(box.min.y) ? box.min.y : 0;
    }

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 0.04, 28),
      new THREE.MeshStandardMaterial({ color: 0x3b3127, roughness: 0.9 }),
    );
    pedestal.position.y = baseY - 0.02;
    scene.add(pedestal);

    const mixer = model ? new THREE.AnimationMixer(model) : null;
    const actions = new Map();

    function actionFor(clipName) {
      if (actions.has(clipName)) {
        return actions.get(clipName);
      }
      const clip = clipMap.get(clipName);
      const action = mixer && clip ? mixer.clipAction(clip) : null;
      actions.set(clipName, action);
      return action;
    }

    return {
      hero,
      grip,
      scene,
      pedestal,
      baseY,
      height,
      offset: index * 1.45,
      model,
      weaponObject,
      mixer,
      actionFor,
      currentClip: null,
      currentAction: null,
      lastElapsed: null,
    };
  }

  for (const [index, hero] of (roster ?? []).entries()) {
    entries.push(buildEntry(hero, index));
  }

  renderer.setSize(ICON_SIZE, ICON_SIZE, false);
  for (const entry of entries) {
    entry.pedestal.visible = false;
    if (entry.weaponObject) {
      entry.weaponObject.visible = true;
    }
    const action = entry.actionFor("Idle_A");
    if (entry.mixer) {
      entry.mixer.stopAllAction();
      if (action) {
        action.reset();
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.clampWhenFinished = false;
        action.play();
        entry.mixer.setTime(0.2);
      }
    }
    const headY = entry.baseY + entry.height * 0.72;
    const dist = entry.height * 1.05;
    portraitCamera.position.set(dist * 0.14, headY + entry.height * 0.04, dist);
    portraitCamera.lookAt(0, headY, 0);
    renderer.render(entry.scene, portraitCamera);
    icons.set(entry.hero.id, renderer.domElement.toDataURL("image/png"));
    entry.pedestal.visible = true;
    if (entry.mixer) {
      entry.mixer.stopAllAction();
    }
    entry.currentClip = null;
    entry.currentAction = null;
    entry.lastElapsed = null;
  }
  renderer.setSize(PREVIEW_WIDTH, PREVIEW_HEIGHT, false);

  let rafId = null;
  let disposed = false;
  let paused = false;
  let elapsedSeconds = 0;
  let lastRenderTime = 0;

  function entryFor(heroId) {
    return entries.find((entry) => entry.hero.id === heroId) ?? null;
  }

  function blit(entry) {
    const canvas = canvases.get(entry.hero.id);
    if (!canvas) {
      return;
    }
    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(renderer.domElement, 0, 0, canvas.width, canvas.height);
  }

  function stepHero(entry, elapsedSec, staticFrame = false) {
    const state = previewPhaseAt(elapsedSec, entry.grip);
    if (entry.currentClip !== state.clip) {
      const previous = entry.currentAction;
      const next = entry.actionFor(state.clip);
      if (next) {
        next.reset();
        next.setLoop(state.loop ? THREE.LoopRepeat : THREE.LoopOnce, state.loop ? Infinity : 1);
        next.clampWhenFinished = !state.loop;
        next.enabled = true;
        next.play();
        if (previous && previous !== next && !staticFrame) {
          next.crossFadeFrom(previous, CROSSFADE_SECONDS, false);
        } else {
          next.setEffectiveWeight(1);
        }
      }
      entry.currentClip = state.clip;
      entry.currentAction = next;
    }
    const initial = entry.lastElapsed === null;
    const delta = initial ? 0 : Math.min(Math.max(elapsedSec - entry.lastElapsed, 0), 0.25);
    entry.lastElapsed = elapsedSec;
    const action = entry.currentAction;
    if (entry.mixer) {
      if (!action) {
        entry.mixer.update(0);
      } else if (initial || staticFrame) {
        action.time = state.phaseTime;
        entry.mixer.update(0);
      } else {
        entry.mixer.update(delta);
      }
    }
    if (entry.weaponObject) {
      entry.weaponObject.visible = staticFrame ? true : state.weaponVisible;
    }
    const centerY = entry.baseY + entry.height * 0.48;
    const dist = entry.height * 2.15;
    previewCamera.position.set(dist * 0.18, centerY + entry.height * 0.12, dist);
    previewCamera.lookAt(0, centerY, 0);
    renderer.render(entry.scene, previewCamera);
    blit(entry);
  }

  function renderAttached() {
    for (const entry of entries) {
      if (!canvases.has(entry.hero.id)) {
        continue;
      }
      stepHero(entry, elapsedSeconds + entry.offset);
    }
  }

  function frame(timestamp) {
    rafId = null;
    if (disposed || paused || reducedMotion) {
      return;
    }
    const now = typeof timestamp === "number" ? timestamp : 0;
    if (lastRenderTime === 0) {
      lastRenderTime = now;
      renderAttached();
    } else {
      const elapsedMs = now - lastRenderTime;
      if (elapsedMs >= FRAME_INTERVAL_MS) {
        lastRenderTime = now;
        elapsedSeconds += Math.min(elapsedMs / 1000, 0.25);
        renderAttached();
      }
    }
    if (!disposed && !paused) {
      rafId = globalThis.requestAnimationFrame(frame);
    }
  }

  function startLoop() {
    if (disposed || paused || reducedMotion || rafId !== null) {
      return;
    }
    if (typeof globalThis.requestAnimationFrame !== "function") {
      return;
    }
    lastRenderTime = 0;
    rafId = globalThis.requestAnimationFrame(frame);
  }

  function attachCanvas(heroId, canvas) {
    const entry = entryFor(heroId);
    if (!entry) {
      return;
    }
    canvases.set(heroId, canvas);
    if (reducedMotion) {
      stepHero(entry, STATIC_ELAPSED_SEC, true);
      return;
    }
    stepHero(entry, elapsedSeconds + entry.offset);
    startLoop();
  }

  function iconFor(heroId) {
    return icons.get(heroId) ?? null;
  }

  function pause() {
    paused = true;
    if (rafId !== null) {
      globalThis.cancelAnimationFrame?.(rafId);
      rafId = null;
    }
  }

  function resume() {
    if (disposed) {
      return;
    }
    paused = false;
    startLoop();
  }

  function dispose() {
    if (disposed) {
      return;
    }
    disposed = true;
    if (rafId !== null) {
      globalThis.cancelAnimationFrame?.(rafId);
      rafId = null;
    }
    canvases.clear();
    icons.clear();
    for (const entry of entries) {
      if (entry.mixer) {
        entry.mixer.stopAllAction();
        if (entry.model) {
          entry.mixer.uncacheRoot(entry.model);
        }
      }
      disposeScene(entry.scene);
    }
    renderer.dispose();
  }

  return { attachCanvas, iconFor, pause, resume, dispose };
}
