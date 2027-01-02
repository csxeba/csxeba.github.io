import { el, makeField } from '../../dom.js';
import { drawScene } from './canvas.js';
import { fitView, toCell } from './geometry.js';
import { inside, sizeOf } from './tiles.js';

let pending = null;
let mounted = null;

export function finishPick(cell) {
  const request = pending;
  if (!request) return;
  pending = null;
  request.close?.();
  request.resolve(cell);
  mounted?.refresh();
}

export const pickingInView = () => Boolean(pending?.inView);

export function registerMap(handle) {
  mounted = handle;
  if (pending?.inView && handle.sceneId() !== pending.scene) finishPick(null);
  return () => {
    if (mounted === handle) mounted = null;
    queueMicrotask(() => {
      if (!mounted && pending?.inView) finishPick(null);
    });
  };
}

export function installPickCell(ctx) {
  ctx.pickCell = ({ scene = null } = {}) => new Promise((resolve) => {
    finishPick(null);
    if (mounted && (!scene || mounted.sceneId() === scene) && !document.querySelector('dialog[open]')) {
      pending = { resolve, inView: true, scene: mounted.sceneId() };
      mounted.refresh();
    } else {
      pickInSheet(ctx, scene, resolve);
    }
  });
}

function pickInSheet(ctx, sceneId, resolve) {
  const scenes = ctx.store.state.scenes;
  const ids = Object.keys(scenes);
  if (!ids.length) {
    ctx.toast('Ebben a küldetésben nincs pálya.', 'err');
    resolve(null);
    return;
  }
  let current = scenes[sceneId] ? sceneId : ids[0];
  const body = el('div', { className: 'map-pick' });
  body.append(el('p', { className: 'map-pick-hint' }, 'Kattints egy mezőre. Az Esc billentyű megszakítja a kijelölést.'));
  if (!scenes[sceneId]) {
    const select = el('select');
    for (const id of ids) select.append(el('option', { value: id }, scenes[id].name || id));
    select.addEventListener('change', () => {
      current = select.value;
      paint();
    });
    body.append(makeField('Jelenet', select));
  }
  const canvas = el('canvas', { className: 'map-pick-canvas', width: '640', height: '460', role: 'img', 'aria-label': 'Mező kijelölése a pályán' });
  const status = el('p', { className: 'map-pick-status', 'aria-live': 'polite' });
  body.append(canvas, status);
  const viewNow = () => {
    const { width, height } = sizeOf(scenes[current]);
    return fitView(canvas.width, canvas.height, width, height, 8);
  };
  const paint = () => drawScene(canvas.getContext('2d'), { width: canvas.width, height: canvas.height, view: viewNow(), scene: scenes[current] });
  const cellAt = (event) => {
    const box = canvas.getBoundingClientRect();
    return toCell(viewNow(), ((event.clientX - box.left) * canvas.width) / box.width, ((event.clientY - box.top) * canvas.height) / box.height);
  };
  canvas.addEventListener('pointermove', (event) => {
    const cell = cellAt(event);
    status.textContent = inside(scenes[current], ...cell) ? `Mező: ${cell[0]}, ${cell[1]}` : '';
  });
  canvas.addEventListener('click', (event) => {
    const cell = cellAt(event);
    if (inside(scenes[current], ...cell)) finishPick(cell);
  });
  const sheet = ctx.sheet({ title: 'Kijelölés a pályán', body });
  const request = { resolve, inView: false, close: () => sheet.close() };
  pending = request;
  body.closest('dialog')?.addEventListener('close', () => {
    if (pending === request) finishPick(null);
  });
  paint();
}
