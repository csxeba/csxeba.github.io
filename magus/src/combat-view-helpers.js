export function eventData(event) {
  return event?.data !== null && typeof event?.data === "object" ? event.data : {};
}

export function cellKey(cell) {
  return `${cell[0]},${cell[1]}`;
}

export function sameCell(left, right) {
  return left[0] === right[0] && left[1] === right[1];
}

let visibleCacheSource = null;
let visibleCache = null;

export function visibleCellKeys(fow) {
  if (fow === visibleCacheSource) {
    return visibleCache;
  }
  visibleCacheSource = fow;
  visibleCache =
    fow === null || fow === undefined || !Array.isArray(fow.visible_cells)
      ? null
      : new Set(fow.visible_cells.map(cellKey));
  return visibleCache;
}

export function visibleFighterAt(fighters, state, fow, cell, playerSide) {
  const visible = visibleCellKeys(fow);
  let found = null;
  for (const fighter of fighters) {
    const current = state?.fighters?.[fighter.id];
    if (current?.alive === false || current?.conscious === false) {
      continue;
    }
    const position = current?.pos ?? fighter.position;
    if (
      position === null ||
      position === undefined ||
      position.length !== 2 ||
      !sameCell(position, cell)
    ) {
      continue;
    }
    if (
      fighter.side !== playerSide &&
      fighter.intervener !== true &&
      (current?.unseen === true || (visible !== null && !visible.has(cellKey(position))))
    ) {
      continue;
    }
    found = fighter;
  }
  return found;
}

function sideMembers(fighters, side) {
  return fighters
    .filter(
      (fighter) =>
        fighter.side === side && fighter.bystander !== true && fighter.intervener !== true,
    )
    .map((fighter) => fighter.name);
}

export function outcomeText(outcome, fighters) {
  const rounds = outcome?.rounds;
  if (outcome?.kind === "win") {
    const names = sideMembers(fighters, outcome.winner);
    const label = names.length > 0 ? names.join(", ") : outcome.winner;
    return `${label} győzött (${rounds}. kör)`;
  }
  if (outcome?.kind === "draw") {
    return `döntetlen (${rounds}. kör)`;
  }
  if (outcome?.kind === "surrender") {
    return `Az ellenfél megadta magát! (${rounds}. kör)`;
  }
  if (outcome?.kind === "exited") {
    return `kilépés a harcból (${rounds}. kör)`;
  }
  if (outcome?.kind === "defeat") {
    return typeof outcome.reason === "string" && outcome.reason !== ""
      ? outcome.reason
      : `vereség (${rounds}. kör)`;
  }
  return `nem dőlt el (${rounds} kör alatt)`;
}

export function stalemateText(roundsLeft) {
  if (!Number.isInteger(roundsLeft) || roundsLeft <= 0) {
    return null;
  }
  return `Patthelyzet: még ${roundsLeft} kör, utána a harc elvész`;
}

export function downloadFileName(fight) {
  const scene = fight?.scene?.id ?? "harc";
  const seed = fight?.seed ?? 0;
  return `magus-harc-${scene}-seed-${seed}.json`;
}
