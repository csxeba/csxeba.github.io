import { KINDS, HIT_ORDER } from './kinds/index.js';
import { TILES, sizeOf } from './tiles.js';
import { DIR_VECTORS, cellCentre, entryLabel, footprintOf, visionCells } from './geometry.js';
import { cellsOf, findRecord, records } from './model.js';

const AREA_KINDS = new Set(['exit', 'door', 'secret_wall', 'trap', 'trigger', 'hazard', 'heat_source']);
const MARK_ORDER = [...HIT_ORDER].reverse();
const SEVERITY_COLOR = { error: '#ff6b6b', warning: '#f0b64a', info: '#7fc4ff' };

function rect(g, view, x, y, inset = 0) {
  return [view.ox + x * view.scale + inset, view.oy + y * view.scale + inset, view.scale - 2 * inset, view.scale - 2 * inset];
}

function label(g, text, x, y, size, color = '#fff') {
  g.font = `600 ${size}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(8, 10, 16, 0.85)';
  g.strokeText(text, x, y);
  g.fillStyle = color;
  g.fillText(text, x, y);
}

function fitted(g, text, width, size) {
  g.font = `600 ${size}px system-ui, sans-serif`;
  if (g.measureText(text).width <= width) return text;
  let end = text.length;
  while (end > 1 && g.measureText(`${text.slice(0, end)}…`).width > width) end -= 1;
  return `${text.slice(0, end)}…`;
}

function drawTiles(g, view, scene) {
  const { width, height } = sizeOf(scene);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const tile = TILES[scene.map[y][x]];
      g.fillStyle = tile?.color ?? '#5a1a1a';
      g.fillRect(...rect(g, view, x, y, 0));
      g.strokeStyle = 'rgba(255, 255, 255, 0.07)';
      g.lineWidth = 1;
      g.strokeRect(...rect(g, view, x, y, 0.5));
      if (view.scale >= 18 && !'#.'.includes(scene.map[y][x])) label(g, scene.map[y][x], ...cellCentre(view, x, y), view.scale * 0.36, '#cfd5e1');
    }
  }
}

function drawShadows(g, view, scene) {
  g.fillStyle = 'rgba(0, 0, 0, 0.45)';
  for (const [x, y] of scene.shadow_cells ?? []) g.fillRect(...rect(g, view, x, y, view.scale * 0.12));
}

function drawSanctuaries(g, view, scene) {
  for (const [x, y] of scene.sanctuaries ?? []) {
    g.fillStyle = 'rgba(245, 214, 123, 0.22)';
    g.strokeStyle = 'rgba(245, 214, 123, 0.85)';
    g.lineWidth = 1.5;
    g.fillRect(...rect(g, view, x, y, 2));
    g.strokeRect(...rect(g, view, x, y, 2.5));
  }
}

function drawArea(g, view, spec, cells, selected) {
  g.fillStyle = `${spec.color}${selected ? '66' : '38'}`;
  g.strokeStyle = spec.color;
  g.lineWidth = selected ? 2.5 : 1;
  for (const [x, y] of cells) {
    g.fillRect(...rect(g, view, x, y, 1.5));
    g.strokeRect(...rect(g, view, x, y, 2));
  }
  if (cells.length && view.scale >= 14) label(g, spec.glyph, ...cellCentre(view, ...cells[0]), view.scale * 0.42);
}

function drawMarker(g, view, spec, x, y, glyph, offset = 0) {
  const [cx, cy] = cellCentre(view, x, y);
  const radius = view.scale * (spec.actor ? 0.38 : 0.3);
  g.beginPath();
  if (spec.actor) g.arc(cx + offset, cy, radius, 0, 2 * Math.PI);
  else g.roundRect(cx - radius + offset, cy - radius, 2 * radius, 2 * radius, radius * 0.35);
  g.fillStyle = spec.color;
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  g.stroke();
  if (view.scale >= 12) label(g, glyph, cx + offset, cy, view.scale * 0.4);
}

function drawFacing(g, view, x, y, facing) {
  const [dx, dy] = DIR_VECTORS[facing] ?? [0, 1];
  const [cx, cy] = cellCentre(view, x, y);
  const length = Math.hypot(dx, dy);
  const ux = dx / length;
  const uy = dy / length;
  const tip = view.scale * 0.56;
  const base = view.scale * 0.36;
  g.beginPath();
  g.moveTo(cx + ux * tip, cy + uy * tip);
  g.lineTo(cx + ux * base - uy * view.scale * 0.14, cy + uy * base + ux * view.scale * 0.14);
  g.lineTo(cx + ux * base + uy * view.scale * 0.14, cy + uy * base - ux * view.scale * 0.14);
  g.closePath();
  g.fillStyle = '#fff';
  g.fill();
}

function drawFootprint(g, view, cells, color) {
  if (cells.length < 2) return;
  g.globalAlpha = 0.45;
  drawCells(g, view, cells, color);
  g.globalAlpha = 1;
}

export function handleOf(view, record, kind) {
  const [cell] = cellsOf(kind, record);
  const [dx, dy] = DIR_VECTORS[record.facing] ?? [0, 1];
  const [cx, cy] = cellCentre(view, ...cell);
  const length = Math.hypot(dx, dy);
  return [cx + (dx / length) * view.scale * 0.95, cy + (dy / length) * view.scale * 0.95];
}

function drawPatrol(g, view, points, selected) {
  if (!points.length) return;
  g.beginPath();
  points.forEach(([x, y], i) => {
    const [cx, cy] = cellCentre(view, x, y);
    if (i) g.lineTo(cx, cy);
    else g.moveTo(cx, cy);
  });
  if (points.length > 2) g.closePath();
  g.setLineDash([6, 4]);
  g.lineWidth = selected ? 2.5 : 1.2;
  g.strokeStyle = selected ? '#ffb0b0' : 'rgba(255, 140, 140, 0.5)';
  g.stroke();
  g.setLineDash([]);
  if (!selected) return;
  points.forEach(([x, y], i) => {
    const [cx, cy] = cellCentre(view, x, y);
    g.beginPath();
    g.arc(cx - view.scale * 0.28, cy - view.scale * 0.28, Math.max(6, view.scale * 0.17), 0, 2 * Math.PI);
    g.fillStyle = '#b53b3b';
    g.fill();
    label(g, String(i + 1), cx - view.scale * 0.28, cy - view.scale * 0.28, Math.max(8, view.scale * 0.22));
  });
}

export function drawScene(g, { width, height, view, scene, selected = null, issues = new Map(), names = () => '', showFov = false, mode = null, draft = null, footprints = {} }) {
  g.clearRect(0, 0, width, height);
  drawTiles(g, view, scene);
  drawShadows(g, view, scene);
  drawSanctuaries(g, view, scene);
  if (showFov) {
    g.fillStyle = 'rgba(255, 190, 90, 0.16)';
    for (const key of visionCells(scene.map, scene.guards ?? [], (ch) => TILES[ch]?.opaque)) {
      const [x, y] = key.split(',').map(Number);
      g.fillRect(...rect(g, view, x, y, 1));
    }
  }
  const isSelected = (kind, key) => selected?.kind === kind && selected.key === key;
  const entryOrder = new Map(records(scene, 'entry_point').map(([key], index) => [key, index]));
  for (const kind of MARK_ORDER) {
    const spec = KINDS[kind];
    for (const [key, record] of records(scene, kind)) {
      const cells = cellsOf(kind, record);
      if (record.prop && cells.length) drawFootprint(g, view, footprintOf(record, cells[0], footprints), spec.color);
      const chosen = isSelected(kind, key);
      if (AREA_KINDS.has(kind)) {
        drawArea(g, view, spec, cells, chosen);
        continue;
      }
      cells.forEach(([x, y], i) => {
        const glyph = kind === 'entry_point' ? entryLabel(entryOrder.get(key), i) : spec.glyph;
        drawMarker(g, view, spec, x, y, glyph);
        if (spec.actor || (record.prop && record.facing)) drawFacing(g, view, x, y, record.facing);
        if (kind === 'entry_point' && view.scale >= 26) drawFacing(g, view, x, y, (record.slots ?? [])[i]?.facing ?? record.join_slots?.[i - (record.slots?.length ?? 0)]?.facing);
      });
      if (spec.actor && view.scale >= 30 && cells.length) {
        const [cx, cy] = cellCentre(view, ...cells[0]);
        const size = Math.min(11, view.scale * 0.26);
        label(g, fitted(g, String(names(kind, key, record)), view.scale * 1.15, size), cx, cy + view.scale * 0.55, size, '#f5e9c8');
      }
    }
  }
  for (const [key, guard] of records(scene, 'guard')) {
    if (guard.patrol) drawPatrol(g, view, guard.patrol.map((p) => [p.x, p.y]), isSelected('guard', key));
  }
  if (draft?.length) drawPatrol(g, view, draft, true);
  for (const [id, entry] of issues) {
    const [kind, ...rest] = id.split(':');
    const record = findRecord(scene, kind, rest.join(':'));
    const cell = record && cellsOf(kind, record)[0];
    if (!cell) continue;
    const [x, y, w] = rect(g, view, ...cell, 0);
    g.beginPath();
    g.arc(x + w - view.scale * 0.14, y + view.scale * 0.14, Math.max(3, view.scale * 0.13), 0, 2 * Math.PI);
    g.fillStyle = SEVERITY_COLOR[entry.severity];
    g.fill();
  }
  if (selected) {
    const record = findRecord(scene, selected.kind, selected.key);
    if (record) {
      g.strokeStyle = '#f5d67b';
      g.lineWidth = 2.5;
      const cells = cellsOf(selected.kind, record);
      for (const [x, y] of cells) g.strokeRect(...rect(g, view, x, y, 0.5));
      if (KINDS[selected.kind].actor && cells.length && !mode) {
        const [hx, hy] = handleOf(view, record, selected.kind);
        g.beginPath();
        g.arc(hx, hy, Math.max(5, view.scale * 0.14), 0, 2 * Math.PI);
        g.fillStyle = '#f5d67b';
        g.fill();
        g.lineWidth = 1.5;
        g.strokeStyle = '#1a1406';
        g.stroke();
      }
    }
  }
}

export function drawCells(g, view, cells, color) {
  g.fillStyle = color;
  for (const cell of cells) g.fillRect(...rect(g, view, cell[0], cell[1], 2));
}

