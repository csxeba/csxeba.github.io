import * as THREE from "three";
import {
  CAMERA_DIRECTIONS,
  CAMERA_ELEVATION,
  cameraOffset,
  cellBounds,
  cellToWorld,
  clampZoom,
  easeOutCubic,
  facingYaw,
  focusOffset,
  framingZoom,
  normalizeCameraView,
  rotateStep,
  worldToCell,
} from "./camera-model.js";
import {
  DOOR_LEAF_WIDTH,
  DOOR_SWING_MS,
  FIGURE_SCALE,
  boardTiles,
  cellFromWorld,
  characterKey,
  doorCellsForEvent,
  doorLeafMirrored,
  WALL_THICKNESS,
  wallSegments,
  doorOpenYaw,
  doorSwingYaw,
  doorYaw,
  floorKind,
  isKnownCharacter,
  isLightSource,
  torchFlicker,
  WALL_MOUNTED_PROPS,
  wallMount,
  pathPoint,
} from "./scene3d-model.js";
import { PROP_FOR_EVENT, poseFor } from "./anim-model.js";
import { weaponAttachRotation, weaponModel } from "./weapon-models.js";
import { sideOrder } from "./sides.js";
import { LONG_PRESS_MS, createTouchInputState } from "./touch-input-model.js";
import { GLOW_INTENSITY, addStatic, cloneModel } from "./scene3d-objects.js";
import {
  TORCH_BASE_INTENSITY,
  animateInteractableRing,
  createFlame,
  createInteractableRing,
  createLeverModel,
  createParchmentModel,
  createTorchLight,
} from "./scene3d-fixtures.js";
import { createWallLayer, doorFrameBody, doorLeafBody } from "./scene3d-walls.js";
import { createProjectiles } from "./scene3d-projectiles.js";
import { createOverlayLayer } from "./scene3d-overlay.js";
import { statusBadges } from "./hud.js";

const SIDE_COLORS = ["#b23a2a", "#2f5d7c", "#3f6b3a"];
const CAMERA_DISTANCE = 16;
const ROTATION_MS = 250;
const CROSSFADE_MS = 150;
const FOCUS_MS = 450;
const RING_PULSE_MS = 900;
const GUIDE_PULSE_MS = 1100;
const RIGHT_CLICK_SLOP = 6;
const FLOOR_SCALE = 0.5;
const BARS_SCALE = new THREE.Vector3(0.25, 0.25, 1);
const GRATE_SCALE = new THREE.Vector3(0.25, 0.5, 0.5);
const OPEN_GRATE_SCALE = new THREE.Vector3(0.25, 0.25, 0.25);
const PIT_COLOR = 0x05070b;
const TABLE_SCALE = 0.85;
const BARREL_SCALE = 0.45;
const BARREL_TOP = 2 * BARREL_SCALE;
const PROP_SCALE = 0.5;
const BED_SCALE = 0.33;
const BED_YAW = Math.PI / 2;
const SHELF_SCALE = 1;
const SHELF_LIFT = 0.3;
const PROP_SCALES = { shelf: SHELF_SCALE, parchment: 0.72 };
const PROP_LIFTS = { shelf: SHELF_LIFT, sword: 0.22 };
const MOUNT_HEIGHTS = { torch_mounted: 0.55, lever: 0.45, sword: 0.15 };
const MOUNT_INSET = 0.6;
const MOUNT_INSETS = { sword: 0.52 };
const FLAME_OFFSETS = {
  torch_mounted: new THREE.Vector3(0, 0.78, 0.42),
  torch_lit: new THREE.Vector3(0, 0.82, 0),
  candle_lit: new THREE.Vector3(0, 0.5, 0),
  candle_thin_lit: new THREE.Vector3(0, 0.6, 0),
};
const LIGHT_LIFT = 0.25;
const PROCEDURAL_MODELS = {
  lever: createLeverModel(),
  parchment: createParchmentModel(),
};
const TARGET_HEIGHT = 0.9;
const RING_INNER = 0.26;
const RING_OUTER = 0.36;
const OVERHEAD_GAP = 0.2;
const OVERHEAD_FALLBACK = FIGURE_SCALE * 2.4 + OVERHEAD_GAP;
const MARKER_Y = 0.05;
const PATH_MAX_POINTS = 48;
const PATH_DISC_COUNT = 48;
const sharedRenderers = new WeakMap();
const warnedMissingClips = new Set();
let warnedUnknownModel = false;
let warnedUnknownWeapon = false;
let warnedMissingBone = false;

const NO_EVENT = { type: "none", actor: null, target: null, data: {} };

function angleForStep(step) {
  const [x, z] = CAMERA_DIRECTIONS[step];
  return Math.atan2(z, x);
}

