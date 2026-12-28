import * as THREE from "three";
import { loadAssets3d } from "./assets3d.js";
import { figureSlots } from "./figure-look.js";
import { lookColorLabel } from "./look-model.js";
import { applyBowDraw, createFigureAnimator } from "./figure-animator.js";
import { createFigure } from "./figure-merge.js";
import { cloneModel } from "./scene3d-objects.js";
import { weaponAttachRotation, weaponModel } from "./weapon-models.js";
import { setFigureLight } from "./figure-light.js";
import { lightProfile } from "./scene3d-model.js";
import {
  CHARACTER_IDS,
  CHARACTER_LABELS,
  CLIP_DEFS,
  DEFAULT_FRAMES,
  LIGHT_IDS,
  LIGHT_LABELS,
  MAX_FRAMES,
  MAX_SPEED,
  MIN_FRAMES,
  MIN_SPEED,
  SHEET_IDS,
  SHEET_LABELS,
  VIEW_IDS,
  VIEW_LABELS,
  WEAPON_IDS,
  WEAPON_LABELS,
  cameraForView,
  clipDef,
  clipLabel,
  encodeLook,
  lookControls,
  parseState,
  serializeState,
  sheetCells,
  sheetGrid,
} from "./figure-viewer-model.js";

const root = document.documentElement;
const statusEl = document.getElementById("figure-viewer-status");
const statsEl = document.getElementById("figure-viewer-stats");
const controlsEl = document.getElementById("figure-viewer-controls");
const characterSelect = document.getElementById("figure-viewer-character");
const clipSelect = document.getElementById("figure-viewer-clip");
const weaponSelect = document.getElementById("figure-viewer-weapon");
const offSelect = document.getElementById("figure-viewer-off");
const lightSelect = document.getElementById("figure-viewer-light");
const viewSelect = document.getElementById("figure-viewer-view");
const zoomInput = document.getElementById("figure-viewer-zoom");
const zoomValue = document.getElementById("figure-viewer-zoom-value");
const speedInput = document.getElementById("figure-viewer-speed");
const speedValue = document.getElementById("figure-viewer-speed-value");
const pauseInput = document.getElementById("figure-viewer-pause");
const tInput = document.getElementById("figure-viewer-t");
const tValue = document.getElementById("figure-viewer-t-value");
const liveButton = document.getElementById("figure-viewer-live");
const postInput = document.getElementById("figure-viewer-post");
const sheetSelect = document.getElementById("figure-viewer-sheet");
const framesInput = document.getElementById("figure-viewer-frames");
const lookEl = document.getElementById("figure-viewer-look");
const boardEl = document.getElementById("figure-viewer-board");
const canvas = document.getElementById("figure-viewer-canvas");
const overlayEl = document.getElementById("figure-viewer-overlay");
const uiToggle = document.getElementById("figure-viewer-ui-toggle");

let state = parseState(window.location.search);
let assets = null;
let renderer = null;
let scene = null;
let sceneLights = null;
let postMesh = null;
let groundMesh = null;
let cells = [];
let layout = { width: 0, height: 0, cols: 0, rows: 0 };
let layoutKey = "";
let lastLookSignature = "";
let raf = null;
let lastFrame = 0;

function addOption(select, value, label) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = label;
  select.append(option);
}

function fillSelect(select, entries) {
  select.textContent = "";
  for (const [value, label] of entries) {
    addOption(select, value, label);
  }
}

