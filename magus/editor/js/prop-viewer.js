import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { createArmorStore } from '../../src/armor-store.js';
import { loadDressedFigure } from '../../src/figure-armor.js';
import { figureGeometryCache } from '../../src/figure-merge.js';

const MODEL_BASE = '../../assets/3d/';
const ARMOR_BASE = '../../assets/armors/';
const FOV = 35;
const AUTO_ROTATE_SPEED = 0.55;
const PITCH_LIMIT = 1.15;
const DRAG_SENSITIVITY = 0.008;
const ZOOM_MIN = 0.45;
const ZOOM_MAX = 2.5;
const DEFAULT_YAW = 0.65;
const DEFAULT_PITCH = 0.35;
const DEFAULT_RADIUS = 0.866;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeBase(base) {
  if (typeof base !== 'string' || base.length === 0) return MODEL_BASE;
  return base.endsWith('/') ? base : `${base}/`;
}

function cacheKey(base, path) {
  return `${base}\u0000${path}`;
}

function modelUrl(base, path) {
  const encoded = path.split('/').map((part) => encodeURIComponent(part)).join('/');
  return `${base}${encoded}`;
}

function measureBox(scene) {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const item = new THREE.Box3();
  const vertex = new THREE.Vector3();
  const visit = (node) => {
    if (!node.visible) return;
    if (node.isSkinnedMesh && node.geometry) {
      const position = node.geometry.getAttribute('position');
      if (position && node.skeleton) {
        node.skeleton.update();
        for (let index = 0; index < position.count; index += 1) {
          node.getVertexPosition(index, vertex);
          vertex.applyMatrix4(node.matrixWorld);
          box.expandByPoint(vertex);
        }
      }
    } else if (node.isMesh && node.geometry) {
      if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
      if (node.geometry.boundingBox) {
        item.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld);
        box.union(item);
      }
    }
    for (const child of node.children) visit(child);
  };
  visit(scene);
  return box;
}

function normalizeModel(scene) {
  const box = measureBox(scene);
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  pivot.add(scene);
  root.add(pivot);
  if (box.isEmpty()) {
    root.userData.radius = DEFAULT_RADIUS;
    return root;
  }
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  pivot.position.set(-center.x, -center.y, -center.z);
  root.scale.setScalar(1 / maxDim);
  root.userData.radius = Math.max((size.length() * 0.5) / maxDim, 0.05);
  return root;
}

function disposeObject(object) {
  object.traverse((node) => {
    if (node.geometry) node.geometry.dispose();
    if (!node.material) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) material.dispose();
  });
}

function disposeSkeletons(root) {
  const skeletons = new Set();
  root.traverse((node) => {
    if (node.isSkinnedMesh && node.skeleton) skeletons.add(node.skeleton);
  });
  for (const skeleton of skeletons) skeleton.dispose();
}

function collectMaterials(root) {
  const materials = new Set();
  root.traverse((node) => {
    if (!node.material) return;
    const list = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of list) materials.add(material);
  });
  return materials;
}

function disposeOwnedMaterials(root, shared) {
  root.traverse((node) => {
    if (!node.material) return;
    const list = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of list) {
      if (!shared?.has(material)) material.dispose();
    }
  });
}

