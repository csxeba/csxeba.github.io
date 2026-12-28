export const TARGET_ACTION_LABELS = {
  interact: "Kinyitás",
  lockpick: "Zárnyitás",
  force_open: "Erővel feszítés",
  pickpocket: "Zsebmetszés",
  shield_bash: "Pajzslökés",
  disarm: "Lefegyverzés",
};

export const INTERACTION_KIND_LABELS = {
  talk: "Beszélgetés",
  open: "Kinyitás",
  take: "Felvétel",
  read: "Elolvasás",
  wake: "Felrázás",
  cure: "Közepes gyógyital beadása",
  use: "Használat",
};

const INTERACTION_KINDS = new Set(Object.keys(INTERACTION_KIND_LABELS));
const COMBAT_ACTIONS = new Set(["shield_bash", "disarm"]);
const ACTION_ORDER = [
  "interact",
  "lockpick",
  "force_open",
  "pickpocket",
  "shield_bash",
  "disarm",
];

function copyCell(raw) {
  if (!Array.isArray(raw) || raw.length !== 2) {
    return null;
  }
  return [raw[0], raw[1]];
}

function sameCell(left, right) {
  return left[0] === right[0] && left[1] === right[1];
}

function targetCells(state, targetId) {
  const cells = [];
  const scene = state?.scene;
  for (const object of scene?.objects ?? []) {
    if (object?.id !== targetId) {
      continue;
    }
    const cell = copyCell(object.pos);
    if (cell !== null) {
      cells.push(cell);
    }
  }
  for (const door of scene?.doors ?? []) {
    if (door?.id !== targetId) {
      continue;
    }
    for (const raw of door.cells ?? []) {
      const cell = copyCell(raw);
      if (cell !== null) {
        cells.push(cell);
      }
    }
  }
  const fighters = Array.isArray(state?.fighters) ? state.fighters : [];
  for (const fighter of fighters) {
    if (fighter?.id !== targetId) {
      continue;
    }
    const cell = copyCell(fighter.position);
    if (cell !== null) {
      cells.push(cell);
    }
  }
  return cells;
}

function matchesGuideTarget(state, targetId, guide) {
  const highlight = guide?.highlight;
  if (highlight === null || typeof highlight !== "object") {
    return false;
  }
  const fighter = highlight.fighter;
  const hasFighter = typeof fighter === "string" && fighter.length > 0;
  const rawCells = Array.isArray(highlight.cells) ? highlight.cells : [];
  const hasCells = rawCells.length > 0;
  if (!hasFighter && !hasCells) {
    return true;
  }
  if (hasFighter && fighter === targetId) {
    return true;
  }
  if (!hasCells) {
    return false;
  }
  const cells = targetCells(state, targetId);
  return rawCells.some((raw) => {
    const guideCell = copyCell(raw);
    return guideCell !== null && cells.some((cell) => sameCell(cell, guideCell));
  });
}

function optionSource(state, selected) {
  const options = state?.options;
  if (options === null || typeof options !== "object") {
    return null;
  }
  if (typeof selected === "string" && Object.hasOwn(options, selected)) {
    const entry = options[selected];
    if (entry !== null && typeof entry === "object") {
      return entry;
    }
  }
  if (ACTION_ORDER.some((kind) => Object.hasOwn(options, kind))) {
    return options;
  }
  return null;
}

function validKind(value) {
  return typeof value === "string" && INTERACTION_KINDS.has(value) ? value : null;
}

export function interactionKind(state, targetId) {
  if (typeof targetId !== "string" || targetId === "") {
    return null;
  }
  const scene = state?.scene;
  for (const object of scene?.objects ?? []) {
    if (object?.id === targetId) {
      return validKind(object.interaction);
    }
  }
  for (const door of scene?.doors ?? []) {
    if (door?.id === targetId) {
      return validKind(door.interaction);
    }
  }
  const fighters = Array.isArray(state?.fighters) ? state.fighters : [];
  for (const fighter of fighters) {
    if (fighter?.id === targetId) {
      return validKind(fighter.interaction);
    }
  }
  return null;
}

export function interactionVerb(kind) {
  return validKind(kind) === null ? TARGET_ACTION_LABELS.interact : INTERACTION_KIND_LABELS[kind];
}

export function targetActions(state, targetId, selected, guide = null) {
  const source = optionSource(state, selected);
  if (source === null || typeof targetId !== "string") {
    return [];
  }
  const ui = Array.isArray(guide?.highlight?.ui) ? guide.highlight.ui : [];
  const actions = [];
  for (const kind of ACTION_ORDER) {
    const map = source[kind];
    if (map === null || typeof map !== "object") {
      continue;
    }
    let reason = null;
    if (Array.isArray(map)) {
      const option = map.find((entry) => entry?.target === targetId) ?? null;
      if (option === null) {
        continue;
      }
      reason = option.legal === true ? null : (option.reason ?? null);
    } else {
      if (!Object.hasOwn(map, targetId)) {
        continue;
      }
      const raw = map[targetId];
      reason =
        raw !== null && typeof raw === "object"
          ? (typeof raw.reason === "string" && raw.reason !== "" ? raw.reason : null)
          : (raw ?? null);
    }
    const enabled = reason === null;
    const highlight = Boolean(
      ui.includes(`target:${kind}`) && matchesGuideTarget(state, targetId, guide),
    );
    const label =
      kind === "interact"
        ? interactionVerb(interactionKind(state, targetId))
        : TARGET_ACTION_LABELS[kind];
    actions.push({
      kind,
      target: targetId,
      label,
      enabled,
      reason,
      highlight,
    });
  }
  return actions;
}

export function actionIntent(action, actor) {
  if (action === null || typeof action !== "object") {
    return null;
  }
  if (typeof actor !== "string" || actor.length === 0) {
    return null;
  }
  if (
    typeof action.kind !== "string" ||
    !Object.hasOwn(TARGET_ACTION_LABELS, action.kind) ||
    typeof action.target !== "string" ||
    action.target.length === 0
  ) {
    return null;
  }
  if (COMBAT_ACTIONS.has(action.kind)) {
    return { kind: action.kind, target: action.target };
  }
  return { type: action.kind, actor, target: action.target };
}