function buildControls() {
  fillSelect(
    characterSelect,
    CHARACTER_IDS.map((id) => [id, `${CHARACTER_LABELS[id]} (${id})`]),
  );
  fillSelect(
    clipSelect,
    CLIP_DEFS.map((definition) => [
      definition.name,
      `${definition.label} (${definition.name})`,
    ]),
  );
  const weaponEntries = [["", "Nincs"], ...WEAPON_IDS.map((id) => [id, WEAPON_LABELS[id]])];
  fillSelect(weaponSelect, weaponEntries);
  fillSelect(offSelect, weaponEntries);
  fillSelect(lightSelect, LIGHT_IDS.map((id) => [id, LIGHT_LABELS[id]]));
  fillSelect(viewSelect, VIEW_IDS.map((id) => [id, VIEW_LABELS[id]]));
  fillSelect(sheetSelect, [
    ["", "Nincs"],
    ...SHEET_IDS.map((id) => [id, SHEET_LABELS[id]]),
  ]);
  characterSelect.addEventListener("change", () => {
    state.character = characterSelect.value;
    commit();
  });
  clipSelect.addEventListener("change", () => {
    state.clip = clipSelect.value;
    commit();
  });
  weaponSelect.addEventListener("change", () => {
    state.weapon = weaponSelect.value === "" ? null : weaponSelect.value;
    commit();
  });
  offSelect.addEventListener("change", () => {
    state.off = offSelect.value === "" ? null : offSelect.value;
    commit();
  });
  lightSelect.addEventListener("change", () => {
    state.light = lightSelect.value;
    commit();
  });
  viewSelect.addEventListener("change", () => {
    state.view = viewSelect.value;
    commit();
  });
  zoomInput.addEventListener("input", () => {
    const value = Number(zoomInput.value);
    if (Number.isFinite(value)) {
      state.zoom = value;
      commit();
    }
  });
  speedInput.addEventListener("input", () => {
    const value = Number(speedInput.value);
    if (Number.isFinite(value)) {
      state.speed = Math.max(MIN_SPEED, Math.min(MAX_SPEED, value));
      commit();
    }
  });
  pauseInput.addEventListener("change", () => {
    state.pause = pauseInput.checked;
    commit();
  });
  tInput.addEventListener("input", () => {
    const value = Number(tInput.value);
    if (Number.isFinite(value)) {
      state.t = Math.max(0, Math.min(1, value));
      commit();
    }
  });
  liveButton.addEventListener("click", () => {
    state.t = null;
    state.pause = false;
    commit();
  });
  postInput.addEventListener("change", () => {
    state.post = postInput.checked;
    commit();
  });
  sheetSelect.addEventListener("change", () => {
    state.sheet = sheetSelect.value === "" ? null : sheetSelect.value;
    commit();
  });
  framesInput.addEventListener("change", () => {
    const value = Number.parseInt(framesInput.value, 10);
    state.frames = Number.isFinite(value)
      ? Math.max(MIN_FRAMES, Math.min(MAX_FRAMES, value))
      : DEFAULT_FRAMES;
    commit();
  });
  uiToggle.addEventListener("click", () => {
    state.ui = !state.ui;
    commit();
  });
}

function formatFactor(value) {
  return `${Number(value.toFixed(2))}×`;
}

function syncControls() {
  controlsEl.hidden = !state.ui;
  controlsEl.classList.toggle("is-hidden", !state.ui);
  uiToggle.textContent = state.ui ? "Vezérlők elrejtése" : "Vezérlők megjelenítése";
  characterSelect.value = state.character;
  clipSelect.value = state.clip;
  weaponSelect.value = state.weapon ?? "";
  offSelect.value = state.off ?? "";
  lightSelect.value = state.light;
  viewSelect.value = state.view;
  zoomInput.value = String(state.zoom);
  zoomValue.textContent = formatFactor(state.zoom);
  speedInput.value = String(state.speed);
  speedValue.textContent = formatFactor(state.speed);
  pauseInput.checked = state.pause;
  tInput.value = String(state.t ?? 0);
  tValue.textContent =
    state.t !== null
      ? `${Math.round(state.t * 100)}%`
      : state.pause
        ? "szünet"
        : "élő";
  postInput.checked = state.post;
  sheetSelect.value = state.sheet ?? "";
  framesInput.value = String(state.frames);
  framesInput.disabled = state.sheet !== "clip";
  syncLookControls();
}

function baseMaterialColor(character, colorName) {
  const target = String(colorName).replace(/\./g, "");
  const source = assets?.characters?.get(character);
  if (source === undefined || source === null) {
    return "ffffff";
  }
  let hex = null;
  source.traverse((node) => {
    if (hex !== null || !node.isMesh || !node.material) {
      return;
    }
    const list = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of list) {
      const name = String(material?.name ?? "").replace(/\./g, "");
      if (name === target && material.color) {
        hex = material.color.getHexString();
        break;
      }
    }
  });
  return hex ?? "ffffff";
}

