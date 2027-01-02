export const DIRECTIONS = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];

export const DIR_VECTORS = {
  n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0], nw: [-1, -1]
};

export const MIN_SCALE = 8;
export const MAX_SCALE = 96;

export const sameCell = (a, b) => a[0] === b[0] && a[1] === b[1];
export const hasCell = (cells, cell) => cells.some((c) => sameCell(c, cell));

export function facingOf(dx, dy) {
  const step = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  return DIRECTIONS[(step + 8) % 8];
}

const QUARTER_TURNS = { s: 0, e: 1, n: 2, w: 3 };

export function footprintOf(record, cell, footprints) {
  const turns = QUARTER_TURNS[record.facing] ?? 0;
  return (footprints[record.prop] ?? [[0, 0]]).map((offset) => {
    let [dx, dy] = offset;
    for (let turn = 0; turn < turns; turn += 1) [dx, dy] = [dy, -dx];
    return [cell[0] + dx, cell[1] + dy];
  });
}

export function entryLabel(index, slot) {
  let letters = '';
  let n = index;
  do {
    letters = String.fromCharCode(65 + (n % 26)) + letters;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return `${letters}${slot + 1}`;
}

export function toCell(view, px, py) {
  return [Math.floor((px - view.ox) / view.scale), Math.floor((py - view.oy) / view.scale)];
}

export function cellCentre(view, x, y) {
  return [view.ox + (x + 0.5) * view.scale, view.oy + (y + 0.5) * view.scale];
}

export function zoomAt(view, px, py, factor) {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale * factor));
  const ratio = scale / view.scale;
  return { scale, ox: px - (px - view.ox) * ratio, oy: py - (py - view.oy) * ratio };
}

export function fitView(width, height, columns, rows, margin = 16) {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.floor(Math.min((width - 2 * margin) / columns, (height - 2 * margin) / rows))));
  return { scale, ox: Math.round((width - columns * scale) / 2), oy: Math.round((height - rows * scale) / 2) };
}

export function centreOn(view, width, height, x, y) {
  return { scale: view.scale, ox: width / 2 - (x + 0.5) * view.scale, oy: height / 2 - (y + 0.5) * view.scale };
}

export function lineCells([x0, y0], [x1, y1]) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  if (!steps) return [[x0, y0]];
  return Array.from({ length: steps + 1 }, (_, i) => [
    Math.round(x0 + ((x1 - x0) * i) / steps),
    Math.round(y0 + ((y1 - y0) * i) / steps)
  ]);
}

export function visionCells(rows, guards, opaque, range = 5) {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const seen = new Set();
  const clear = (x0, y0, x1, y1) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2;
    for (let i = 1; i < steps; i += 1) {
      const x = Math.round(x0 + ((x1 - x0) * i) / steps);
      const y = Math.round(y0 + ((y1 - y0) * i) / steps);
      if ((x === x0 && y === y0) || (x === x1 && y === y1)) continue;
      if (opaque(rows[y]?.[x])) return false;
    }
    return true;
  };
  for (const guard of guards) {
    if (!Number.isInteger(guard.x) || !Number.isInteger(guard.y)) continue;
    const [vx, vy] = DIR_VECTORS[guard.facing] ?? DIR_VECTORS.e;
    const base = Math.atan2(vy, vx);
    for (let y = Math.max(0, guard.y - range); y <= Math.min(height - 1, guard.y + range); y += 1) {
      for (let x = Math.max(0, guard.x - range); x <= Math.min(width - 1, guard.x + range); x += 1) {
        const distance = Math.hypot(x - guard.x, y - guard.y);
        if (!distance || distance > range + 0.1) continue;
        let angle = Math.abs(Math.atan2(y - guard.y, x - guard.x) - base);
        if (angle > Math.PI) angle = 2 * Math.PI - angle;
        if (angle <= Math.PI / 3 && clear(guard.x, guard.y, x, y)) seen.add(`${x},${y}`);
      }
    }
  }
  return seen;
}