export function createPropViewer(options = {}) {
  const title = typeof options.title === 'string' && options.title.length > 0 ? options.title : 'Előnézet';
  const defaultEmptyMessage = typeof options.emptyMessage === 'string' && options.emptyMessage.length > 0
    ? options.emptyMessage
    : 'Ehhez a prophoz nincs megadott modellfájl.';
  const element = document.createElement('aside');
  element.className = 'prop-preview';

  const header = document.createElement('div');
  header.className = 'prop-preview-head';
  const heading = document.createElement('h3');
  heading.className = 'prop-preview-title';
  heading.textContent = title;
  const nameEl = document.createElement('code');
  nameEl.className = 'prop-preview-name';
  nameEl.textContent = '—';
  header.append(heading, nameEl);

  const stage = document.createElement('div');
  stage.className = 'prop-preview-stage';
  const canvas = document.createElement('canvas');
  canvas.className = 'prop-preview-canvas';
  const message = document.createElement('div');
  message.className = 'prop-preview-message';
  message.hidden = true;
  stage.append(canvas, message);

  const controls = document.createElement('div');
  controls.className = 'prop-preview-controls';
  const autoLabel = document.createElement('label');
  autoLabel.className = 'prop-preview-auto';
  const autoInput = document.createElement('input');
  autoInput.type = 'checkbox';
  autoInput.checked = true;
  autoLabel.append(autoInput, document.createTextNode('Automatikus forgatás'));
  const hint = document.createElement('span');
  hint.className = 'prop-preview-hint';
  hint.textContent = 'Húzd a képet a forgatáshoz, a kerékkel nagyíthatsz, dupla kattintásra visszaáll az alapnézet.';
  controls.append(autoLabel, hint);

  element.append(header, stage, controls);

  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x12161f, 1);
  } catch {
    renderer = null;
  }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x12161f);
  scene.add(new THREE.AmbientLight(0xffffff, 1.7));
  const directional = new THREE.DirectionalLight(0xffffff, 2.4);
  directional.position.set(3, 5, 4);
  scene.add(directional);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 100);
  const loader = new GLTFLoader();
  const modelCache = new Map();
  const controller = new AbortController();
  const signal = controller.signal;

  let armorStore = null;
  let currentRoot = null;
  let currentFigure = null;
  let currentShared = null;
  let currentModelKey = null;
  let currentRadius = DEFAULT_RADIUS;
  let requestToken = 0;
  let disposed = false;
  let autoRotate = true;
  let yaw = DEFAULT_YAW;
  let pitch = DEFAULT_PITCH;
  let zoom = 1;
  let visible = true;
  let rafId = 0;
  let lastTime = 0;
  let viewWidth = 0;
  let viewHeight = 0;
  let dragPointerId = null;
  let dragX = 0;
  let dragY = 0;

  function setMessage(text) {
    if (text) {
      message.textContent = text;
      message.hidden = false;
    } else {
      message.textContent = '';
      message.hidden = true;
    }
  }

  function clearModel() {
    if (currentRoot) {
      scene.remove(currentRoot);
      if (currentFigure === null) {
        disposeSkeletons(currentRoot);
        disposeOwnedMaterials(currentRoot, currentShared);
      }
      currentRoot = null;
    }
    currentFigure?.dispose();
    currentFigure = null;
    currentShared = null;
    currentModelKey = null;
    currentRadius = DEFAULT_RADIUS;
  }

  function isVisible() {
    return !disposed && element.isConnected && visible && !element.hidden && canvas.clientWidth > 0 && canvas.clientHeight > 0;
  }

  function syncSize() {
    if (!renderer) return false;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (width <= 0 || height <= 0) return false;
    if (width !== viewWidth || height !== viewHeight) {
      viewWidth = width;
      viewHeight = height;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    return true;
  }

  function fitDistance() {
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * (camera.aspect || 1));
    const fov = Math.min(vFov, hFov);
    return (currentRadius / Math.sin(fov / 2)) * 1.15;
  }

  function updateCamera() {
    const distance = fitDistance() * zoom;
    const cosPitch = Math.cos(pitch);
    camera.position.set(
      distance * cosPitch * Math.sin(yaw),
      distance * Math.sin(pitch),
      distance * cosPitch * Math.cos(yaw)
    );
    camera.lookAt(0, 0, 0);
  }

  function renderFrame() {
    if (!renderer) return;
    if (!syncSize()) return;
    updateCamera();
    renderer.render(scene, camera);
  }

  function scheduleFrame() {
    if (rafId || disposed || !renderer) return;
    rafId = requestAnimationFrame(tick);
  }

  function tick(now) {
    rafId = 0;
    if (disposed) return;
    if (!isVisible()) {
      lastTime = 0;
      return;
    }
    const active = autoRotate && currentRoot !== null;
    const delta = lastTime === 0 ? 0 : Math.min((now - lastTime) / 1000, 0.05);
    lastTime = active ? now : 0;
    if (active) yaw += delta * AUTO_ROTATE_SPEED;
    renderFrame();
    if (active) scheduleFrame();
  }

  function resetView() {
    yaw = DEFAULT_YAW;
    pitch = DEFAULT_PITCH;
    zoom = 1;
    scheduleFrame();
  }

  function loadModel(base, path) {
    const key = cacheKey(base, path);
    const cached = modelCache.get(key);
    if (cached) return cached;
    const promise = new Promise((resolve, reject) => {
      loader.load(modelUrl(base, path), (gltf) => resolve(gltf.scene), undefined, (err) => reject(err));
    }).catch((err) => {
      modelCache.delete(key);
      throw err;
    });
    modelCache.set(key, promise);
    return promise;
  }

  function armorPieces() {
    armorStore ??= fetch(`${ARMOR_BASE}manifest.json`)
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null)
      .then((manifest) => createArmorStore({ loader, base: ARMOR_BASE, manifest }));
    return armorStore;
  }

  async function dressed(template, { key, spec, fighter }) {
    return loadDressedFigure({
      characters: new Map([[key, template]]),
      looks: new Map([[key, spec ?? null]]),
      armors: await armorPieces()
    }, key, fighter);
  }

  function show(propName, modelPath, emptyMessage, options = {}) {
    nameEl.textContent = typeof propName === 'string' && propName.length > 0 ? propName : '—';
    const token = ++requestToken;
    if (!renderer) {
      clearModel();
      setMessage('A 3D előnézet nem jeleníthető meg (WebGL nem elérhető).');
      return;
    }
    const path = typeof modelPath === 'string' && modelPath.length > 0 ? modelPath : null;
    if (!path) {
      clearModel();
      const text = typeof emptyMessage === 'string' && emptyMessage.length > 0 ? emptyMessage : defaultEmptyMessage;
      setMessage(text);
      lastTime = 0;
      scheduleFrame();
      return;
    }
    const base = normalizeBase(options.base);
    const key = cacheKey(base, path);
    const keepView = currentRoot !== null && currentModelKey === key;
    clearModel();
    setMessage('Modell betöltése…');
    lastTime = 0;
    scheduleFrame();
    loadModel(base, path)
      .then(async (template) => {
        const figure = options.character ? await dressed(template, options.character) : null;
        if (disposed || token !== requestToken) {
          figure?.dispose();
          return;
        }
        const model = figure?.model ?? cloneSkeleton(template);
        const shared = collectMaterials(model);
        const root = normalizeModel(model);
        currentRoot = root;
        currentFigure = figure;
        currentShared = shared;
        currentModelKey = key;
        currentRadius = root.userData.radius || DEFAULT_RADIUS;
        scene.add(root);
        setMessage(null);
        if (!keepView) {
          yaw = DEFAULT_YAW;
          pitch = DEFAULT_PITCH;
          zoom = 1;
        }
        lastTime = 0;
        scheduleFrame();
      })
      .catch(() => {
        if (disposed || token !== requestToken) return;
        clearModel();
        setMessage('A modell betöltése nem sikerült.');
        lastTime = 0;
        scheduleFrame();
      });
  }

  function endDrag(event) {
    if (dragPointerId !== event.pointerId) return;
    dragPointerId = null;
    canvas.classList.remove('is-dragging');
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragPointerId = event.pointerId;
    dragX = event.clientX;
    dragY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('is-dragging');
  }, { signal });

  canvas.addEventListener('pointermove', (event) => {
    if (dragPointerId !== event.pointerId) return;
    const dx = event.clientX - dragX;
    const dy = event.clientY - dragY;
    dragX = event.clientX;
    dragY = event.clientY;
    yaw -= dx * DRAG_SENSITIVITY;
    pitch = clamp(pitch + dy * DRAG_SENSITIVITY, -PITCH_LIMIT, PITCH_LIMIT);
    scheduleFrame();
  }, { signal });

  canvas.addEventListener('pointerup', endDrag, { signal });
  canvas.addEventListener('pointercancel', endDrag, { signal });

  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const factor = Math.exp(event.deltaY * 0.0012);
    zoom = clamp(zoom * factor, ZOOM_MIN, ZOOM_MAX);
    scheduleFrame();
  }, { signal, passive: false });

  canvas.addEventListener('dblclick', resetView, { signal });

  autoInput.addEventListener('change', () => {
    autoRotate = autoInput.checked;
    lastTime = 0;
    if (autoRotate && currentRoot !== null) scheduleFrame();
  }, { signal });

  const resizeObserver = new ResizeObserver(() => {
    if (disposed) return;
    if (syncSize()) scheduleFrame();
  });
  resizeObserver.observe(stage);

  const intersectionObserver = new IntersectionObserver((entries) => {
    const entry = entries[entries.length - 1];
    if (!entry) return;
    visible = entry.isIntersecting;
    if (visible) {
      lastTime = 0;
      scheduleFrame();
    } else {
      lastTime = 0;
    }
  }, { threshold: 0.01 });
  intersectionObserver.observe(stage);

  function dispose() {
    if (disposed) return;
    disposed = true;
    requestToken += 1;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    controller.abort();
    resizeObserver.disconnect();
    intersectionObserver.disconnect();
    clearModel();
    for (const entry of modelCache.values()) {
      entry.then((root) => {
        figureGeometryCache.clear(root);
        disposeObject(root);
        disposeSkeletons(root);
      }).catch(() => {});
    }
    modelCache.clear();
    armorStore?.then((store) => store.dispose());
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
      renderer = null;
    }
  }

  return { element, show, dispose };
}