function syncLookControls() {
  const spec = assets?.looks?.get(state.character) ?? null;
  const signature = `${state.character}|${encodeLook(state.look)}|${spec === null ? 0 : 1}`;
  if (signature === lastLookSignature) {
    return;
  }
  lastLookSignature = signature;
  lookEl.textContent = "";
  const controls = lookControls(spec, state.look);
  if (controls.parts.length === 0 && controls.colors.length === 0) {
    const empty = document.createElement("p");
    empty.className = "figure-viewer__empty";
    empty.textContent = "Ehhez a karakterhez nincs megjelenési beállítás.";
    lookEl.append(empty);
    return;
  }
  for (const part of controls.parts) {
    const label = document.createElement("label");
    label.className = "figure-viewer__field";
    const span = document.createElement("span");
    span.textContent = part.name;
    const select = document.createElement("select");
    for (const option of part.options) {
      addOption(select, option, option);
    }
    select.disabled = part.options.length === 0;
    select.value = part.value ?? "";
    select.addEventListener("change", () => {
      state.look.parts[part.name] = select.value;
      commit();
    });
    label.append(span, select);
    lookEl.append(label);
  }
  for (const color of controls.colors) {
    const row = document.createElement("div");
    row.className = "figure-viewer__color";
    const label = document.createElement("span");
    const text = `${lookColorLabel(color)} (${color})`;
    label.textContent = text;
    const input = document.createElement("input");
    input.type = "color";
    const stored = state.look.colors[color];
    input.value = /^#[0-9a-f]{6}$/i.test(stored ?? "")
      ? stored.toLowerCase()
      : `#${baseMaterialColor(state.character, color)}`;
    input.addEventListener("change", () => {
      state.look.colors[color] = input.value.toLowerCase();
      commit();
    });
    const reset = document.createElement("button");
    reset.type = "button";
    reset.textContent = "Alap";
    reset.title = `${text} visszaállítása`;
    reset.addEventListener("click", () => {
      delete state.look.colors[color];
      commit();
    });
    row.append(label, input, reset);
    lookEl.append(row);
  }
}

function writeQuery() {
  const query = serializeState(state);
  const url = `${window.location.pathname}${query === "" ? "" : `?${query}`}`;
  if (`${window.location.pathname}${window.location.search}` !== url) {
    window.history.replaceState(null, "", url);
  }
}

function commit() {
  writeQuery();
  syncControls();
  applyState().catch((error) => {
    statusEl.textContent = error instanceof Error ? error.message : String(error);
  });
}

function ensureRenderer() {
  if (renderer !== null) {
    return true;
  }
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch {
    statusEl.textContent = "A WebGL megjelenítő nem indítható el.";
    return false;
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(lightProfile(state.light).background);
  const hemisphere = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.position.set(-7, 16, 9);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const extent = 2.4;
  sun.shadow.camera.left = -extent;
  sun.shadow.camera.right = extent;
  sun.shadow.camera.top = extent;
  sun.shadow.camera.bottom = -extent;
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 60;
  sun.shadow.bias = -0.0004;
  scene.add(hemisphere, sun, sun.target);
  const point = new THREE.PointLight(0xffb070, 2.4, 5, 2);
  point.position.set(0.8, 1.25, 0.65);
  point.visible = false;
  scene.add(point);
  sceneLights = { hemisphere, sun, point };
  groundMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 0.94, 0.06, 48),
    new THREE.MeshStandardMaterial({
      color: 0x3b3833,
      roughness: 0.94,
      metalness: 0.04,
    }),
  );
  groundMesh.position.y = -0.03;
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);
  postMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 1, 12),
    new THREE.MeshStandardMaterial({
      color: 0xffe2a8,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      roughness: 0.6,
    }),
  );
  postMesh.position.set(0.45, 0.5, 0.28);
  postMesh.visible = false;
  scene.add(postMesh);
  return true;
}

function applyLightProfile(name) {
  const lighting = lightProfile(name);
  scene.background.set(lighting.background);
  setFigureLight(scene, lighting.figure);
  sceneLights.hemisphere.color.set(lighting.hemisphereSky);
  sceneLights.hemisphere.groundColor.set(lighting.hemisphereGround);
  sceneLights.hemisphere.intensity = lighting.hemisphereIntensity;
  sceneLights.sun.color.set(lighting.sunColor);
  sceneLights.sun.intensity = lighting.sunIntensity;
  sceneLights.point.visible = name === "torchlit" || name === "night";
}

function createCell(spec) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  const label = document.createElement("div");
  label.className = "figure-viewer__label";
  overlayEl.append(label);
  return {
    spec,
    group,
    camera,
    label,
    character: spec.character,
    clip: spec.clip,
    phase: spec.phase,
    model: null,
    figure: null,
    bow: null,
    animator: null,
    rig: null,
    figureKey: "",
    poseKey: "",
    livePhase: 0,
    stats: null,
    rect: null,
  };
}

