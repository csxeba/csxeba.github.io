import * as THREE from "three";
import { cloneModel } from "./scene3d-objects.js";
import { characterKey } from "./scene3d-model.js";
import { figureSlots } from "./figure-look.js";
import { createDressedFigure } from "./figure-armor.js";
import { createShield, shieldUsable } from "./fighter-shield.js";
import { applyBowDraw } from "./figure-animator.js";
import { bodyFrame, measureFigure } from "./figure-frame.js";
import { weaponAttachRotation, weaponModel } from "./weapon-models.js";
import { offWeaponOf, previewPhaseAt, primaryWeaponOf } from "./hero-preview-model.js";
import { buildClipMap, createPortraitIcons, findAsset } from "./portrait-icons.js";

const PREVIEW_FOV = 32;
const FRAME_INTERVAL_MS = 33;
const CROSSFADE_SECONDS = 0.12;
const STATIC_ELAPSED_SEC = 0.3;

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

  const previewCamera = new THREE.PerspectiveCamera(PREVIEW_FOV, 1, 0.1, 30);
  const renderSize = new THREE.Vector2();

  const portraitIcons = createPortraitIcons(assets, { renderer });
  const canvases = new Map();
  const entries = [];
  let disposed = false;
  const clipMap = buildClipMap(assets.rig.clips);

  function disposeFigure(entry) {
    if (entry.mixer) {
      entry.mixer.stopAllAction();
      if (entry.model) {
        entry.mixer.uncacheRoot(entry.model);
      }
      entry.mixer = null;
    }
    entry.actions = new Map();
    if (entry.weaponObject) {
      entry.weaponObject.removeFromParent();
      entry.weaponObject = null;
    }
    if (entry.offWeaponObject) {
      entry.offWeaponObject.removeFromParent();
      entry.offWeaponObject = null;
    }
    if (entry.figure) {
      entry.figure.model?.removeFromParent();
      entry.figure.dispose();
      entry.figure = null;
    }
    entry.model = null;
    entry.currentClip = null;
    entry.currentAction = null;
    entry.lastElapsed = null;
  }

  function attachShield(entry, inHand, offHand) {
    const shield = entry.hero.shield?.id ?? null;
    if (!shieldUsable({ inHand, offHand, shield })) {
      return;
    }
    const object = createShield(assets.rig.models, shield);
    const hand = figureSlots(entry.model).l;
    if (object !== null && hand) {
      hand.add(object);
    }
  }

  function attachFigure(entry) {
    disposeFigure(entry);
    const hero = entry.hero;
    const primaryWeapon = primaryWeaponOf(hero);
    const weaponInfo = primaryWeapon
      ? weaponModel(primaryWeapon.id)
      : { model: null, grip: "1h", known: false };
    const grip = weaponInfo.grip;
    const offWeapon = offWeaponOf(hero);
    entry.grip = grip;
    entry.offWeapon = offWeapon;

    const characterKeyName = characterKey(hero.appearance, assets.figures);
    const rig = assets.rig;
    const source = findAsset(assets, characterKeyName);
    const figure = createDressedFigure(assets, characterKeyName, source, hero, () => {
      if (!disposed && entry.figure === figure) {
        updateHero(entry.hero);
      }
    });
    entry.figure = figure;
    const model = figure?.model ?? null;
    entry.model = model;
    let measured = { baseY: 0, height: 1, headY: 0.86 };
    if (model) {
      model.scale.setScalar(rig.scale);
      model.rotation.y = 0.25;
      entry.scene.add(model);
      const slots = figureSlots(model);
      measured = measureFigure(model);
      if (primaryWeapon && weaponInfo.model) {
        const weaponSource = rig.models.get(weaponInfo.model);
        const weaponObject = cloneModel(weaponSource);
        if (weaponObject) {
          weaponObject.scale.setScalar(weaponInfo.scale);
          const [rx, ry, rz] = weaponAttachRotation(weaponInfo.model);
          weaponObject.rotation.set(rx, ry, rz);
          const hand = grip === "bow" ? slots.l : slots.r;
          if (hand) {
            hand.add(weaponObject);
          } else {
            model.add(weaponObject);
          }
          weaponObject.visible = true;
          applyBowDraw(weaponObject, null, null);
          entry.weaponObject = weaponObject;
        }
      }
      if (offWeapon && grip !== "bow") {
        const offInfo = weaponModel(offWeapon);
        const offSource = rig.models.get(offInfo.model);
        const offWeaponObject = cloneModel(offSource);
        if (offWeaponObject) {
          offWeaponObject.scale.setScalar(offInfo.scale);
          const [rx, ry, rz] = weaponAttachRotation(offInfo.model);
          offWeaponObject.rotation.set(rx, ry, rz);
          if (slots.l) {
            slots.l.add(offWeaponObject);
          } else {
            model.add(offWeaponObject);
          }
          offWeaponObject.visible = true;
          applyBowDraw(offWeaponObject, null, null);
          entry.offWeaponObject = offWeaponObject;
        }
      }
    }
    if (model) {
      attachShield(entry, primaryWeapon?.id ?? null, offWeapon ?? null);
    }
    entry.measured = measured;
    entry.pedestal.position.y = measured.baseY - 0.02;
    entry.mixer = model ? new THREE.AnimationMixer(model) : null;
  }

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
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 0.04, 28),
      new THREE.MeshStandardMaterial({ color: 0x3b3127, roughness: 0.9 }),
    );
    scene.add(pedestal);
    const entry = {
      hero,
      grip: "1h",
      scene,
      pedestal,
      measured: { baseY: 0, height: 1, headY: 0.86 },
      offset: index * 1.45,
      model: null,
      figure: null,
      weaponObject: null,
      offWeapon: null,
      offWeaponObject: null,
      mixer: null,
      actions: new Map(),
      currentClip: null,
      currentAction: null,
      lastElapsed: null,
    };
    attachFigure(entry);
    return entry;
  }

  for (const [index, hero] of (roster ?? []).entries()) {
    entries.push(buildEntry(hero, index));
  }

  let rafId = null;
  let paused = false;
  let elapsedSeconds = 0;
  let lastRenderTime = 0;

  function entryFor(heroId) {
    return entries.find((entry) => entry.hero.id === heroId) ?? null;
  }

  function actionFor(entry, clipName) {
    if (entry.actions.has(clipName)) {
      return entry.actions.get(clipName);
    }
    const clip = clipMap.get(clipName);
    const action = entry.mixer && clip ? entry.mixer.clipAction(clip) : null;
    entry.actions.set(clipName, action);
    return action;
  }

  function draw(entry) {
    const canvas = canvases.get(entry.hero.id);
    const context = canvas?.getContext("2d");
    if (!context) {
      return;
    }
    const { width, height } = canvas;
    renderer.getSize(renderSize);
    if (renderSize.x !== width || renderSize.y !== height) {
      renderer.setSize(width, height, false);
    }
    previewCamera.aspect = width / height;
    previewCamera.updateProjectionMatrix();
    const { position, target } = bodyFrame(entry.measured, {
      fov: PREVIEW_FOV,
      aspect: previewCamera.aspect,
    });
    previewCamera.position.set(...position);
    previewCamera.lookAt(...target);
    renderer.render(entry.scene, previewCamera);
    context.clearRect(0, 0, width, height);
    context.drawImage(renderer.domElement, 0, 0, width, height);
  }

  function stepHero(entry, elapsedSec, staticFrame = false) {
    const state = previewPhaseAt(elapsedSec, entry.grip);
    if (entry.currentClip !== state.clip) {
      const previous = entry.currentAction;
      const next = actionFor(entry, state.clip);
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
    if (entry.offWeaponObject) {
      entry.offWeaponObject.visible = staticFrame ? true : state.weaponVisible;
    }
    draw(entry);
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

  function updateHero(hero) {
    if (disposed || hero === null || typeof hero !== "object") {
      return;
    }
    const entry = entryFor(hero.id);
    if (!entry) {
      return;
    }
    entry.hero = hero;
    attachFigure(entry);
    if (!canvases.has(hero.id)) {
      return;
    }
    if (reducedMotion) {
      stepHero(entry, STATIC_ELAPSED_SEC, true);
      return;
    }
    stepHero(entry, elapsedSeconds + entry.offset);
    startLoop();
  }

  function iconFor(heroId) {
    const entry = entryFor(heroId);
    if (entry === null) {
      return null;
    }
    return portraitIcons.iconFor(entry.hero);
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
    portraitIcons.dispose();
    for (const entry of entries) {
      disposeFigure(entry);
      disposeScene(entry.scene);
    }
    renderer.dispose();
  }

  return { attachCanvas, updateHero, iconFor, pause, resume, dispose };
}
