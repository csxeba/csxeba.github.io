export const ATTACK_SIDE_DIRECTIONS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];
const DIRECTION_DEGREES = {
  n: 0,
  ne: 45,
  e: 90,
  se: 135,
  s: 180,
  sw: 225,
  w: 270,
  nw: 315,
};
const DAGGER_BASE =
  '<path d="M16 1.5 L20 10.5 L17.5 12 L17.5 23 L21.5 23 L21.5 27.5 L10.5 27.5 L10.5 23 L14.5 23 L14.5 12 L12 10.5 Z" fill="#f8efdc" stroke="#1a120c" stroke-width="1.8" stroke-linejoin="round"/>';
const daggerCache = new Map();

function sameCell(left, right) {
  return (
    Array.isArray(left) &&
    Array.isArray(right) &&
    left[0] === right[0] &&
    left[1] === right[1]
  );
}

function pointCell(cell) {
  return Array.isArray(cell) &&
    cell.length === 2 &&
    Number.isInteger(cell[0]) &&
    Number.isInteger(cell[1])
    ? [cell[0], cell[1]]
    : null;
}

function point(value) {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value.x) ||
    !Number.isFinite(value.y)
  ) {
    return null;
  }
  return { x: value.x, y: value.y };
}

function normalizeCell(cell) {
  if (cell === null || typeof cell !== "object") {
    return null;
  }
  const dest = pointCell(cell.dest ?? cell.to);
  if (dest === null) {
    return null;
  }
  const path = Array.isArray(cell.path)
    ? cell.path.map(pointCell).filter((entry) => entry !== null)
    : [];
  const preview =
    cell.preview !== null && typeof cell.preview === "object" ? cell.preview : null;
  return { dest, path, hazard: cell.hazard === true, preview };
}

export function formatChance(preview) {
  if (
    preview === null ||
    preview === undefined ||
    typeof preview !== "object" ||
    !Number.isInteger(preview.hit_chance)
  ) {
    return null;
  }
  const hit = preview.hit_chance;
  const overhit =
    Number.isInteger(preview.overhit_chance) && preview.overhit_chance > 0
      ? preview.overhit_chance
      : null;
  return overhit === null ? `${hit}%` : `${hit}% (${overhit}%)`;
}

export function sideActionFor({ ability, activeSlot, weapons, cast }) {
  if (cast !== null && cast !== undefined && cast.step === "target") {
    return { kind: "power", powerId: cast.option.power };
  }
  if (ability === "attack") {
    const active = (Array.isArray(weapons) ? weapons : []).find(
      (weapon) => weapon?.slot === activeSlot,
    );
    return active?.kind === "melee" ? { kind: "melee" } : null;
  }
  if (ability === "shield_bash" || ability === "disarm") {
    return { kind: ability };
  }
  return null;
}

export function stepEntryFor(reach, targetId, action) {
  if (
    reach === null ||
    reach === undefined ||
    action === null ||
    action === undefined ||
    typeof targetId !== "string"
  ) {
    return null;
  }
  const steps = Array.isArray(reach.steps) ? reach.steps : [];
  return (
    steps.find(
      (entry) =>
        entry !== null &&
        typeof entry === "object" &&
        entry.target === targetId &&
        (entry.kind ?? "melee") === action.kind &&
        (action.kind !== "power" || entry.power === action.powerId),
    ) ?? null
  );
}

export function stepCells(entry) {
  if (entry === null || entry === undefined || typeof entry !== "object") {
    return [];
  }
  const raw = Array.isArray(entry.cells) && entry.cells.length > 0 ? entry.cells : [entry];
  const result = [];
  for (const item of raw) {
    const normalized = normalizeCell(item);
    if (normalized !== null) {
      result.push(normalized);
    }
  }
  return result;
}

export function defaultStepCell(entry) {
  const cells = stepCells(entry);
  if (cells.length === 0) {
    return null;
  }
  const direct = cells.find((cell) => sameCell(cell.dest, entry.dest));
  if (direct !== undefined) {
    return direct;
  }
  return [...cells].sort(
    (first, second) =>
      first.path.length - second.path.length ||
      first.dest[1] - second.dest[1] ||
      first.dest[0] - second.dest[0],
  )[0];
}

function angleScore(pointerVector, cellVector) {
  const pointerLength = Math.hypot(pointerVector.x, pointerVector.y);
  const cellLength = Math.hypot(cellVector.x, cellVector.y);
  if (pointerLength <= 1e-9 || cellLength <= 1e-9) {
    return null;
  }
  return (
    (pointerVector.x * cellVector.x + pointerVector.y * cellVector.y) /
    (pointerLength * cellLength)
  );
}