function disposeFigure(cell) {
  if (cell.animator !== null) {
    cell.animator.dispose();
    cell.animator = null;
  }
  if (cell.figure !== null) {
    cell.figure.dispose();
    cell.figure = null;
  }
  if (cell.model !== null) {
    cell.group.remove(cell.model);
    cell.model = null;
  }
  cell.bow = null;
  cell.rig = null;
  cell.figureKey = "";
  cell.poseKey = "";
  cell.stats = null;
}

function disposeCells() {
  for (const cell of cells) {
    disposeFigure(cell);
    cell.label.remove();
    scene.remove(cell.group);
  }
  cells = [];
}

function figureStats(model) {
  let triangles = 0;
  const materials = new Set();
  const visit = (node) => {
    if (!node.visible) {
      return;
    }
    if (node.isMesh && node.geometry) {
      const geometry = node.geometry;
      const count = geometry.index
        ? geometry.index.count
        : geometry.attributes?.position?.count ?? 0;
      triangles += Math.floor(count / 3);
      const list = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of list) {
        if (material) {
          materials.add(material);
        }
      }
    }
    for (const child of node.children) {
      visit(child);
    }
  };
  visit(model);
  return { triangles, materials: materials.size };
}

function attachWeapon(slots, hand, weaponId, rig) {
  if (weaponId === null) {
    return null;
  }
  const bone = hand === "r" ? slots.r : slots.l;
  if (bone === null || bone === undefined) {
    return null;
  }
  const source = rig.models.get(weaponId);
  if (source === undefined) {
    return null;
  }
  const object = cloneModel(source);
  if (object === null) {
    return null;
  }
  object.scale.setScalar(weaponModel(weaponId).scale);
  const [rx, ry, rz] = weaponAttachRotation(weaponId);
  object.rotation.set(rx, ry, rz);
  bone.add(object);
  return object;
}

function figureKeyFor(cell) {
  return [
    cell.character,
    state.weapon ?? "",
    state.off ?? "",
    encodeLook(state.look),
  ].join("|");
}

function rebuildFigure(cell, key) {
  disposeFigure(cell);
  cell.figureKey = key;
  const rig = assets.rig;
  const source = assets.characters?.get(cell.character);
  if (source === undefined) {
    return;
  }
  const figure = createFigure(
    source,
    assets.looks?.get(cell.character) ?? null,
    state.look,
  );
  const model = figure?.model ?? null;
  if (model === null) {
    return;
  }
  model.scale.setScalar(rig.scale);
  const slots = figureSlots(model);
  let bow = null;
  if (state.weapon !== null) {
    const isBow = weaponModel(state.weapon).grip === "bow";
    const object = attachWeapon(slots, isBow ? "l" : "r", state.weapon, rig);
    if (isBow) {
      bow = object;
    }
  }
  if (state.off !== null) {
    const object = attachWeapon(slots, "l", state.off, rig);
    if (state.off === "bow") {
      bow = object;
    }
  }
  cell.group.add(model);
  cell.model = model;
  cell.figure = figure;
  cell.bow = bow;
  cell.rig = rig;
  cell.stats = figureStats(model);
  cell.livePhase = 0;
  cell.animator = createFigureAnimator({
    model,
    rig,
    timeScale: 1,
    modelKey: cell.character,
  });
}

function refreshCellMeta(cell) {
  let character = cell.spec.character;
  let clip = cell.spec.clip;
  let phase = cell.spec.phase;
  if (state.sheet === null) {
    character = state.character;
    clip = state.clip;
    phase = state.t ?? null;
  } else if (state.sheet === "clip") {
    character = state.character;
    clip = state.clip;
    phase = cell.spec.phase;
  } else if (state.sheet === "characters") {
    character = cell.spec.character;
    clip = state.clip;
    phase = state.t ?? 0.5;
  } else if (state.sheet === "clips") {
    character = state.character;
    clip = cell.spec.clip;
    phase = 0.5;
  }
  if (cell.clip !== clip) {
    cell.livePhase = 0;
  }
  cell.character = character;
  cell.clip = clip;
  cell.phase = phase;
  let text;
  if (state.sheet === null) {
    text = `${CHARACTER_LABELS[cell.character]} · ${clipLabel(cell.clip)}`;
  } else if (state.sheet === "clip") {
    text = `${CHARACTER_LABELS[cell.character]} · ${clipLabel(cell.clip)} ${Math.round(cell.phase * 100)}%`;
  } else if (state.sheet === "characters") {
    text = `${CHARACTER_LABELS[cell.character]}`;
  } else {
    text = `${CHARACTER_LABELS[cell.character]} · ${clipLabel(cell.clip)}`;
  }
  cell.label.textContent = text;
  cell.label.title = text;
}

