export const FACING_VECTORS = {
  n: [0, -1],
  ne: [1, -1],
  e: [1, 0],
  se: [1, 1],
  s: [0, 1],
  sw: [-1, 1],
  w: [-1, 0],
  nw: [-1, -1],
};

const DIAGONAL = Math.SQRT1_2;

export const CAMERA_DIRECTIONS = [
  [DIAGONAL, DIAGONAL],
  [-DIAGONAL, DIAGONAL],
  [-DIAGONAL, -DIAGONAL],
  [DIAGONAL, -DIAGONAL],
];

export const CAMERA_ELEVATION = Math.atan(1 / Math.SQRT2);

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 3;

export function clampZoom(value) {
  if (!Number.isFinite(value)) {
    return 1;
  }
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value));
}

export function zoomPercent(value) {
  return Math.round(clampZoom(value) * 100);
}

export function zoomGaugeRatio(value) {
  const zoom = clampZoom(value);
  return Math.log(zoom / MIN_ZOOM) / Math.log(MAX_ZOOM / MIN_ZOOM);
}

export function easeOutCubic(tween) {
  const progress = Math.max(0, Math.min(1, tween));
  return 1 - (1 - progress) * (1 - progress) * (1 - progress);
}

export function normalizeCameraView(view) {
  const source = view ?? {};
  const rotationIndex = Number.isFinite(source.rotationIndex)
    ? Math.round(source.rotationIndex)
    : 0;
  return {
    rotationIndex: ((rotationIndex % 4) + 4) % 4,
    zoom: clampZoom(source.zoom ?? 1),
    panX: Number.isFinite(source.panX) ? source.panX : 0,
    panZ: Number.isFinite(source.panZ) ? source.panZ : 0,
  };
}

export function focusOffset(cell, width, height, view) {
  const normalized = normalizeCameraView(view);
  return {
    x: cell[0] + 0.5 - width / 2 - normalized.panX,
    z: cell[1] + 0.5 - height / 2 - normalized.panZ,
  };
}

function validCell(cell) {
  return Array.isArray(cell) && cell.length === 2 && Number.isFinite(cell[0]) && Number.isFinite(cell[1]);
}

export function cellBounds(cells) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const cell of Array.isArray(cells) ? cells : []) {
    if (!validCell(cell)) {
      continue;
    }
    minX = Math.min(minX, cell[0]);
    minY = Math.min(minY, cell[1]);
    maxX = Math.max(maxX, cell[0]);
    maxY = Math.max(maxY, cell[1]);
  }
  if (minX === Infinity) {
    return null;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    center: [(minX + maxX + 1) / 2 - 0.5, (minY + maxY + 1) / 2 - 0.5],
  };
}

export function framingZoom(bounds, options = {}) {
  if (bounds === null || bounds === undefined) {
    return 1;
  }
  const halfHeight = Number.isFinite(options.halfHeight) ? options.halfHeight : 10;
  const aspect =
    Number.isFinite(options.aspect) && options.aspect > 0 ? options.aspect : 1;
  const fraction = Math.max(0.1, Math.min(1, options.fraction ?? 1));
  const padding = Math.max(0, options.paddingCells ?? 0);
  const ranged = options.isRanged === true ? 2 : 0;
  const span = Math.hypot(bounds.width, bounds.height) + padding * 2 + ranged;
  const usable = Math.min(halfHeight * 2, halfHeight * 2 * aspect) * fraction;
  return clampZoom(usable / Math.max(1, span));
}

export function cellToWorld(cell, target = {}) {
  target.x = cell[0] + 0.5;
  target.z = cell[1] + 0.5;
  return target;
}

export function worldToCell(point, width, height) {
  const x = Math.floor(point.x);
  const z = Math.floor(point.z);
  if (x < 0 || z < 0 || x >= width || z >= height) {
    return null;
  }
  return [x, z];
}

export function facingYaw(direction) {
  if (!Object.hasOwn(FACING_VECTORS, direction)) {
    return 0;
  }
  const vector = FACING_VECTORS[direction];
  return Math.atan2(vector[0], vector[1]);
}

export function rotateStep(step, delta) {
  return (((step + delta) % 4) + 4) % 4;
}

export function cameraOffset(step, distance) {
  const direction = CAMERA_DIRECTIONS[step];
  const horizontal = distance * Math.cos(CAMERA_ELEVATION);
  return {
    x: direction[0] * horizontal,
    y: distance * Math.sin(CAMERA_ELEVATION),
    z: direction[1] * horizontal,
  };
}

export function occludingWallsAlong(walls, targets, directionX, directionZ, out = new Set()) {
  out.clear();
  for (const wall of walls) {
    for (const target of targets) {
      const offsetX = wall[0] - target[0];
      const offsetZ = wall[1] - target[1];
      const projection = offsetX * directionX + offsetZ * directionZ;
      const perpendicular = offsetX * directionZ - offsetZ * directionX;
      if (projection > 0 && projection <= 2.5 && Math.abs(perpendicular) <= 0.75) {
        out.add(`${wall[0]},${wall[1]}`);
        break;
      }
    }
  }
  return out;
}

export function occludingWalls(walls, targets, step, out = new Set()) {
  const [directionX, directionZ] = CAMERA_DIRECTIONS[step];
  return occludingWallsAlong(walls, targets, directionX, directionZ, out);
}
