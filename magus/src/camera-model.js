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


export const SAFE_TOP_SELECTORS = Object.freeze([
  ".scene-topbar",
  ".initiative-track",
  ".mission-guide",
]);

export function safeAreaOffset(insets) {
  const source = insets !== null && typeof insets === "object" ? insets : {};
  const value = (key) => (Number.isFinite(source[key]) ? Math.max(0, source[key]) : 0);
  const top = value("top");
  const bottom = value("bottom");
  const left = value("left");
  const right = value("right");
  return {
    x: (right - left) / 2,
    y: (bottom - top) / 2,
  };
}

function validRect(rect) {
  return (
    rect !== null &&
    typeof rect === "object" &&
    Number.isFinite(rect.top) &&
    Number.isFinite(rect.bottom) &&
    Number.isFinite(rect.width) &&
    Number.isFinite(rect.height) &&
    rect.width > 0 &&
    rect.height > 0
  );
}

export function safeAreaInsets({ topRects, bottomRect, canvasTop, canvasHeight, viewHeight }) {
  let topEdge = null;
  for (const rect of Array.isArray(topRects) ? topRects : []) {
    if (validRect(rect)) {
      topEdge = topEdge === null ? rect.bottom : Math.max(topEdge, rect.bottom);
    }
  }
  const top =
    topEdge === null || !Number.isFinite(canvasTop)
      ? 0
      : Math.max(0, Math.min(viewHeight * 0.35, topEdge - canvasTop));
  const bottom =
    !validRect(bottomRect) || !Number.isFinite(canvasTop) || !Number.isFinite(canvasHeight)
      ? 0
      : Math.max(0, Math.min(viewHeight * 0.55, canvasTop + canvasHeight - bottomRect.top));
  return { top, bottom };
}

export function safeAreaFrame({
  width,
  height,
  aspect,
  viewWidth,
  viewHeight,
  top,
  bottom,
  targetHeight = 0,
}) {
  const sceneWidth = Number.isFinite(width) ? width : 0;
  const sceneHeight = Number.isFinite(height) ? height : 0;
  const viewW = Number.isFinite(viewWidth) && viewWidth > 0 ? viewWidth : 1;
  const viewH = Number.isFinite(viewHeight) && viewHeight > 0 ? viewHeight : 1;
  const ratio =
    Number.isFinite(aspect) && aspect > 0 ? aspect : Math.max(1e-6, viewW / viewH);
  const insetTop = Number.isFinite(top) ? Math.max(0, top) : 0;
  const insetBottom = Number.isFinite(bottom) ? Math.max(0, bottom) : 0;
  const span = sceneWidth + sceneHeight;
  const spread = (span / (2 * Math.SQRT2)) * 1.12;
  const base = Math.max(
    spread * Math.sin(CAMERA_ELEVATION) + 2.2,
    spread / Math.max(1e-6, ratio),
  );
  const groundHalf = span / (2 * Math.sqrt(6));
  const safeHeight = Math.max(1, viewH - insetTop - insetBottom);
  const halfHeight = Math.max(base, (groundHalf * viewH) / safeHeight);
  const heightShift =
    (Number.isFinite(targetHeight) ? targetHeight : 0) / Math.sqrt(6) * (viewH / halfHeight);
  return {
    halfHeight,
    offset: {
      x: 0,
      y: (insetBottom - insetTop) / 2 + heightShift,
    },
  };
}

export function focusOffset(cell, width, height, view) {
  const normalized = normalizeCameraView(view);
  return {
    x: cell[0] + 0.5 - width / 2 - normalized.panX,
    z: cell[1] + 0.5 - height / 2 - normalized.panZ,
  };
}

export function clampPan(panX, panZ, width, height, focusX = 0, focusZ = 0) {
  const x = Number.isFinite(panX) ? panX : 0;
  const z = Number.isFinite(panZ) ? panZ : 0;
  const w = Number.isFinite(width) && width > 0 ? width : 0;
  const h = Number.isFinite(height) && height > 0 ? height : 0;
  const fx = Number.isFinite(focusX) ? focusX : 0;
  const fz = Number.isFinite(focusZ) ? focusZ : 0;
  const minX = Math.max(-w / 2, -w / 2 - fx);
  const maxX = Math.max(minX, Math.min(w / 2, w / 2 - fx));
  const minZ = Math.max(-h / 2, -h / 2 - fz);
  const maxZ = Math.max(minZ, Math.min(h / 2, h / 2 - fz));
  return {
    x: Math.max(minX, Math.min(maxX, x)),
    z: Math.max(minZ, Math.min(maxZ, z)),
  };
}

function validCell(cell) {
  return Array.isArray(cell) && cell.length === 2 && Number.isFinite(cell[0]) && Number.isFinite(cell[1]);
}

export function centerPanTarget(cell, width, height) {
  if (!validCell(cell)) {
    return null;
  }
  return clampPan(cell[0] + 0.5 - width / 2, cell[1] + 0.5 - height / 2, width, height);
}

export function createPanAnimation() {
  let tween = null;
  return {
    start(fromX, fromZ, toX, toZ, now, durationMs) {
      if (!Number.isFinite(fromX) || !Number.isFinite(fromZ) || !Number.isFinite(toX) || !Number.isFinite(toZ) || !Number.isFinite(now)) {
        return;
      }
      tween = {
        fromX,
        fromZ,
        toX,
        toZ,
        start: now,
        durationMs: Number.isFinite(durationMs) ? Math.max(0, durationMs) : 0,
      };
    },
    stop() {
      tween = null;
    },
    active() {
      return tween !== null;
    },
    step(now) {
      if (tween === null) {
        return null;
      }
      const progress =
        tween.durationMs <= 0
          ? 1
          : Math.max(0, Math.min(1, (now - tween.start) / tween.durationMs));
      const eased = easeOutCubic(progress);
      const position = {
        x: tween.fromX + (tween.toX - tween.fromX) * eased,
        z: tween.fromZ + (tween.toZ - tween.fromZ) * eased,
      };
      if (progress >= 1) {
        tween = null;
      }
      return position;
    },
  };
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