function cellFrozen(cell) {
  return state.sheet !== null || state.pause || cell.phase !== null;
}

function applyAnimatorPose(cell, pose, delta, instant) {
  if (cell.animator === null) {
    return;
  }
  const key = `${pose.clip}|${pose.mode}`;
  if (cell.poseKey !== key) {
    if (pose.mode === "loop") {
      cell.livePhase = 0;
    }
    cell.poseKey = key;
  }
  const step = pose.mode === "loop" ? delta * state.speed : delta;
  cell.animator.apply(pose, step);
  if (instant) {
    cell.animator.apply(pose, 1);
  }
  applyBowDraw(cell.bow, cell.rig.clipInfo.get(pose.clip)?.draw, pose);
}

function applyCellPose(cell) {
  if (cell.animator === null) {
    return;
  }
  if (cellFrozen(cell)) {
    const phase = cell.phase ?? cell.livePhase;
    applyAnimatorPose(cell, { clip: cell.clip, mode: "scrub", t: phase }, 0, true);
    return;
  }
  const definition = clipDef(cell.clip);
  if (definition.mode === "loop") {
    applyAnimatorPose(cell, { clip: cell.clip, mode: "loop", t: 0 }, 0, false);
  } else {
    applyAnimatorPose(
      cell,
      { clip: cell.clip, mode: "scrub", t: cell.livePhase },
      0,
      false,
    );
  }
}

function advanceCell(cell, delta) {
  if (cell.animator === null || cellFrozen(cell)) {
    return;
  }
  const duration = Math.max(0.001, cell.rig.clips.get(cell.clip)?.duration ?? 1);
  cell.livePhase = (cell.livePhase + (delta * state.speed) / duration) % 1;
  const definition = clipDef(cell.clip);
  if (definition.mode === "loop") {
    applyAnimatorPose(cell, { clip: cell.clip, mode: "loop", t: 0 }, delta, false);
  } else {
    applyAnimatorPose(
      cell,
      { clip: cell.clip, mode: "scrub", t: cell.livePhase },
      delta,
      false,
    );
  }
}

function shouldRunLive() {
  return state.sheet === null && !state.pause && state.t === null && cells.length > 0;
}

function updateLoop() {
  if (!shouldRunLive()) {
    if (raf !== null) {
      window.cancelAnimationFrame(raf);
      raf = null;
    }
    return;
  }
  if (raf === null) {
    lastFrame = performance.now();
    raf = window.requestAnimationFrame(tick);
  }
}

function tick(now) {
  raf = null;
  if (!shouldRunLive()) {
    return;
  }
  const delta = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  for (const cell of cells) {
    advanceCell(cell, delta);
  }
  renderAll();
  raf = window.requestAnimationFrame(tick);
}

function updateCellCamera(cell) {
  const rect = cell.rect ?? { w: layout.width, h: layout.height };
  const aspect = rect.w / Math.max(1, rect.h);
  const pose = cameraForView(state.view);
  const halfHeight = Math.max(pose.halfHeight, pose.halfWidth / aspect) / state.zoom;
  const halfWidth = halfHeight * aspect;
  cell.camera.left = -halfWidth;
  cell.camera.right = halfWidth;
  cell.camera.top = halfHeight;
  cell.camera.bottom = -halfHeight;
  cell.camera.near = 0.1;
  cell.camera.far = 60;
  cell.camera.updateProjectionMatrix();
  const [tx, ty, tz] = pose.target;
  const [ox, oy, oz] = pose.offset;
  cell.camera.position.set(tx + ox, ty + oy, tz + oz);
  cell.camera.up.set(0, 1, 0);
  cell.camera.lookAt(tx, ty, tz);
  cell.camera.updateMatrixWorld();
}