function shortestDelta(from, to) {
  return ((((to - from + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
}

function sharedRenderer(canvas) {
  const existing = sharedRenderers.get(canvas);
  if (existing !== undefined) {
    return existing;
  }
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  sharedRenderers.set(canvas, renderer);
  return renderer;
}

function gripOf(fighterState) {
  const weaponId = fighterState.inHand;
  if (weaponId === null || weaponId === undefined) {
    return "1h";
  }
  return weaponModel(weaponId).grip;
}

function projectileKindOf(fighterState) {
  const weaponId = fighterState.inHand;
  if (weaponId === null || weaponId === undefined) {
    return "thrown";
  }
  const info = weaponModel(weaponId);
  if (info.model === "staff") {
    return "lightning";
  }
  return info.grip === "bow" ? "bow" : "thrown";
}

function travelYaw(path, tween) {
  const ahead = Math.min(1, tween + 0.01);
  const behind = Math.max(0, tween - 0.01);
  const start = pathPoint(path, tween);
  if (start === null) {
    return null;
  }
  let next = pathPoint(path, ahead);
  let dx = next.x - start.x;
  let dz = next.z - start.z;
  if (Math.abs(dx) < 1e-6 && Math.abs(dz) < 1e-6) {
    next = pathPoint(path, behind);
    dx = start.x - next.x;
    dz = start.z - next.z;
  }
  if (Math.abs(dx) < 1e-6 && Math.abs(dz) < 1e-6) {
    return null;
  }
  return Math.atan2(dx, dz);
}

function doorHinge(x, y, yaw) {
  const half = DOOR_LEAF_WIDTH / 2;
  return new THREE.Vector3(x + 0.5 - half * Math.cos(yaw), 0, y + 0.5 + half * Math.sin(yaw));
}

export function createScene3d(canvas, overlayCanvas, assets, response, options = {}) {
  const { initialView = null, onTap = null, onRightClick = null } = options;
  const scene = response.scene;
  const width = scene.width;
  const height = scene.height;
  const view = canvas.ownerDocument?.defaultView ?? globalThis;
  const renderer = sharedRenderer(canvas);
  const night = scene.lighting === "night";
  const threeScene = new THREE.Scene();
  threeScene.background = new THREE.Color(night ? "#07080c" : "#151110");
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
  const baseOffset = cameraOffset(0, CAMERA_DISTANCE);
  const horizontalRadius = Math.hypot(baseOffset.x, baseOffset.z);
  const verticalOffset = baseOffset.y;
  const centerX = width / 2;
  const centerZ = height / 2;
  const pan = new THREE.Vector3();
  const baseAngle = angleForStep(0);
  let currentAngle = baseAngle;
  let targetAngle = baseAngle;
  let targetStep = 0;
  let rotationFrom = baseAngle;
  let rotationStart = 0;
  let userZoom = 1;
  let timeScale = 1;
  let viewAspect = 1;
  let canvasRect = { left: 0, top: 0, width: 1, height: 1 };
  let focus = null;
  let drag = null;
  const touchState = createTouchInputState();
  let holdTimer = null;
  let holdRing = null;
  let lastFrame = performance.now();
  let disposed = false;
  let handledDoorEvent = null;
  const listeners = [];
  const disposables = [];
  const walls = createWallLayer(threeScene, disposables);
  const doorLeaves = new Map();
  const fadeTargets = [];
  const cellScratch = { x: 0, z: 0 };

  function listen(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    listeners.push([target, type, handler, options]);
  }

  function removeListeners() {
    for (const [target, type, handler, options] of listeners) {
      target.removeEventListener(type, handler, options);
    }
    listeners.length = 0;
  }

  function resize() {
    const viewWidth = Math.max(1, canvas.clientWidth || view.innerWidth || 1);
    const viewHeight = Math.max(1, canvas.clientHeight || view.innerHeight || 1);
    const pixelRatio = Math.min(view.devicePixelRatio ?? 1, 2);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(viewWidth, viewHeight, false);
    overlayCanvas.width = Math.max(1, Math.round(viewWidth * pixelRatio));
    overlayCanvas.height = Math.max(1, Math.round(viewHeight * pixelRatio));
    const rect = canvas.getBoundingClientRect?.() ?? null;
    canvasRect = {
      left: rect?.left ?? 0,
      top: rect?.top ?? 0,
      width: rect?.width || viewWidth,
      height: rect?.height || viewHeight,
    };
    const aspect = viewWidth / viewHeight;
    viewAspect = aspect;
    const spread = ((width + height) / (2 * Math.SQRT2)) * 1.12;
    const halfHeight = Math.max(spread * Math.sin(CAMERA_ELEVATION) + 2.2, spread / aspect);
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
  }

  function updateCamera() {
    const focusX = focus === null ? 0 : focus.x;
    const focusZ = focus === null ? 0 : focus.z;
    const zoom = focus === null ? userZoom : focus.zoom;
    const targetX = centerX + pan.x + focusX;
    const targetZ = centerZ + pan.z + focusZ;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    camera.position.set(
      targetX + horizontalRadius * Math.cos(currentAngle),
      TARGET_HEIGHT + verticalOffset,
      targetZ + horizontalRadius * Math.sin(currentAngle),
    );
    camera.lookAt(targetX, TARGET_HEIGHT, targetZ);
  }

  function animateCamera(now) {
    const progress = Math.min(1, (now - rotationStart) / ROTATION_MS);
    const eased = progress * progress * (3 - 2 * progress);
    currentAngle = rotationFrom + (targetAngle - rotationFrom) * eased;
  }

  function animateFocus(now) {
    if (focus === null) {
      return;
    }
    const progress =
      focus.durationMs <= 0 ? 1 : Math.min(1, (now - focus.start) / focus.durationMs);
    const eased = easeOutCubic(progress);
    focus.x = focus.fromX + (focus.toX - focus.fromX) * eased;
    focus.z = focus.fromZ + (focus.toZ - focus.fromZ) * eased;
    focus.zoom = focus.fromZoom + (focus.toZoom - focus.fromZoom) * eased;
    if (progress >= 1) {
      if (focus.returning) {
        focus = null;
      } else {
        focus.x = focus.toX;
        focus.z = focus.toZ;
        focus.zoom = focus.toZoom;
      }
    }
  }

  function applyCameraView(view) {
    const normalized = normalizeCameraView(view);
    targetStep = normalized.rotationIndex;
    targetAngle = angleForStep(targetStep);
    currentAngle = targetAngle;
    rotationFrom = targetAngle;
    rotationStart = performance.now();
    pan.set(normalized.panX, 0, normalized.panZ);
    userZoom = normalized.zoom;
    focus = null;
  }

  function getCameraView() {
    return {
      rotationIndex: targetStep,
      zoom: userZoom,
      panX: pan.x,
      panZ: pan.z,
    };
  }

  function getZoom() {
    return camera.zoom;
  }

  function setCameraView(view) {
    applyCameraView(view);
    updateCamera();
  }

  function cancelFocus() {
    if (focus === null) {
      return;
    }
    focus = null;
    updateCamera();
  }

  function focusOnCell(x, y, settings = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return;
    }
    const durationMs = settings.durationMs ?? FOCUS_MS;
    const cell = [Math.floor(x), Math.floor(y)];
    const target = focusOffset(cell, width, height, getCameraView());
    const fromX = focus === null ? 0 : focus.x;
    const fromZ = focus === null ? 0 : focus.z;
    const fromZoom = focus === null ? userZoom : focus.zoom;
    const toZoom = clampZoom(settings.zoom ?? fromZoom);
    focus = {
      x: fromX,
      z: fromZ,
      fromX,
      fromZ,
      toX: target.x,
      toZ: target.z,
      zoom: fromZoom,
      fromZoom,
      toZoom,
      start: performance.now(),
      durationMs: Math.max(0, durationMs),
      returning: false,
    };
    if (focus.durationMs <= 0) {
      animateFocus(performance.now());
    }
  }

  function focusOnCells(cells, settings = {}) {
    const bounds = cellBounds(cells);
    if (bounds === null) {
      return;
    }
    const durationMs = settings.durationMs ?? FOCUS_MS;
    const target = focusOffset(bounds.center, width, height, getCameraView());
    const fromX = focus === null ? 0 : focus.x;
    const fromZ = focus === null ? 0 : focus.z;
    const fromZoom = focus === null ? userZoom : focus.zoom;
    const toZoom = clampZoom(
      settings.zoom ??
        framingZoom(bounds, {
          halfHeight: camera.top,
          aspect: viewAspect,
          fraction: settings.fraction ?? 0.55,
          paddingCells: settings.paddingCells ?? 2,
          isRanged: settings.isRanged === true,
        }),
    );
    focus = {
      x: fromX,
      z: fromZ,
      fromX,
      fromZ,
      toX: target.x,
      toZ: target.z,
      zoom: fromZoom,
      fromZoom,
      toZoom,
      start: performance.now(),
      durationMs: Math.max(0, durationMs),
      returning: false,
    };
    if (focus.durationMs <= 0) {
      animateFocus(performance.now());
    }
  }

  function clearFocus(settings = {}) {
    if (focus === null || focus.returning) {
      return;
    }
    const durationMs = settings.durationMs ?? FOCUS_MS;
    const fromX = focus.x;
    const fromZ = focus.z;
    const fromZoom = focus.zoom;
    focus = {
      x: fromX,
      z: fromZ,
      fromX,
      fromZ,
      toX: 0,
      toZ: 0,
      zoom: fromZoom,
      fromZoom,
      toZoom: userZoom,
      start: performance.now(),
      durationMs: Math.max(0, durationMs),
      returning: true,
    };
    if (focus.durationMs <= 0) {
      focus = null;
      updateCamera();
    }
  }

  function setTimeScale(scale) {
    timeScale = Number.isFinite(scale) ? Math.max(0, scale) : 1;
    for (const fighterView of fighterViews.values()) {
      if (fighterView.mixer !== null) {
        fighterView.mixer.timeScale = timeScale;
      }
    }
  }

  function getTimeScale() {
    return timeScale;
  }

  function clear() {
    renderer.clear();
    const context = overlayCanvas.getContext?.("2d") ?? null;
    if (context !== null) {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
    }
  }

  function rotate(delta) {
    targetStep = rotateStep(targetStep, delta);
    rotationFrom = currentAngle;
    rotationStart = performance.now();
    targetAngle += shortestDelta(targetAngle, angleForStep(targetStep));
  }

  const woodFloor = floorKind(scene) === "floor_wood";
  const floorSource = assets.dungeon.get(woodFloor ? "floor_wood" : "floor");
  const wallSource = assets.dungeon.get("wall");
  const tableSource = assets.dungeon.get("table");
  const barrelSource = assets.dungeon.get("barrel");
  const bedSource = assets.dungeon.get("bed");
  const cellBarsSource = assets.dungeon.get("cell_bars");
  const grateSource = assets.dungeon.get("floor_grate");
  const openGrateSource = assets.dungeon.get("floor_grate_open");
  const pitGeometry = new THREE.PlaneGeometry(1, 1);
  const pitMaterial = new THREE.MeshBasicMaterial({ color: PIT_COLOR });
  const pitSource = new THREE.Mesh(pitGeometry, pitMaterial);
  pitSource.rotation.x = -Math.PI / 2;
  disposables.push(pitGeometry, pitMaterial);
  const doorLeaf = doorLeafBody();
  const doorFrame = doorFrameBody();
  const doorParts = new Set();
  [doorLeaf, doorFrame].forEach((root) =>
    root.traverse((node) => {
      if (node.isMesh) {
        doorParts.add(node.geometry);
        doorParts.add(node.material);
      }
    }),
  );
  disposables.push(...doorParts);
  for (const tile of boardTiles(scene)) {
    const position = new THREE.Vector3(tile.x + 0.5, 0, tile.y + 0.5);
    if (tile.kind !== "floor_grate" && tile.kind !== "floor_grate_open") {
      addStatic(threeScene, floorSource, position, FLOOR_SCALE, false);
    }
    if (tile.kind === "wall" || tile.kind === "secret_wall") {
      for (const segment of wallSegments(scene, tile.x, tile.y)) {
        const along = segment.yaw === 0;
        const piece = new THREE.Vector3(
          position.x + (along ? segment.offset : 0),
          0,
          position.z + (along ? 0 : segment.offset),
        );
        const scale = new THREE.Vector3(segment.length / 4, 0.25, WALL_THICKNESS);
        walls.add(wallSource, piece, [tile.x, tile.y], segment.yaw, scale);
      }
    } else if (tile.kind === "cell_bars") {
      addStatic(
        threeScene,
        cellBarsSource,
        position,
        BARS_SCALE,
        true,
        doorYaw(scene, tile.x, tile.y),
      );
    } else if (tile.kind === "floor_grate") {
      addStatic(threeScene, grateSource, position, GRATE_SCALE, false);
    } else if (tile.kind === "floor_grate_open") {
      addStatic(threeScene, pitSource, new THREE.Vector3(position.x, 0.001, position.z), 1, false);
      addStatic(threeScene, openGrateSource, position, OPEN_GRATE_SCALE, false);
    } else if (tile.kind === "table") {
      addStatic(threeScene, tableSource, position, TABLE_SCALE, true);
    } else if (tile.kind === "barrel") {
      addStatic(threeScene, barrelSource, position, BARREL_SCALE, true);
    } else if (tile.kind === "bed") {
      addStatic(threeScene, bedSource, position, BED_SCALE, true, BED_YAW);
    } else if (tile.kind === "door" || tile.kind === "door_open") {
      const frameYaw = doorYaw(scene, tile.x, tile.y);
      const mirrored = doorLeafMirrored(scene, tile.x, tile.y);
      const yaw = mirrored ? frameYaw + Math.PI : frameYaw;
      const swing = doorOpenYaw(scene, tile.x, tile.y) - frameYaw;
      const openYaw = mirrored ? yaw - swing : yaw + swing;
      const open = tile.kind === "door_open";
      walls.add(doorFrame, position, [tile.x, tile.y], frameYaw, 1);
      const leaf = walls.add(
        doorLeaf,
        doorHinge(tile.x, tile.y, yaw),
        [tile.x, tile.y],
        open ? openYaw : yaw,
        1,
      );
      if (leaf !== null) {
        doorLeaves.set(`${tile.x},${tile.y}`, {
          object: leaf,
          closedYaw: yaw,
          openYaw,
          open,
          anim: null,
        });
      }
    }
  }
  const propViews = new Map();
  const flameGeometries = [];

  function flickerLights(now) {
    for (const view of propViews.values()) {
      if (view.light !== null) {
        view.light.intensity = TORCH_BASE_INTENSITY * torchFlicker(now, view.seed);
      }
    }
  }

  function animateInteractableRings(now) {
    for (const view of propViews.values()) {
      if (view.ring !== null) {
        animateInteractableRing(view.ring, now, view.seed);
      }
    }
  }

  function propKey(item, index) {
    if (typeof item.id === "string") {
      return item.id;
    }
    const pos = Array.isArray(item.pos) ? item.pos : [0, 0];
    return `${item.prop ?? "prop"}:${pos[0]},${pos[1]}:${index}`;
  }

  function propPosition(sourceScene, item) {
    const pos = Array.isArray(item.pos) ? item.pos : [0, 0];
    const cell = sourceScene?.rows?.[pos[1]]?.[pos[0]];
    const raised = cell === "t" ? TABLE_SCALE : cell === "b" ? BARREL_TOP : 0;
    const lift = PROP_LIFTS[item.prop] ?? 0;
    return new THREE.Vector3(pos[0] + 0.5, raised + lift, pos[1] + 0.5);
  }

  function addProp(sourceScene, item, index) {
    const key = propKey(item, index);
    const glowing = item.kind !== "prop";
    const materials = [];
    const position = propPosition(sourceScene, item);
    const mount = WALL_MOUNTED_PROPS.has(item.prop) ? wallMount(sourceScene?.rows, item.pos ?? [0, 0]) : null;
    if (mount !== null) {
      const inset = MOUNT_INSETS[item.prop] ?? MOUNT_INSET;
      position.x += mount.dx * inset;
      position.z += mount.dz * inset;
      position.y += MOUNT_HEIGHTS[item.prop] ?? 0;
    }
    const object = addStatic(
      threeScene,
      PROCEDURAL_MODELS[item.prop] ?? assets.dungeon.get(item.prop),
      position,
      PROP_SCALES[item.prop] ?? PROP_SCALE,
      true,
      mount === null ? 0 : mount.yaw,
      glowing ? GLOW_INTENSITY : 0,
      materials,
    );
    let light = null;
    if (object !== null && isLightSource(item)) {
      const offset = FLAME_OFFSETS[item.prop];
      const flame = createFlame();
      flame.position.copy(offset);
      object.add(flame);
      materials.push(flame.material);
      flameGeometries.push(flame.geometry);
      light = createTorchLight();
      light.position.set(offset.x, offset.y + LIGHT_LIFT, offset.z + LIGHT_LIFT);
      object.add(light);
    }
    let ring = null;
    if (glowing) {
      ring = createInteractableRing();
      const pos = Array.isArray(item.pos) ? item.pos : [0, 0];
      const cell = sourceScene?.rows?.[pos[1]]?.[pos[0]];
      const raised = cell === "t" ? TABLE_SCALE : cell === "b" ? BARREL_TOP : 0;
      const ringY = raised > 0 ? raised + 0.03 : 0.06;
      ring.group.position.set(pos[0] + 0.5, ringY, pos[1] + 0.5);
      threeScene.add(ring.group);
    }
    propViews.set(key, {
      object,
      materials,
      light,
      ring,
      seed: (item.pos?.[0] ?? 0) * 7.3 + (item.pos?.[1] ?? 0) * 3.1,
      glowing,
      prop: item.prop,
      pos: Array.isArray(item.pos) ? [item.pos[0], item.pos[1]] : [0, 0],
    });
  }

  function disposeMaterials(materials) {
    for (const material of materials) {
      material.dispose();
    }
  }

  function disposeRing(ring) {
    if (ring === null) {
      return;
    }
    ring.group.removeFromParent();
    disposeMaterials(ring.materials);
    for (const geometry of ring.geometries) {
      geometry.dispose();
    }
  }

  function removeProp(key) {
    const view = propViews.get(key);
    if (view === undefined) {
      return;
    }
    view.object?.removeFromParent();
    view.light?.dispose();
    disposeRing(view.ring);
    disposeMaterials(view.materials);
    propViews.delete(key);
  }

  function updateScene(nextScene) {
    const desired = new Map();
    const items = Array.isArray(nextScene?.objects) ? nextScene.objects : [];
    items.forEach((item, index) => {
      desired.set(propKey(item, index), { item, index });
    });
    for (const key of [...propViews.keys()]) {
      if (!desired.has(key)) {
        removeProp(key);
      }
    }
    for (const [key, entry] of desired) {
      const existing = propViews.get(key);
      const pos = Array.isArray(entry.item.pos) ? entry.item.pos : [0, 0];
      if (
        existing !== undefined &&
        existing.prop === entry.item.prop &&
        existing.glowing === (entry.item.kind !== "prop") &&
        existing.pos[0] === pos[0] &&
        existing.pos[1] === pos[1]
      ) {
        continue;
      }
      removeProp(key);
      addProp(nextScene, entry.item, entry.index);
    }
  }

  for (const [index, item] of (Array.isArray(scene.objects) ? scene.objects : []).entries()) {
    addProp(scene, item, index);
  }

  threeScene.add(
    new THREE.HemisphereLight(
      night ? 0x334466 : 0xffe3bb,
      night ? 0x080a10 : 0x241812,
      night ? 0.7 : 1.4,
    ),
  );
  const sun = new THREE.DirectionalLight(night ? 0x9fb4e0 : 0xffd9a0, night ? 0.75 : 2.4);
  sun.position.set(centerX - 7, 16, centerZ + 9);
  sun.target.position.set(centerX, 0, centerZ);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const extent = Math.max(width, height) + 6;
  sun.shadow.camera.left = -extent;
  sun.shadow.camera.right = extent;
  sun.shadow.camera.top = extent;
  sun.shadow.camera.bottom = -extent;
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 60;
  sun.shadow.bias = -0.0004;
  threeScene.add(sun, sun.target);

  const sides = sideOrder(response.fighters);
  const fighterViews = new Map();
  for (const fighter of response.fighters) {
    const modelKey = characterKey(fighter.appearance, assets.manifest);
    if (!warnedUnknownModel && !isKnownCharacter(fighter.appearance, assets.manifest)) {
      warnedUnknownModel = true;
      console.warn(`Ismeretlen karaktermodell: ${String(fighter.appearance?.model)}`);
    }
    const source =
      assets.characters.get(modelKey) ?? assets.characters.get(assets.manifest.defaultCharacter);
    const group = new THREE.Group();
    group.userData.fighterId = fighter.id;
    let model = null;
    let mixer = null;
    let overheadTop = OVERHEAD_FALLBACK;
    const skeletonMeshes = [];
    const bones = { r: null, l: null };
    let chest = null;
    if (source !== undefined) {
      model = cloneModel(source);
      model.scale.setScalar(FIGURE_SCALE);
      model.traverse((node) => {
        if (node.isSkinnedMesh) {
          skeletonMeshes.push(node);
        }
        if (node.name === "handslot.r" || node.name === "handslotr") {
          bones.r = node;
        } else if (node.name === "handslot.l" || node.name === "handslotl") {
          bones.l = node;
        } else if (node.name === "chest") {
          chest = node;
        }
      });
      group.add(model);
      group.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(model);
      const top = bounds.max.y + OVERHEAD_GAP;
      if (Number.isFinite(top) && top > 0.6 && top < 8) {
        overheadTop = top;
      }
      mixer = new THREE.AnimationMixer(model);
      mixer.timeScale = timeScale;
    }
    const sideIndex = sides.indexOf(fighter.side);
    const ringMaterial = new THREE.MeshBasicMaterial({
      color: SIDE_COLORS[sideIndex % SIDE_COLORS.length],
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringGeometry = new THREE.RingGeometry(RING_INNER, RING_OUTER, 36);
    disposables.push(ringGeometry, ringMaterial);
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    group.add(ring);
    threeScene.add(group);
    fighterViews.set(fighter.id, {
      fighter,
      modelKey,
      group,
      model,
      mixer,
      skeletonMeshes,
      bones,
      chest,
      overheadTop,
      anchor: { x: 0, y: 0 },
      overhead: {
        name: fighter.name,
        ep: fighter.max_ep,
        maxEp: fighter.max_ep,
        fp: fighter.max_fp,
        maxFp: fighter.max_fp,
        badges: statusBadges(fighter),
      },
      actions: new Map(),
      action: null,
      clipName: null,
      mode: null,
      weapon: { key: null, object: null },
      fadeCell: [0, 0],
    });
  }

  const selectionGeometry = new THREE.RingGeometry(0.4, 0.5, 40);
  const selectionMaterial = new THREE.MeshBasicMaterial({
    color: 0xffc21a,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const glowGeometry = new THREE.RingGeometry(0.53, 0.7, 40);
  const glowMaterial = new THREE.MeshBasicMaterial({
    color: 0xffc21a,
    transparent: true,
    opacity: 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const selectionMarker = new THREE.Group();
  const selectionRing = new THREE.Mesh(selectionGeometry, selectionMaterial);
  const selectionGlow = new THREE.Mesh(glowGeometry, glowMaterial);
  selectionRing.rotation.x = -Math.PI / 2;
  selectionGlow.rotation.x = -Math.PI / 2;
  selectionMarker.add(selectionRing, selectionGlow);
  selectionMarker.position.y = MARKER_Y;
  selectionMarker.visible = false;
  threeScene.add(selectionMarker);

  const speakerGeometry = new THREE.RingGeometry(0.5, 0.62, 40);
  const speakerGlowGeometry = new THREE.RingGeometry(0.62, 0.86, 40);
  const speakerMaterial = new THREE.MeshBasicMaterial({
    color: 0xfff0a8,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const speakerGlowMaterial = new THREE.MeshBasicMaterial({
    color: 0xffc21a,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const speakerMarker = new THREE.Group();
  const speakerRing = new THREE.Mesh(speakerGeometry, speakerMaterial);
  const speakerGlow = new THREE.Mesh(speakerGlowGeometry, speakerGlowMaterial);
  speakerRing.rotation.x = -Math.PI / 2;
  speakerGlow.rotation.x = -Math.PI / 2;
  speakerMarker.add(speakerRing, speakerGlow);
  speakerMarker.position.y = MARKER_Y + 0.006;
  speakerMarker.visible = false;
  threeScene.add(speakerMarker);
  disposables.push(speakerGeometry, speakerMaterial, speakerGlowGeometry, speakerGlowMaterial);

  const eligibleGeometry = new THREE.RingGeometry(0.42, 0.49, 36);
  const eligibleMaterial = new THREE.MeshBasicMaterial({
    color: 0x7fd4ff,
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const eligibleMarkers = [];
  disposables.push(eligibleGeometry, eligibleMaterial);

  function eligibleMarkerAt(index) {
    while (eligibleMarkers.length <= index) {
      const marker = new THREE.Mesh(eligibleGeometry, eligibleMaterial);
      marker.rotation.x = -Math.PI / 2;
      marker.position.y = MARKER_Y + 0.004;
      marker.visible = false;
      threeScene.add(marker);
      eligibleMarkers.push(marker);
    }
    return eligibleMarkers[index];
  }

  const guideGeometry = new THREE.RingGeometry(0.36, 0.46, 36);
  const guideMaterial = new THREE.MeshBasicMaterial({
    color: 0xffd24a,
    transparent: true,
    opacity: 0.86,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const guideGlowGeometry = new THREE.CircleGeometry(0.44, 32);
  const guideGlowMaterial = new THREE.MeshBasicMaterial({
    color: 0xffd24a,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const guideMarkers = [];

  function guideMarkerAt(index) {
    while (guideMarkers.length <= index) {
      const marker = new THREE.Group();
      const ring = new THREE.Mesh(guideGeometry, guideMaterial);
      const glow = new THREE.Mesh(guideGlowGeometry, guideGlowMaterial);
      ring.rotation.x = -Math.PI / 2;
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = -0.002;
      marker.add(glow, ring);
      marker.position.y = MARKER_Y + 0.003;
      marker.visible = false;
      threeScene.add(marker);
      guideMarkers.push(marker);
    }
    return guideMarkers[index];
  }

  const hoverPlane = new THREE.PlaneGeometry(0.94, 0.94);
  const hoverEdges = new THREE.EdgesGeometry(hoverPlane);
  const hoverMaterial = new THREE.MeshBasicMaterial({
    color: 0xffd24a,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const hoverEdgeMaterial = new THREE.LineBasicMaterial({
    color: 0x8a5200,
    transparent: true,
    opacity: 0.9,
  });
  const hoverMarker = new THREE.Group();
  const hoverMesh = new THREE.Mesh(hoverPlane, hoverMaterial);
  const hoverOutline = new THREE.LineSegments(hoverEdges, hoverEdgeMaterial);
  hoverMesh.rotation.x = -Math.PI / 2;
  hoverOutline.rotation.x = -Math.PI / 2;
  hoverMarker.add(hoverMesh, hoverOutline);
  hoverMarker.position.y = MARKER_Y - 0.006;
  hoverMarker.visible = false;
  threeScene.add(hoverMarker);

  const pathDiscGeometry = new THREE.CircleGeometry(0.16, 20);
  const pathDiscMaterial = new THREE.MeshBasicMaterial({
    color: 0xb8730a,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pathEndGeometry = new THREE.CircleGeometry(0.24, 24);
  const pathEndMaterial = new THREE.MeshBasicMaterial({
    color: 0xffc21a,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pathDiscs = [];
  for (let index = 0; index < PATH_DISC_COUNT; index += 1) {
    const disc = new THREE.Mesh(pathDiscGeometry, pathDiscMaterial);
    disc.rotation.x = -Math.PI / 2;
    disc.visible = false;
    threeScene.add(disc);
    pathDiscs.push(disc);
  }
  const pathEnd = new THREE.Mesh(pathEndGeometry, pathEndMaterial);
  pathEnd.rotation.x = -Math.PI / 2;
  pathEnd.visible = false;
  threeScene.add(pathEnd);
  const pathPositions = new Float32Array(PATH_MAX_POINTS * 3);
  const pathGeometry = new THREE.BufferGeometry();
  pathGeometry.setAttribute("position", new THREE.BufferAttribute(pathPositions, 3));
  pathGeometry.setDrawRange(0, 0);
  const pathLineMaterial = new THREE.LineBasicMaterial({
    color: 0xb8730a,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  const pathLine = new THREE.Line(pathGeometry, pathLineMaterial);
  pathLine.frustumCulled = false;
  pathLine.visible = false;
  threeScene.add(pathLine);
  disposables.push(
    selectionGeometry,
    selectionMaterial,
    glowGeometry,
    glowMaterial,
    hoverPlane,
    hoverEdges,
    hoverMaterial,
    hoverEdgeMaterial,
    pathDiscGeometry,
    pathDiscMaterial,
    pathEndGeometry,
    pathEndMaterial,
    pathGeometry,
    pathLineMaterial,
  );

  const overlay = createOverlayLayer({
    overlayCanvas,
    camera,
    fighterViews,
    width,
    height,
  });

  function updatePathMarkers(path) {
    const cells = Array.isArray(path) ? path : [];
    const count = Math.min(cells.length, PATH_MAX_POINTS);
    for (let index = 0; index < count; index += 1) {
      const world = cellToWorld(cells[index], cellScratch);
      pathPositions[index * 3] = world.x;
      pathPositions[index * 3 + 1] = MARKER_Y;
      pathPositions[index * 3 + 2] = world.z;
    }
    pathGeometry.attributes.position.needsUpdate = true;
    pathGeometry.setDrawRange(0, count);
    pathLine.visible = count >= 2;
    for (let index = 0; index < pathDiscs.length; index += 1) {
      const disc = pathDiscs[index];
      const show = index < count;
      disc.visible = show;
      if (show) {
        const world = cellToWorld(cells[index], cellScratch);
        disc.position.set(world.x, MARKER_Y, world.z);
      }
    }
    const endCell = count > 0 ? cells[count - 1] : null;
    pathEnd.visible = endCell !== null;
    if (endCell !== null) {
      const world = cellToWorld(endCell, cellScratch);
      pathEnd.position.set(world.x, MARKER_Y + 0.002, world.z);
    }
  }

  function updateSelectionMarker(state, extras, now) {
    const selected =
      extras === null || extras === undefined
        ? (state.actor ?? null)
        : (extras.selected ?? extras.selectedId ?? state.actor ?? null);
    const fighterView =
      selected === null || selected === undefined ? undefined : fighterViews.get(selected);
    const fighterState =
      selected === null || selected === undefined ? undefined : state.fighters[selected];
    if (fighterView === undefined || fighterState === undefined || !fighterView.group.visible) {
      selectionMarker.visible = false;
      return;
    }
    const pulse = (Math.sin((now / RING_PULSE_MS) * Math.PI * 2) + 1) / 2;
    selectionMarker.visible = true;
    selectionMarker.position.set(
      fighterView.group.position.x,
      MARKER_Y,
      fighterView.group.position.z,
    );
    selectionMarker.scale.setScalar(1 + pulse * 0.14);
    selectionMaterial.opacity = 0.72 + pulse * 0.26;
    glowMaterial.opacity = 0.12 + pulse * 0.22;
  }

  function updateSpeakerMarker(state, extras, now) {
    const id =
      extras === null || extras === undefined ? null : (extras.highlight ?? extras.speaker ?? null);
    const fighterView = id === null ? undefined : fighterViews.get(id);
    const fighterState = id === null ? undefined : state.fighters[id];
    if (fighterView === undefined || fighterState === undefined || !fighterView.group.visible) {
      speakerMarker.visible = false;
      return;
    }
    const pulse = (Math.sin((now / (RING_PULSE_MS * 0.65)) * Math.PI * 2) + 1) / 2;
    speakerMarker.visible = true;
    speakerMarker.position.set(
      fighterView.group.position.x,
      MARKER_Y + 0.006,
      fighterView.group.position.z,
    );
    speakerMarker.scale.setScalar(1 + pulse * 0.12);
    speakerMaterial.opacity = 0.62 + pulse * 0.32;
    speakerGlowMaterial.opacity = 0.14 + pulse * 0.24;
  }

  function eligibleIdsOf(extras) {
    if (extras === null || extras === undefined) {
      return null;
    }
    const source =
      extras.eligibleIds ??
      extras.eligible ??
      extras.eligibleActors ??
      extras.eligible_actors ??
      null;
    if (source instanceof Set) {
      return source;
    }
    if (Array.isArray(source)) {
      return new Set(source);
    }
    return null;
  }

  function updateEligibleMarkers(state, extras, now) {
    const eligible = eligibleIdsOf(extras);
    let count = 0;
    if (eligible !== null) {
      const pulse = (Math.sin((now / (RING_PULSE_MS * 0.8)) * Math.PI * 2) + 1) / 2;
      eligibleMaterial.opacity = 0.26 + pulse * 0.24;
      for (const fighterId of eligible) {
        const fighterView = fighterViews.get(fighterId);
        const fighterState = state.fighters[fighterId];
        if (fighterView === undefined || fighterState === undefined || !fighterView.group.visible) {
          continue;
        }
        const marker = eligibleMarkerAt(count);
        marker.visible = true;
        marker.position.set(
          fighterView.group.position.x,
          MARKER_Y + 0.004,
          fighterView.group.position.z,
        );
        marker.scale.setScalar(1 + pulse * 0.08);
        count += 1;
      }
    }
    for (let index = count; index < eligibleMarkers.length; index += 1) {
      eligibleMarkers[index].visible = false;
    }
  }

  function updateGuideMarkers(extras, now) {
    const cells = Array.isArray(extras?.guideCells) ? extras.guideCells : [];
    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pulse = (Math.sin((now / GUIDE_PULSE_MS) * Math.PI * 2) + 1) / 2;
    guideMaterial.opacity = reducedMotion ? 0.88 : 0.7 + pulse * 0.28;
    guideGlowMaterial.opacity = reducedMotion ? 0.24 : 0.1 + pulse * 0.16;
    let count = 0;
    for (const cell of cells) {
      if (!Array.isArray(cell) || cell.length !== 2) {
        continue;
      }
      const world = cellToWorld(cell, cellScratch);
      const marker = guideMarkerAt(count);
      marker.visible = true;
      marker.position.set(world.x, MARKER_Y + 0.003, world.z);
      marker.scale.setScalar(reducedMotion ? 1.04 : 1 + pulse * 0.1);
      count += 1;
    }
    for (let index = count; index < guideMarkers.length; index += 1) {
      guideMarkers[index].visible = false;
    }
  }

  function updateHoverMarker(extras) {
    const hover = extras !== null && Array.isArray(extras.hover) ? extras.hover : null;
    if (hover === null) {
      hoverMarker.visible = false;
      return;
    }
    const world = cellToWorld(hover, cellScratch);
    hoverMarker.visible = true;
    hoverMarker.position.set(world.x, MARKER_Y - 0.006, world.z);
  }

  function animateDoorOpen(cells) {
    const single = Array.isArray(cells) && cells.length === 2 && Number.isInteger(cells[0]);
    const list = single ? [cells] : Array.isArray(cells) ? cells : [cells];
    const now = performance.now();
    for (const cell of list) {
      if (!Array.isArray(cell) || cell.length !== 2) {
        continue;
      }
      const leaf = doorLeaves.get(`${Math.floor(cell[0])},${Math.floor(cell[1])}`);
      if (leaf === undefined || leaf.open) {
        continue;
      }
      if (leaf.anim !== null && leaf.anim.to === leaf.openYaw) {
        continue;
      }
      leaf.anim = {
        from: leaf.object.rotation.y,
        to: leaf.openYaw,
        start: now,
        durationMs: DOOR_SWING_MS,
      };
    }
  }

  function updateDoors(now) {
    for (const leaf of doorLeaves.values()) {
      if (leaf.anim === null) {
        continue;
      }
      const progress =
        leaf.anim.durationMs <= 0 ? 1 : Math.min(1, (now - leaf.anim.start) / leaf.anim.durationMs);
      leaf.object.rotation.y = doorSwingYaw(leaf.anim.from, leaf.anim.to, progress);
      if (progress >= 1) {
        leaf.object.rotation.y = leaf.anim.to;
        leaf.anim = null;
        leaf.open = true;
      }
    }
  }

  function processDoorEvent(event) {
    if (event === null || event === undefined || event === handledDoorEvent) {
      return;
    }
    const cells = doorCellsForEvent(event, scene.doors);
    if (cells.length === 0) {
      return;
    }
    handledDoorEvent = event;
    animateDoorOpen(cells);
  }

  function updateWallFading(extras) {
    fadeTargets.length = 0;
    for (const fighterView of fighterViews.values()) {
      if (!fighterView.group.visible) {
        continue;
      }
      const fadeCell = fighterView.fadeCell;
      fadeCell[0] = fighterView.group.position.x - 0.5;
      fadeCell[1] = fighterView.group.position.z - 0.5;
      fadeTargets.push(fadeCell);
    }
    if (extras !== null && Array.isArray(extras.hover)) {
      fadeTargets.push(extras.hover);
    }
    walls.update(fadeTargets, Math.cos(currentAngle), Math.sin(currentAngle));
  }

  function actionFor(fighterView, clipName) {
    let action = fighterView.actions.get(clipName);
    if (action === undefined) {
      const clip = assets.clips.get(clipName);
      if (clip === undefined) {
        return null;
      }
      action = fighterView.mixer.clipAction(clip);
      fighterView.actions.set(clipName, action);
    }
    return action;
  }

  function setPose(fighterView, pose, delta) {
    if (fighterView.mixer === null) {
      return;
    }
    const clip = assets.clips.get(pose.clip);
    if (clip === undefined) {
      const key = `${fighterView.modelKey}:${pose.clip}`;
      if (!warnedMissingClips.has(key)) {
        warnedMissingClips.add(key);
        console.warn(`Hiányzó animációs klip: ${pose.clip} (${fighterView.modelKey})`);
      }
      return;
    }
    const action = actionFor(fighterView, pose.clip);
    if (action === null) {
      return;
    }
    const changed = fighterView.clipName !== pose.clip;
    const fade =
      changed && fighterView.mode === "loop" && pose.mode === "loop" && fighterView.action !== null;
    if (changed) {
      if (fade) {
        const previousClip = fighterView.action.getClip();
        const previousDuration = previousClip?.duration ?? 0;
        const phase =
          previousDuration > 0
            ? (fighterView.action.time % previousDuration) / previousDuration
            : 0;
        action.reset();
        action.time = phase * clip.duration;
        action.setEffectiveTimeScale(1);
        action.setEffectiveWeight(1);
        action.enabled = true;
        action.play();
        action.crossFadeFrom(fighterView.action, CROSSFADE_MS / 1000, false);
      } else {
        fighterView.mixer.stopAllAction();
        action.reset();
        action.setEffectiveTimeScale(1);
        action.setEffectiveWeight(1);
        action.enabled = true;
        action.play();
      }
      fighterView.action = action;
      fighterView.clipName = pose.clip;
    }
    fighterView.mode = pose.mode;
    if (pose.mode === "loop") {
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = false;
      action.paused = false;
      fighterView.mixer.update(delta);
      return;
    }
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.paused = true;
    const time = pose.mode === "hold" ? clip.duration : pose.t * clip.duration;
    action.time = Math.min(clip.duration, Math.max(0, time));
    fighterView.mixer.update(0);
  }

  function placeFighter(fighterView, fighterState, event, tween) {
    let world = null;
    let yaw = facingYaw(fighterState.facing);
    if (
      event.type === "move" &&
      event.actor === fighterView.fighter.id &&
      fighterState.motion !== null &&
      fighterState.motion !== undefined
    ) {
      world = pathPoint(fighterState.motion.path, tween);
      if (world === null && fighterState.pos !== null) {
        world = cellToWorld(fighterState.pos, cellScratch);
      }
      const travel = travelYaw(fighterState.motion.path, tween);
      if (travel !== null && tween < 1) {
        yaw = travel;
      }
    } else if (fighterState.pos !== null) {
      world = cellToWorld(fighterState.pos, cellScratch);
    }
    if (event.type === "turn" && event.actor === fighterView.fighter.id) {
      const from = facingYaw(event.data.from);
      const to = facingYaw(event.data.to);
      yaw = from + shortestDelta(from, to) * tween;
    }
    if (world !== null) {
      fighterView.group.position.set(world.x, 0, world.z);
    }
    fighterView.group.rotation.y = yaw;
  }

  function desiredWeapon(fighterState, event, fighterId) {
    if (event.type === "potion_drink" && event.actor === fighterId) {
      const model = PROP_FOR_EVENT.potion_drink;
      return { model, hand: "l", key: `${model}:l` };
    }
    const weaponId = fighterState.inHand;
    if (weaponId === null || weaponId === undefined) {
      return null;
    }
    const info = weaponModel(weaponId);
    if (!info.known && !warnedUnknownWeapon) {
      warnedUnknownWeapon = true;
      console.warn(`Ismeretlen fegyver: ${String(weaponId)}`);
    }
    if (
      event.type === "attack" &&
      event.data.kind === "ranged" &&
      event.actor === fighterId &&
      info.grip === "thrown"
    ) {
      return null;
    }
    const hand = info.grip === "bow" ? "l" : "r";
    return { model: info.model, hand, key: `${info.model}:${hand}` };
  }

  function detachWeapon(fighterView) {
    if (fighterView.weapon.object !== null) {
      fighterView.weapon.object.removeFromParent();
    }
    fighterView.weapon = { key: null, object: null };
  }

  function attachWeapon(fighterView, desired) {
    if (desired === null) {
      detachWeapon(fighterView);
      return;
    }
    if (fighterView.weapon.key === desired.key) {
      return;
    }
    detachWeapon(fighterView);
    const bone = fighterView.bones[desired.hand];
    if (bone === null) {
      if (!warnedMissingBone) {
        warnedMissingBone = true;
        console.warn("Hiányzó kézcsont (handslot) a karakteren.");
      }
      return;
    }
    const object = cloneModel(assets.models.get(desired.model));
    if (object === null) {
      return;
    }
    const [rx, ry, rz] = weaponAttachRotation(desired.model);
    object.rotation.set(rx, ry, rz);
    bone.add(object);
    fighterView.weapon = { key: desired.key, object };
  }

  function syncFighter(fighterView, state, tween, delta) {
    const fighterId = fighterView.fighter.id;
    const fighterState = state.fighters[fighterId];
    if (fighterState === undefined) {
      fighterView.group.visible = false;
      detachWeapon(fighterView);
      return;
    }
    fighterView.group.visible = true;
    const event = state.lastEvent ?? NO_EVENT;
    const grip = gripOf(fighterState);
    placeFighter(fighterView, fighterState, event, tween);
    setPose(
      fighterView,
      poseFor({
        fighterId,
        fighter: fighterState,
        event,
        tween,
        grip,
        previousEvent: state.previousEvent ?? null,
        nextEvent: state.nextEvent ?? null,
      }),
      delta,
    );
    attachWeapon(fighterView, desiredWeapon(fighterState, event, fighterId));
  }

  const projectiles = createProjectiles(threeScene, assets);

  function draw(state, tween = 1, showPopups = false, extras = null) {
    const now = performance.now();
    const delta = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    const progress = Math.max(0, Math.min(1, tween));
    const event = state.lastEvent ?? NO_EVENT;
    animateCamera(now);
    animateFocus(now);
    updateCamera();
    processDoorEvent(event);
    updateDoors(now);
    const hidden =
      extras?.hiddenFighters instanceof Set
        ? extras.hiddenFighters
        : Array.isArray(extras?.hiddenFighters)
          ? new Set(extras.hiddenFighters)
          : null;
    for (const fighterView of fighterViews.values()) {
      syncFighter(fighterView, state, progress, delta);
      if (hidden !== null && hidden.has(fighterView.fighter.id)) {
        fighterView.group.visible = false;
      }
    }
    threeScene.updateMatrixWorld(true);
    projectiles.update(state, event, progress, fighterViews, projectileKindOf);
    updatePathMarkers(extras === null ? null : extras.path);
    updateSelectionMarker(state, extras, now);
    updateSpeakerMarker(state, extras, now);
    updateEligibleMarkers(state, extras, now);
    updateGuideMarkers(extras, now);
    updateHoverMarker(extras);
    updateWallFading(extras);
    flickerLights(now);
    animateInteractableRings(now);
    renderer.render(threeScene, camera);
    overlay.draw(state, showPopups, progress, extras);
  }

  const raycaster = new THREE.Raycaster();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pointer = new THREE.Vector2();
  const hit = new THREE.Vector3();
  const panRight = new THREE.Vector3();
  const panForward = new THREE.Vector3();

  function fighterCellFromHit(testHit) {
    let node = testHit.object;
    while (node !== null && node !== undefined) {
      const fighterId = node.userData?.fighterId;
      if (typeof fighterId === "string") {
        const fighterView = fighterViews.get(fighterId);
        return fighterView === undefined ? null : cellFromWorld(fighterView.group.position);
      }
      node = node.parent;
    }
    return null;
  }

  function cellAt(point) {
    const rect = canvas.getBoundingClientRect?.() ?? null;
    const rectWidth = rect?.width || canvas.clientWidth || 1;
    const rectHeight = rect?.height || canvas.clientHeight || 1;
    pointer.set(
      ((point.x - (rect?.left ?? 0)) / rectWidth) * 2 - 1,
      -((point.y - (rect?.top ?? 0)) / rectHeight) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    const pickGroups = [];
    for (const fighterView of fighterViews.values()) {
      if (fighterView.group.visible) {
        pickGroups.push(fighterView.group);
      }
    }
    const hits = raycaster.intersectObjects(pickGroups, true);
    if (hits.length > 0) {
      const fighterCell = fighterCellFromHit(hits[0]);
      if (fighterCell !== null) {
        return fighterCell;
      }
    }
    if (!raycaster.ray.intersectPlane(floorPlane, hit)) {
      return null;
    }
    return worldToCell({ x: hit.x, z: hit.z }, width, height);
  }

  const screenScratch = new THREE.Vector3();

  function screenPointOf(fighterId, height) {
    const fighterView = fighterViews.get(fighterId);
    if (fighterView === undefined || !fighterView.group.visible) {
      return null;
    }
    const worldY = Number.isFinite(height) ? height : fighterView.overheadTop;
    screenScratch
      .set(fighterView.group.position.x, worldY, fighterView.group.position.z)
      .project(camera);
    return {
      x: canvasRect.left + (screenScratch.x + 1) * 0.5 * canvasRect.width,
      y: canvasRect.top + (1 - screenScratch.y) * 0.5 * canvasRect.height,
    };
  }

  function applyPanDelta(dx, dy) {
    const perPixel =
      (camera.top - camera.bottom) / camera.zoom / Math.max(1, canvas.clientHeight || 1);
    panRight.set(Math.sin(currentAngle), 0, -Math.cos(currentAngle));
    panForward.set(-Math.cos(currentAngle), 0, -Math.sin(currentAngle));
    pan.addScaledVector(panRight, -dx * perPixel);
    pan.addScaledVector(panForward, (dy * perPixel) / Math.sin(CAMERA_ELEVATION));
  }

  function clearHoldTimer() {
    if (holdTimer !== null) {
      view.clearTimeout(holdTimer);
      holdTimer = null;
    }
  }

  function hideHoldRing() {
    if (holdRing !== null) {
      holdRing.remove();
      holdRing = null;
    }
  }

  function showHoldRing(x, y) {
    hideHoldRing();
    const host = canvas.parentElement;
    const doc = canvas.ownerDocument;
    if (!host || !doc?.createElement) {
      return;
    }
    const rect = host.getBoundingClientRect?.() ?? null;
    const ring = doc.createElement("div");
    ring.className = "touch-hold-ring";
    ring.style.left = `${x - (rect?.left ?? 0)}px`;
    ring.style.top = `${y - (rect?.top ?? 0)}px`;
    host.appendChild(ring);
    holdRing = ring;
  }

  function markTouchHandled() {
    if (canvas.dataset) {
      canvas.dataset.lastTouchAt = String(performance.now());
    }
  }

  listen(view, "resize", resize);
  listen(canvas, "contextmenu", (event) => event.preventDefault());
  listen(canvas, "pointerdown", (event) => {
    if (event.pointerType === "touch") {
      event.preventDefault();
      const action = touchState.pointerDown(event.pointerId, event.clientX, event.clientY);
      if (action.type === "hold-start") {
        clearHoldTimer();
        showHoldRing(action.x, action.y);
        holdTimer = view.setTimeout(() => {
          holdTimer = null;
          if (disposed) {
            return;
          }
          const longAction = touchState.fireLongPress();
          if (longAction.type !== "long-press") {
            return;
          }
          hideHoldRing();
          view.navigator?.vibrate?.(15);
          markTouchHandled();
          if (typeof onRightClick === "function") {
            onRightClick(cellAt({ x: longAction.x, y: longAction.y }), event);
          }
        }, LONG_PRESS_MS);
      } else if (action.type === "pinch-start") {
        clearHoldTimer();
        hideHoldRing();
      }
      return;
    }
    if (event.button !== 1 && event.button !== 2) {
      return;
    }
    drag = {
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      button: event.button,
      moved: false,
    };
    event.preventDefault();
  });
  listen(view, "pointermove", (event) => {
    if (event.pointerType === "touch") {
      if (touchState.activeCount() === 0) {
        return;
      }
      const action = touchState.pointerMove(event.pointerId, event.clientX, event.clientY);
      if (action.type === "pan") {
        if (action.cancelHold) {
          clearHoldTimer();
          hideHoldRing();
        }
        cancelFocus();
        applyPanDelta(action.dx, action.dy);
      } else if (action.type === "pinch") {
        clearHoldTimer();
        hideHoldRing();
        cancelFocus();
        userZoom = clampZoom(userZoom * action.scale);
        applyPanDelta(action.dx, action.dy);
        updateCamera();
      }
      return;
    }
    if (drag === null) {
      return;
    }
    if (!drag.moved) {
      const movedX = Math.abs(event.clientX - drag.startX);
      const movedY = Math.abs(event.clientY - drag.startY);
      if (movedX > RIGHT_CLICK_SLOP || movedY > RIGHT_CLICK_SLOP) {
        drag.moved = true;
        cancelFocus();
      }
    }
    applyPanDelta(event.clientX - drag.x, event.clientY - drag.y);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  listen(view, "pointerup", (event) => {
    if (event.pointerType === "touch") {
      if (touchState.activeCount() === 0) {
        return;
      }
      const action = touchState.pointerUp(event.pointerId, event.clientX, event.clientY);
      if (touchState.activeCount() === 0) {
        clearHoldTimer();
        hideHoldRing();
        markTouchHandled();
      }
      if (action.type === "tap") {
        if (typeof onTap === "function") {
          onTap({ x: action.x, y: action.y }, event);
        }
      } else if (action.type === "hold-cancel") {
        clearHoldTimer();
        hideHoldRing();
        touchState.reset();
      }
      return;
    }
    if (drag !== null && drag.button === 2 && !drag.moved && typeof onRightClick === "function") {
      onRightClick(cellAt({ x: event.clientX, y: event.clientY }), event);
    }
    drag = null;
  });
  listen(view, "pointercancel", (event) => {
    if (event.pointerType === "touch") {
      if (touchState.activeCount() === 0) {
        return;
      }
      const action = touchState.pointerCancel(event.pointerId);
      if (action.type === "hold-cancel" || touchState.activeCount() === 0) {
        clearHoldTimer();
        hideHoldRing();
      }
      return;
    }
    drag = null;
  });
  listen(
    canvas,
    "wheel",
    (event) => {
      event.preventDefault();
      cancelFocus();
      const factor = Math.exp(-event.deltaY * 0.0015);
      userZoom = clampZoom(userZoom * factor);
      updateCamera();
    },
    { passive: false },
  );

  function dispose() {
    if (disposed) {
      return;
    }
    disposed = true;
    clearHoldTimer();
    hideHoldRing();
    touchState.reset();
    clear();
    removeListeners();
    for (const fighterView of fighterViews.values()) {
      fighterView.mixer?.stopAllAction();
      if (fighterView.model !== null) {
        fighterView.mixer?.uncacheRoot(fighterView.model);
      }
      for (const mesh of fighterView.skeletonMeshes) {
        mesh.skeleton.dispose();
      }
    }
    for (const resource of disposables) {
      resource.dispose();
    }
    guideGeometry.dispose();
    guideMaterial.dispose();
    guideGlowGeometry.dispose();
    guideGlowMaterial.dispose();
    for (const view of propViews.values()) {
      view.light?.dispose();
      disposeRing(view.ring);
      disposeMaterials(view.materials);
    }
    for (const geometry of flameGeometries) {
      geometry.dispose();
    }
    propViews.clear();
    sun.shadow.map?.depthTexture?.dispose();
    sun.shadow.map?.dispose();
    sun.dispose();
    threeScene.clear();
  }

  resize();
  applyCameraView(initialView ?? {});
  updateCamera();

  return {
    draw,
    cellAt,
    screenPointOf,
    rotate,
    dispose,
    getCameraView,
    getZoom,
    setCameraView,
    focusOnCell,
    focusOnCells,
    clearFocus,
    setTimeScale,
    getTimeScale,
    clear,
    animateDoorOpen,
    updateScene,
  };
}
