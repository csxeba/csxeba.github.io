import { el } from '../../dom.js';
import { drawCells, drawScene, handleOf } from './canvas.js';
import { centreOn, facingOf, fitView, hasCell, lineCells, toCell, cellCentre, zoomAt } from './geometry.js';
import { inside, sizeOf } from './tiles.js';
import { KINDS } from './kinds/index.js';
import { cellsOf, findRecord, hitTest, moveProblem } from './model.js';

const FORM_CONTROL = 'input, select, textarea, [contenteditable="true"], [role="combobox"]';

export function createStage(host) {
  const node = el('div', { className: 'map-stage', 'data-key': 'stage' });
  const canvas = el('canvas', { className: 'map-canvas', tabindex: '0', role: 'img', 'aria-label': 'Pályarajz. Nyilakkal mozgathatod, Delete gombbal törölheted a kijelölt elemet.' });
  const banner = el('div', { className: 'map-banner', role: 'status', hidden: '' });
  const status = el('div', { className: 'map-status' });
  node.append(canvas, banner, status);
  const g = canvas.getContext('2d');
  const abort = new AbortController();
  const { signal } = abort;
  let size = { width: 0, height: 0 };
  let frame = 0;
  let drag = null;
  let hover = null;

  const state = () => host.sceneState();

  function view() {
    const current = state();
    if (!current.view && size.width) {
      const { width, height } = sizeOf(host.scene());
      current.view = fitView(size.width, size.height, width, height);
    }
    return current.view ?? { scale: 32, ox: 0, oy: 0 };
  }

  function paint() {
    frame = 0;
    const scene = host.scene();
    if (!scene || !size.width) return;
    const ratio = window.devicePixelRatio || 1;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    const current = state();
    const v = view();
    let shown = scene;
    if (drag?.type === 'facing' && drag.facing) {
      const list = KINDS[drag.kind].list;
      const turned = findRecord(scene, drag.kind, drag.key);
      shown = { ...scene, [list]: scene[list].map((record) => (record === turned ? { ...record, facing: drag.facing } : record)) };
    }
    drawScene(g, {
      width: size.width,
      height: size.height,
      view: v,
      scene: shown,
      selected: current.selected,
      issues: host.issues(),
      names: host.name,
      footprints: host.footprints(),
      showFov: host.showFov(),
      mode: current.mode,
      draft: current.mode?.type === 'patrol' ? current.mode.draft : null
    });
    if (current.mode?.type === 'cells' && current.mode.target.kind === 'scene') {
      drawCells(g, v, scene[current.mode.target.field] ?? [], 'rgba(127, 196, 255, 0.35)');
    }
    if (drag?.type === 'paint') drawCells(g, v, drag.cells, 'rgba(245, 214, 123, 0.55)');
    if (drag?.type === 'cells') drawCells(g, v, drag.cells, drag.on ? 'rgba(155, 230, 168, 0.5)' : 'rgba(240, 120, 120, 0.5)');
    if (drag?.type === 'move' && drag.moved) {
      const record = findRecord(scene, drag.kind, drag.key);
      if (record) {
        const cells = cellsOf(drag.kind, record);
        const moving = (drag.slot === null ? cells : [cells[drag.slot]]).map(([x, y]) => [x + drag.dx, y + drag.dy]);
        drawCells(g, v, moving, moveProblem(scene, drag.kind, drag.key, drag.dx, drag.dy, drag.slot) ? 'rgba(240, 100, 100, 0.6)' : 'rgba(155, 230, 168, 0.6)');
      }
    }
    if (drag?.type === 'patrolPoint') drawCells(g, v, [drag.cell], 'rgba(255, 176, 176, 0.6)');
    if (hover && inside(scene, ...hover)) {
      g.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      g.lineWidth = 1;
      g.strokeRect(v.ox + hover[0] * v.scale + 0.5, v.oy + hover[1] * v.scale + 0.5, v.scale - 1, v.scale - 1);
    }
  }

  function draw() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function showBanner(text, onCancel = null) {
    banner.hidden = !text;
    banner.replaceChildren();
    if (!text) return;
    banner.append(el('span', {}, text));
    if (onCancel) {
      const cancel = el('button', { type: 'button', className: 'btn btn-sm' }, 'Mégse (Esc)');
      cancel.addEventListener('click', onCancel);
      banner.append(cancel);
    }
  }

  function resize() {
    const width = node.clientWidth;
    const height = node.clientHeight;
    if (!width || !height) return;
    size = { width, height };
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    paint();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(node);

  const at = (event) => {
    const box = canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };

  function handleHit(px, py) {
    const current = state();
    const selected = current.selected;
    if (!selected || current.mode || !KINDS[selected.kind].actor) return false;
    const record = findRecord(host.scene(), selected.kind, selected.key);
    if (!record) return false;
    const [hx, hy] = handleOf(view(), record, selected.kind);
    return Math.hypot(px - hx, py - hy) <= Math.max(8, view().scale * 0.2);
  }

  function slotAt(kind, key, cell) {
    if (KINDS[kind].shape !== 'slots') return null;
    const cells = cellsOf(kind, findRecord(host.scene(), kind, key));
    const index = cells.findIndex((c) => c[0] === cell[0] && c[1] === cell[1]);
    return index < 0 ? null : index;
  }

  function begin(event) {
    const [px, py] = at(event);
    const cell = toCell(view(), px, py);
    const scene = host.scene();
    const current = state();
    canvas.focus({ preventScroll: true });
    if (event.button === 1) return { type: 'pan', px, py };
    if (event.button !== 0 && event.button !== 2) return null;
    const picking = host.picking();
    if (picking) {
      if (event.button === 0 && inside(scene, ...cell)) host.picked(cell);
      return null;
    }
    if (event.button === 2) {
      if (host.tool().startsWith('paint:')) return { type: 'paint', ch: '.', cells: inside(scene, ...cell) ? [cell] : [], last: cell };
      if (inside(scene, ...cell)) host.selectCell(cell, hitTest(scene, ...cell));
      return null;
    }
    if (handleHit(px, py)) return { type: 'facing', ...current.selected };
    if (current.mode?.type === 'patrol') {
      const record = findRecord(scene, 'guard', current.selected.key);
      const points = record?.patrol?.map((p) => [p.x, p.y]) ?? current.mode.draft;
      const index = points.findIndex((p) => p[0] === cell[0] && p[1] === cell[1]);
      if (index >= 0 && record?.patrol) return { type: 'patrolPoint', index, cell, from: points[index] };
      if (inside(scene, ...cell)) host.addPatrolPoint(cell);
      return null;
    }
    if (current.mode?.type === 'cells') {
      if (!inside(scene, ...cell)) return null;
      const on = !hasCell(host.modeCells(), cell);
      return { type: 'cells', on, cells: [cell], last: cell };
    }
    const tool = host.tool();
    if (tool.startsWith('paint:')) return { type: 'paint', ch: tool.slice(6), cells: inside(scene, ...cell) ? [cell] : [], last: cell };
    if (tool.startsWith('place:')) {
      if (inside(scene, ...cell)) host.place(tool.slice(6), cell);
      return null;
    }
    const hits = inside(scene, ...cell) ? hitTest(scene, ...cell) : [];
    if (!hits.length) {
      host.selectCell(cell, []);
      return { type: 'pan', px, py };
    }
    const kept = hits.find((h) => h.kind === current.selected?.kind && h.key === current.selected.key);
    host.selectCell(cell, hits);
    const target = kept ?? hits[0];
    if (kept) host.select(kept);
    return { type: 'move', kind: target.kind, key: target.key, slot: slotAt(target.kind, target.key, cell), start: cell, dx: 0, dy: 0, moved: false };
  }

  function extend(list, from, to) {
    for (const cell of lineCells(from, to)) {
      if (inside(host.scene(), ...cell) && !hasCell(list, cell)) list.push(cell);
    }
  }

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    drag = begin(event);
    if (drag) canvas.setPointerCapture(event.pointerId);
    draw();
  }, { signal });

  canvas.addEventListener('pointermove', (event) => {
    const [px, py] = at(event);
    const cell = toCell(view(), px, py);
    const changed = !hover || hover[0] !== cell[0] || hover[1] !== cell[1];
    hover = cell;
    if (changed) status.textContent = host.describe(cell);
    if (!drag) {
      if (changed) draw();
      return;
    }
    if (drag.type === 'pan') {
      const v = view();
      state().view = { scale: v.scale, ox: v.ox + px - drag.px, oy: v.oy + py - drag.py };
      drag.px = px;
      drag.py = py;
    } else if (drag.type === 'paint' || drag.type === 'cells') {
      extend(drag.cells, drag.last, cell);
      drag.last = cell;
    } else if (drag.type === 'move') {
      drag.dx = cell[0] - drag.start[0];
      drag.dy = cell[1] - drag.start[1];
      drag.moved ||= Boolean(drag.dx || drag.dy);
    } else if (drag.type === 'patrolPoint') {
      drag.cell = cell;
    } else if (drag.type === 'facing') {
      const record = findRecord(host.scene(), drag.kind, drag.key);
      const [origin] = record ? cellsOf(drag.kind, record) : [];
      if (origin) {
        const [cx, cy] = cellCentre(view(), ...origin);
        drag.facing = facingOf(px - cx, py - cy);
      }
    }
    draw();
  }, { signal });

  function finish(event) {
    const done = drag;
    drag = null;
    if (!done) return;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    if (event.type === 'pointerup') {
      if (done.type === 'paint' && done.cells.length) host.paint(done.ch, done.cells);
      if (done.type === 'cells') host.toggleCells(done.cells, done.on);
      if (done.type === 'move' && (done.dx || done.dy)) host.move(done, done.dx, done.dy, done.slot, done.start);
      if (done.type === 'patrolPoint' && (done.cell[0] !== done.from[0] || done.cell[1] !== done.from[1])) host.movePatrolPoint(done.index, done.cell, done.from);
      if (done.type === 'facing' && done.facing) host.face(done, done.facing);
    }
    draw();
  }

  canvas.addEventListener('pointerup', finish, { signal });
  canvas.addEventListener('pointercancel', finish, { signal });
  canvas.addEventListener('pointerleave', () => {
    if (drag) return;
    hover = null;
    status.textContent = '';
    draw();
  }, { signal });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    state().view = zoomAt(view(), ...at(event), event.deltaY < 0 ? 1.15 : 1 / 1.15);
    draw();
  }, { signal, passive: false });

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    if (document.querySelector('dialog[open]')) return;
    if (event.target instanceof Element && event.target.closest(FORM_CONTROL)) return;
    if (event.key === 'Escape') {
      if (drag) drag = null;
      else host.escape();
      draw();
      return;
    }
    if (event.target instanceof Element && event.target.closest('button, summary, [role="tab"]') && event.key !== 'Delete') return;
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const selected = state().selected;
    if (event.key === 'Delete' && selected) {
      event.preventDefault();
      host.remove(selected);
    } else if (arrows[event.key] && selected) {
      event.preventDefault();
      host.move(selected, ...arrows[event.key], null);
    }
  }, { signal });

  return {
    element: node,
    draw,
    banner: showBanner,
    fit() {
      state().view = null;
      draw();
    },
    zoom(factor) {
      state().view = zoomAt(view(), size.width / 2, size.height / 2, factor);
      draw();
    },
    centre(cell) {
      if (!size.width) resize();
      if (!cell || !size.width) return;
      state().view = centreOn(view(), size.width, size.height, ...cell);
      draw();
    },
    paintNow: paint,
    destroy() {
      abort.abort();
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    }
  };
}