function updateLayout() {
  if (renderer === null) {
    return;
  }
  const grid = sheetGrid(state, cells.length);
  const width = Math.max(240, Math.round(boardEl.clientWidth || 960));
  const columns = Math.max(1, grid.columns);
  const rows = Math.max(1, grid.rows);
  const cellWidth = width / columns;
  const cellHeight = Math.round(Math.max(260, Math.min(340, cellWidth * 1.2)));
  const height = cellHeight * rows;
  boardEl.style.height = `${height}px`;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  layout = { width, height, cols: columns, rows };
  for (let index = 0; index < cells.length; index++) {
    const cell = cells[index];
    const column = index % columns;
    const row = Math.floor(index / columns);
    const rect = {
      x: column * cellWidth,
      y: row * cellHeight,
      w: cellWidth,
      h: cellHeight,
    };
    cell.rect = rect;
    cell.label.style.left = `${rect.x + 6}px`;
    cell.label.style.top = `${rect.y + 6}px`;
    cell.label.style.maxWidth = `${Math.max(48, rect.w - 12)}px`;
    updateCellCamera(cell);
  }
}

function renderAll() {
  if (renderer === null) {
    return;
  }
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, layout.width, layout.height);
  renderer.setScissor(0, 0, layout.width, layout.height);
  renderer.setClearColor(scene.background, 1);
  renderer.clear();
  if (cells.length === 0) {
    return;
  }
  renderer.setScissorTest(true);
  for (let index = 0; index < cells.length; index++) {
    for (let other = 0; other < cells.length; other++) {
      cells[other].group.visible = other === index;
    }
    const cell = cells[index];
    const rect = cell.rect;
    const glY = layout.height - (rect.y + rect.h);
    renderer.setViewport(rect.x, glY, rect.w, rect.h);
    renderer.setScissor(rect.x, glY, rect.w, rect.h);
    renderer.render(scene, cell.camera);
  }
  for (const cell of cells) {
    cell.group.visible = false;
  }
  renderer.setScissorTest(false);
}

function renderStats() {
  statsEl.textContent = "";
  const item = document.createElement("p");
  item.className = "figure-viewer__stat";
  const cell =
    cells.find((entry) => entry.character === state.character) ?? cells[0] ?? null;
  if (cell?.stats) {
    item.textContent = `${cell.stats.triangles} háromszög · ${cell.stats.materials} anyag`;
  } else {
    item.textContent = "nincs megjeleníthető figura";
  }
  statsEl.append(item);
}

function updateStatus() {
  const hasFigure = cells.some((cell) => cell.stats !== null);
  if (!hasFigure) {
    statusEl.textContent = "Nincs megjeleníthető figura.";
  } else {
    statusEl.textContent = `Betöltve: ${CHARACTER_LABELS[state.character]}.`;
  }
}

async function applyState() {
  delete root.dataset.ready;
  if (!ensureRenderer() || assets === null) {
    syncControls();
    return;
  }
  const nextLayoutKey = `${state.sheet ?? "row"}|${state.frames}`;
  if (nextLayoutKey !== layoutKey) {
    disposeCells();
    layoutKey = nextLayoutKey;
    for (const spec of sheetCells(state)) {
      cells.push(createCell(spec));
    }
  }
  for (const cell of cells) {
    refreshCellMeta(cell);
    const key = figureKeyFor(cell);
    if (cell.figureKey !== key) {
      rebuildFigure(cell, key);
    }
  }
  applyLightProfile(state.light);
  postMesh.visible = state.post;
  for (const cell of cells) {
    applyCellPose(cell);
  }
  updateLayout();
  renderStats();
  updateStatus();
  syncControls();
  renderAll();
  updateLoop();
  root.dataset.ready = "1";
}

function handleResize() {
  updateLayout();
  renderAll();
}

async function init() {
  delete root.dataset.ready;
  buildControls();
  if (!ensureRenderer()) {
    syncControls();
    return;
  }
  statusEl.textContent = "Figurák betöltése…";
  assets = await loadAssets3d();
  syncControls();
  await applyState();
  window.addEventListener("popstate", () => {
    state = parseState(window.location.search);
    lastLookSignature = "";
    syncControls();
    applyState().catch((error) => {
      statusEl.textContent = error instanceof Error ? error.message : String(error);
    });
  });
  window.addEventListener("resize", handleResize);
}

init().catch((error) => {
  statusEl.textContent = error instanceof Error ? error.message : String(error);
});