function pickByDirection(cells, directionVector, vectorOf) {
  let best = null;
  for (const cell of cells) {
    const vector = vectorOf(cell);
    if (vector === null) {
      continue;
    }
    const score = angleScore(directionVector, vector);
    if (score === null) {
      continue;
    }
    const key = [score, -cell.path.length];
    if (
      best === null ||
      key[0] > best.key[0] + 1e-9 ||
      (Math.abs(key[0] - best.key[0]) <= 1e-9 && key[1] > best.key[1] + 1e-9)
    ) {
      best = { cell, key };
    }
  }
  return best === null ? null : best.cell;
}

export function chooseAttackCell(
  entry,
  { targetPos, pointer = null, pointerOrigin = null, targetScreen = null, screenOf = null, gridDirection = null } = {},
) {
  const cells = stepCells(entry);
  if (cells.length === 0) {
    return null;
  }
  const target = pointCell(targetPos);
  if (target === null) {
    return defaultStepCell(entry);
  }
  const pointerPoint = point(pointer);
  const targetPoint = point(targetScreen);
  if (typeof screenOf === "function" && pointerPoint !== null && targetPoint !== null) {
    const origin = point(pointerOrigin) ?? targetPoint;
    const directionVector = {
      x: pointerPoint.x - origin.x,
      y: pointerPoint.y - origin.y,
    };
    const picked = pickByDirection(cells, directionVector, (cell) => {
      const screen = point(screenOf(cell.dest));
      if (screen === null) {
        return null;
      }
      return { x: screen.x - targetPoint.x, y: screen.y - targetPoint.y };
    });
    if (picked !== null) {
      return picked;
    }
  }
  if (directionVectorValid(gridDirection)) {
    const picked = pickByDirection(cells, gridDirection, (cell) => ({
      x: cell.dest[0] - target[0],
      y: cell.dest[1] - target[1],
    }));
    if (picked !== null) {
      return picked;
    }
  }
  return defaultStepCell(entry);
}

function directionVectorValid(value) {
  return (
    value !== null &&
    value !== undefined &&
    Number.isFinite(value.x) &&
    Number.isFinite(value.y) &&
    Math.hypot(value.x, value.y) > 1e-9
  );
}

export function directionFor(fromCell, targetPos, screenFrom = null, screenTarget = null) {
  const from = pointCell(fromCell);
  const target = pointCell(targetPos);
  const fromPoint = point(screenFrom);
  const targetPoint = point(screenTarget);
  let dx;
  let dy;
  if (fromPoint !== null && targetPoint !== null) {
    dx = targetPoint.x - fromPoint.x;
    dy = targetPoint.y - fromPoint.y;
  } else if (from !== null && target !== null) {
    dx = target[0] - from[0];
    dy = target[1] - from[1];
  } else {
    return null;
  }
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) {
    return null;
  }
  const angle = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
  return ATTACK_SIDE_DIRECTIONS[Math.floor((angle + 22.5) / 45) % 8];
}

export function daggerCursor(direction) {
  if (!Object.hasOwn(DIRECTION_DEGREES, direction)) {
    return null;
  }
  if (daggerCache.has(direction)) {
    return daggerCache.get(direction);
  }
  const degrees = DIRECTION_DEGREES[direction];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><g transform="rotate(${degrees} 16 16)">${DAGGER_BASE}</g></svg>`;
  const value = `url("data:image/svg+xml,${encodeURIComponent(svg)}") 16 16, pointer`;
  daggerCache.set(direction, value);
  return value;
}

export function selectAttackSide({
  entry,
  targetId,
  action,
  targetPos,
  pointer = null,
  pointerOrigin = null,
  targetScreen = null,
  screenOf = null,
  gridDirection = null,
  automatic = false,
}) {
  if (entry === null || entry === undefined || action === null || action === undefined) {
    return null;
  }
  const cell = automatic
    ? defaultStepCell(entry)
    : chooseAttackCell(entry, {
        targetPos,
        pointer,
        pointerOrigin,
        targetScreen,
        screenOf,
        gridDirection,
      });
  if (cell === null) {
    return null;
  }
  const screenFrom = typeof screenOf === "function" ? screenOf(cell.dest) : null;
  const direction = directionFor(cell.dest, targetPos, screenFrom, targetScreen);
  return {
    targetId,
    kind: action.kind,
    powerId: action.powerId ?? null,
    cell,
    path: cell.path,
    preview: cell.preview,
    direction,
    cursor: direction === null ? null : daggerCursor(direction),
  };
}

export function withFromCell(intent, cell) {
  if (intent === null || intent === undefined || typeof intent !== "object") {
    return intent;
  }
  const dest = pointCell(cell?.dest ?? cell);
  if (dest === null) {
    return intent;
  }
  return { ...intent, from: [dest[0], dest[1]] };
}
