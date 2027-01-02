import { directionBetween } from "./decision-model.js";
import { POTION_TIER_NAMES } from "./potion-model.js";
import { powerUser } from "./powers-model.js";
import { actionIntent, interactionKind, interactionVerb, targetActions } from "./target-actions.js";

export { actionIntent, targetActions };

const ENEMY_SIDE = "ellenfel";
const NPC_SIDE = "npc";
const HERO_SIDE = "hosok";
const STRAIGHT_STEP_COST = 10;
const DIAGONAL_STEP_COST = 14;
const POTION_TIERS = ["tiny", "small", "normal"];
const EXPLORE_MOVE_MODES = new Set(["walk", "sprint"]);
const NO_POTION_REASON = "Nincs ilyen gyógyitala.";
const POTION_UNAVAILABLE_REASON = "Most nem ihatsz gyógyitalt.";
export const NO_VISIBLE_GUARD_REASON = "Nem léphetsz harc módba: egyetlen őrt sem látsz.";
export const ABORT_VOICE = "assets/voice/common/abort_abandoned.mp3";

const RACE_NAMES = {
  ember: "ember",
  felelf: "félelf",
};

const HAZARD_DAMAGE_LABEL = "sebzés belépéskor és a köröd elején";

export function hazardName(hazard) {
  return typeof hazard?.name === "string" ? hazard.name : "";
}

export function hazardTooltip(hazard) {
  const name = hazardName(hazard);
  const damage = typeof hazard?.damage === "string" ? hazard.damage : "";
  const parts = [];
  if (name !== "") {
    parts.push(name);
  }
  if (damage !== "") {
    parts.push(`${damage} ${HAZARD_DAMAGE_LABEL}`);
  }
  return parts.join(" · ");
}

export function hazardAt(hazards, cell) {
  if (!Array.isArray(cell) || cell.length !== 2) {
    return null;
  }
  for (const hazard of Array.isArray(hazards) ? hazards : []) {
    if (hazard === null || typeof hazard !== "object") {
      continue;
    }
    const cells = Array.isArray(hazard.cells) ? hazard.cells : [];
    if (
      cells.some(
        (entry) =>
          Array.isArray(entry) &&
          entry.length === 2 &&
          entry[0] === cell[0] &&
          entry[1] === cell[1],
      )
    ) {
      return hazard;
    }
  }
  return null;
}

const DEBRIEF_TITLES = {
  victory: "Győzelem",
  abandoned: "Visszavonulás",
  defeat: "Vereség",
  unfinished: "A folytatás készül",
};

const DEFAULT_DEBRIEF_TEXTS = {
  abandoned: "A csapat feladta a küldetést és visszavonult. A vállalkozás félbeszakadt.",
};

function cellKey(cell) {
  return `${cell[0]},${cell[1]}`;
}

function copyCell(cell) {
  return [cell[0], cell[1]];
}

function sameCell(left, right) {
  return left[0] === right[0] && left[1] === right[1];
}

function targetCell(position) {
  if (!Array.isArray(position) || position.length !== 2) {
    return null;
  }
  return [Math.round(position[0]), Math.round(position[1])];
}

function stepCost(from, to) {
  return from[0] !== to[0] && from[1] !== to[1] ? DIAGONAL_STEP_COST : STRAIGHT_STEP_COST;
}

export function planPose(plan, nowMs, fallbackFacing = null) {
  const path = Array.isArray(plan?.path) ? plan.path : [];
  if (path.length === 0) {
    return null;
  }
  const first = path[0];
  if (!Array.isArray(first) || first.length !== 2) {
    return null;
  }
  const lastStepFacing =
    path.length > 1 ? directionBetween(path[path.length - 2], path[path.length - 1]) : null;
  if (path.length === 1) {
    return { position: [first[0], first[1]], facing: fallbackFacing ?? null, moving: false };
  }
  const startMs = Number.isFinite(plan.start_ms) ? plan.start_ms : 0;
  if (Number.isFinite(nowMs) && nowMs < startMs) {
    return {
      position: [first[0], first[1]],
      facing: fallbackFacing ?? directionBetween(path[0], path[1]),
      moving: false,
    };
  }
  const msPerCell =
    Number.isFinite(plan.ms_per_cell) && plan.ms_per_cell > 0 ? plan.ms_per_cell : null;
  const elapsed = nowMs - startMs;
  if (msPerCell === null || !Number.isFinite(elapsed) || path.every((cell) => cell[0] === first[0] && cell[1] === first[1])) {
    return { position: [first[0], first[1]], facing: fallbackFacing ?? directionBetween(path[0], path[1]), moving: false };
  }
  const progress = Math.max(0, (elapsed * STRAIGHT_STEP_COST) / msPerCell);
  let cumulative = 0;
  for (let index = 0; index < path.length - 1; index += 1) {
    const from = path[index];
    const to = path[index + 1];
    const cost = stepCost(from, to);
    if (progress < cumulative + cost) {
      const fraction = (progress - cumulative) / cost;
      return {
        position: [
          from[0] + (to[0] - from[0]) * fraction,
          from[1] + (to[1] - from[1]) * fraction,
        ],
        facing: directionBetween(from, to) ?? fallbackFacing ?? null,
        moving: true,
      };
    }
    cumulative += cost;
  }
  const last = path[path.length - 1];
  return {
    position: [last[0], last[1]],
    facing: fallbackFacing ?? lastStepFacing ?? null,
    moving: false,
  };
}

export function liveExploreState(state, nowMs = null) {
  if (state === null || state === undefined || typeof state !== "object") {
    return state;
  }
  const time = Number.isFinite(nowMs) ? nowMs : state.now_ms;
  const list = Array.isArray(state.fighters) ? state.fighters : [];
  let changed = false;
  const fighters = list.map((fighter) => {
    if (
      fighter === null ||
      typeof fighter !== "object" ||
      fighter.plan === null ||
      fighter.plan === undefined
    ) {
      return fighter;
    }
    const pose = planPose(fighter.plan, time, fighter.facing ?? null);
    if (pose === null) {
      return fighter;
    }
    changed = true;
    return {
      ...fighter,
      position: pose.position,
      facing: pose.facing ?? fighter.facing ?? null,
      moving: pose.moving ? (fighter.plan.mode ?? "walk") : null,
    };
  });
  if (!changed) {
    return state;
  }
  return {
    ...state,
    now_ms: Number.isFinite(time) ? time : state.now_ms,
    fighters,
  };
}

function heroOptions(state, selected = state?.selected) {
  const options = state?.options;
  if (typeof options !== "object" || options === null || typeof selected !== "string") {
    return null;
  }
  return Object.hasOwn(options, selected) ? options[selected] : null;
}

function interactReason(state, id, selected) {
  const reasons = heroOptions(state, selected)?.interact ?? {};
  if (!Object.hasOwn(reasons, id)) {
    return null;
  }
  const raw = reasons[id];
  if (raw !== null && typeof raw === "object") {
    return typeof raw.reason === "string" && raw.reason !== "" ? raw.reason : null;
  }
  return raw;
}

function attackOption(state, id, selected) {
  const reasons = heroOptions(state, selected)?.attack;
  if (
    reasons === null ||
    typeof reasons !== "object" ||
    Array.isArray(reasons) ||
    !Object.hasOwn(reasons, id)
  ) {
    return { reason: null, approach: false };
  }
  const raw = reasons[id];
  if (raw !== null && typeof raw === "object") {
    const reason = typeof raw.reason === "string" ? raw.reason : null;
    return { reason, approach: raw.approach === true && reason !== null };
  }
  return { reason: typeof raw === "string" ? raw : null, approach: false };
}

function moveReason(state, cell, selected) {
  const reasons = heroOptions(state, selected)?.move_reasons;
  if (reasons === null || typeof reasons !== "object" || Array.isArray(reasons)) {
    return null;
  }
  const raw = reasons[cellKey(cell)];
  return typeof raw === "string" && raw !== "" ? raw : null;
}

export function initialSelection(state) {
  return typeof state?.selected === "string" ? state.selected : null;
}

export function selectHero(state, current, heroId) {
  const options = state?.options;
  if (
    typeof options !== "object" ||
    options === null ||
    typeof heroId !== "string" ||
    !Object.hasOwn(options, heroId)
  ) {
    return current;
  }
  return heroId;
}

function mergeMoves(previousMoves, deltaMoves) {
  const moves = {
    ...(previousMoves !== null && typeof previousMoves === "object" ? previousMoves : {}),
  };
  if (deltaMoves === null || typeof deltaMoves !== "object") {
    return moves;
  }
  for (const [cell, path] of Object.entries(deltaMoves)) {
    if (path === null) {
      delete moves[cell];
    } else {
      moves[cell] = path;
    }
  }
  return moves;
}

function mergeHeroOptions(previous, delta) {
  const base = previous !== null && typeof previous === "object" ? previous : {};
  const merged = { ...base };
  for (const [field, value] of Object.entries(delta)) {
    merged[field] = field === "moves" ? mergeMoves(base.moves, value) : value;
  }
  return merged;
}

function mergeOptions(previousOptions, deltaOptions) {
  const options = {
    ...(previousOptions !== null && typeof previousOptions === "object" ? previousOptions : {}),
  };
  if (deltaOptions === null || typeof deltaOptions !== "object") {
    return options;
  }
  for (const [heroId, delta] of Object.entries(deltaOptions)) {
    if (delta === null) {
      delete options[heroId];
    } else if (delta !== null && typeof delta === "object") {
      options[heroId] = mergeHeroOptions(options[heroId], delta);
    }
  }
  return options;
}

function mergeFighters(previousFighters, deltaFighters) {
  const previous = Array.isArray(previousFighters) ? previousFighters : [];
  const byId = new Map();
  for (const fighter of previous) {
    if (fighter !== null && typeof fighter === "object" && typeof fighter.id === "string") {
      byId.set(fighter.id, fighter);
    }
  }
  return deltaFighters.map((fighter) => {
    if (
      fighter === null ||
      typeof fighter !== "object" ||
      Object.hasOwn(fighter, "character_sheet") ||
      typeof fighter.id !== "string"
    ) {
      return fighter;
    }
    const old = byId.get(fighter.id);
    if (old === undefined || !Object.hasOwn(old, "character_sheet")) {
      return fighter;
    }
    return { ...fighter, character_sheet: old.character_sheet };
  });
}

export function mergeExploreState(previous, message, selected = null) {
  if (message === null || typeof message !== "object") {
    return {
      repeated: false,
      state: message,
      selected: selectHero(message, initialSelection(message), selected),
    };
  }
  const repeated =
    previous !== null &&
    previous !== undefined &&
    typeof previous === "object" &&
    message.request_id !== undefined &&
    previous.request_id === message.request_id;
  if (!repeated) {
    return {
      repeated: false,
      state: message,
      selected: selectHero(message, initialSelection(message), selected),
    };
  }
  const next = { ...previous };
  for (const field of ["protocolVersion", "type", "now_ms", "selected"]) {
    if (Object.hasOwn(message, field)) {
      next[field] = message[field];
    }
  }
  for (const field of ["scene", "seen", "sense_rings", "hazards", "exits", "sensed_cells", "conversation", "service"]) {
    if (Object.hasOwn(message, field)) {
      next[field] = message[field];
    }
  }
  if (Object.hasOwn(message, "options")) {
    next.options = mergeOptions(previous.options, message.options);
  }
  if (Object.hasOwn(message, "fighters")) {
    next.fighters = Array.isArray(message.fighters)
      ? mergeFighters(previous.fighters, message.fighters)
      : message.fighters;
  }
  next.request_id = message.request_id;
  return {
    repeated: true,
    state: next,
    selected: selectHero(next, initialSelection(next), selected),
  };
}

export function raceName(race) {
  return Object.hasOwn(RACE_NAMES, race) ? RACE_NAMES[race] : race;
}

export function partyErrors(rules, selection, scout) {
  const errors = [];
  const roster = Array.isArray(rules?.roster) ? rules.roster : [];
  const selected = Array.isArray(selection) ? selection : [];
  const minimum = rules?.min_size ?? 0;
  const maximum = rules?.max_size ?? 0;
  if (selected.length < minimum || selected.length > maximum) {
    errors.push(`A csapat ${minimum}–${maximum} főből állhat.`);
  }
  const known = new Set(roster.map((hero) => hero.id));
  if (selected.some((id) => !known.has(id))) {
    errors.push("A csapatban ismeretlen hős van.");
  }
  if (new Set(selected).size !== selected.length) {
    errors.push("Egy hős csak egyszer szerepelhet a csapatban.");
  }
  const heroes = new Map(roster.map((hero) => [hero.id, hero]));
  for (const requirement of rules?.required_races ?? []) {
    const count = selected.filter((id) => heroes.get(id)?.race === requirement.race).length;
    if (count < requirement.min) {
      errors.push(`A csapatban legalább ${requirement.min} ${raceName(requirement.race)} hősnek kell lennie.`);
    }
  }
  if (typeof scout === "string" && !selected.includes(scout)) {
    errors.push("A felderítő nem tagja a csapatnak.");
  }
  return errors;
}

export function requiredHeroIds(rules) {
  const roster = Array.isArray(rules?.roster) ? rules.roster : [];
  const mandatory = new Set();
  for (const requirement of rules?.required_races ?? []) {
    const matches = roster.filter((hero) => hero.race === requirement.race);
    if (matches.length > 0 && matches.length <= requirement.min) {
      for (const hero of matches) {
        mandatory.add(hero.id);
      }
    }
  }
  const ids = [];
  const seen = new Set();
  for (const hero of roster) {
    if (mandatory.has(hero.id) && !seen.has(hero.id)) {
      seen.add(hero.id);
      ids.push(hero.id);
    }
  }
  return ids;
}

function signedStat(value) {
  return value >= 0 ? `+${value}` : String(value);
}

export function formatWeaponStats(weapon) {
  const damage = weapon?.damage ?? "—";
  if (weapon?.kind === "ranged" || weapon?.kind === "thrown") {
    return `CÉ ${signedStat(weapon.ce ?? 0)} · Sebzés ${damage}`;
  }
  return `TÉ ${signedStat(weapon?.te ?? 0)} · VÉ ${signedStat(weapon?.ve ?? 0)} · Sebzés ${damage}`;
}

export function exploreResponse(state) {
  return {
    scene: { ...state.scene },
    fighters: Array.isArray(state.fighters) ? state.fighters.map((fighter) => ({ ...fighter })) : [],
    exits: Array.isArray(state.exits) ? [...state.exits] : [],
  };
}

export function visibleGuards(state) {
  return (state?.fighters ?? []).filter(
    (fighter) =>
      fighter.side === ENEMY_SIDE && fighter.alive !== false && fighter.conscious !== false,
  );
}

export function exploreAbilityBar(state, moveMode = "walk", selectedSheet = null) {
  const mode = EXPLORE_MOVE_MODES.has(moveMode) ? moveMode : "walk";
  const actor =
    (state?.fighters ?? []).find((fighter) => fighter?.id === state?.selected) ?? null;
  const hasPowers = powerUser(selectedSheet) || powerUser(actor);
  const options = heroOptions(state, state?.selected);
  const gateReason =
    options !== null &&
    typeof options.enter_combat === "string" &&
    options.enter_combat !== ""
      ? options.enter_combat
      : null;
  const canEnterCombat = visibleGuards(state).length > 0 && gateReason === null;
  const bar = [
    { id: "move", enabled: true, reason: null, mode },
    {
      id: "enter_combat",
      enabled: canEnterCombat,
      reason: gateReason ?? (canEnterCombat ? null : NO_VISIBLE_GUARD_REASON),
    },
  ];
  if (options !== null && Object.hasOwn(options, "search")) {
    const reason = options.search === undefined ? null : options.search;
    bar.push({
      id: "search",
      enabled: reason === null,
      reason,
      label: "Keresés (K)",
    });
  }
  if (hasPowers) {
    bar.push({ id: "power", enabled: true, reason: null });
  }
  return bar;
}

export function exploreTargets(state, selected = state?.selected) {
  const guards = [];
  const npcs = [];
  const allies = [];
  for (const fighter of state?.fighters ?? []) {
    if (fighter.side === ENEMY_SIDE) {
      if (fighter.alive === false || fighter.conscious === false) {
        continue;
      }
      const cell = targetCell(fighter.position);
      if (cell === null) {
        continue;
      }
      const option = attackOption(state, fighter.id, selected);
      guards.push({
        kind: "guard",
        id: fighter.id,
        name: fighter.name,
        cells: [cell],
        reason: option.reason,
        approach: option.approach,
      });
      continue;
    }
    if (fighter.side === NPC_SIDE) {
      if (fighter.alive === false || fighter.conscious === false) {
        continue;
      }
      const cell = targetCell(fighter.position);
      if (cell === null) {
        continue;
      }
      npcs.push({
        kind: "npc",
        id: fighter.id,
        name: fighter.name,
        cells: [cell],
        reason: interactReason(state, fighter.id, selected),
      });
      continue;
    }
    if (fighter.side !== HERO_SIDE) {
      continue;
    }
    if (fighter.id === selected || fighter.alive === false) {
      continue;
    }
    if (!Object.hasOwn(heroOptions(state, selected)?.interact ?? {}, fighter.id)) {
      continue;
    }
    const cell = targetCell(fighter.position);
    if (cell === null) {
      continue;
    }
    allies.push({
      kind: "ally",
      id: fighter.id,
      name: fighter.name,
      cells: [cell],
      reason: interactReason(state, fighter.id, selected),
    });
  }
  const objects = [];
  for (const object of state?.scene?.objects ?? []) {
    if (object.kind === "prop") {
      continue;
    }
    objects.push({
      kind: "object",
      id: object.id,
      name: object.name ?? object.id,
      cells: [copyCell(object.pos)],
      used: object.used === true,
      locked: object.locked === true,
      reason: interactReason(state, object.id, selected),
    });
  }
  const doors = [];
  for (const door of state?.scene?.doors ?? []) {
    if (door.open === true) {
      continue;
    }
    doors.push({
      kind: "door",
      id: door.id,
      name: door.name ?? door.id,
      cells: (door.cells ?? []).map(copyCell),
      locked: door.locked === true,
      reason: interactReason(state, door.id, selected),
    });
  }
  return [...guards, ...npcs, ...objects, ...doors, ...allies];
}

export function targetAt(state, cell, selected = state?.selected) {
  if (!Array.isArray(cell) || cell.length !== 2) {
    return null;
  }
  const target = exploreTargets(state, selected).find((candidate) =>
    candidate.cells.some((targetCell) => sameCell(targetCell, cell)),
  );
  return target ?? null;
}

function companionAt(state, selected, cell) {
  return (
    (state?.fighters ?? []).find(
      (fighter) =>
        fighter?.side === HERO_SIDE &&
        fighter.id !== selected &&
        fighter.alive !== false &&
        fighter.conscious !== false &&
        targetCell(fighter.position) !== null &&
        sameCell(targetCell(fighter.position), cell),
    ) ?? null
  );
}

function menuHint(state, target, actions) {
  const enabled = actions.filter((action) => action.enabled);
  const special = enabled.find((action) => action.kind !== "interact");
  if (typeof target.reason === "string" && target.reason !== "") {
    if (special !== undefined) {
      return `Kattints: ${special.label}`;
    }
    if (enabled.length === 1) {
      return `Kattints: ${enabled[0].label}`;
    }
    return target.reason;
  }
  if (special !== undefined) {
    return `Kattints: ${special.label}`;
  }
  if (enabled.length === 1) {
    return `Kattints: ${enabled[0].label}`;
  }
  if (enabled.length === 0) {
    const label = interactionVerb(interactionKind(state, target.id));
    if (label !== null && label !== "") {
      return `Kattints: ${label}`;
    }
  }
  return `Kattints: ${target.name}`;
}

function resolveTargetClick(state, selected, cell, moveMode, target, actions, guide) {
  if (target.kind === "guard") {
    if (target.reason === null) {
      return {
        target,
        actions,
        hint: "Kattints: Támadás",
        intent: { type: "attack", actor: selected, target: target.id },
        approach: null,
        choice: null,
        refuse: null,
      };
    }
    if (target.approach === true) {
      const approach = approachMove(state, selected, target, moveMode);
      return {
        target,
        actions,
        hint: approach === null ? target.reason : "Kattints: Odalépés és támadás",
        intent: null,
        approach,
        choice: null,
        refuse: approach === null ? target.reason : null,
      };
    }
    return {
      target,
      actions,
      hint: target.reason,
      intent: null,
      approach: null,
      choice: null,
      refuse: target.reason,
    };
  }
  if (target.kind === "object") {
    const companion = companionAt(state, selected, cell);
    if (companion !== null) {
      const selectAction = {
        kind: "select_hero",
        target: companion.id,
        label: `${companion.name ?? companion.id} kiválasztása`,
        enabled: true,
        reason: null,
        highlight: false,
      };
      const choiceActions = [...actions, selectAction];
      const hint = menuHint(state, target, actions);
      return {
        target,
        actions,
        hint,
        intent: null,
        approach: null,
        choice: { heroId: companion.id, actions: choiceActions },
        refuse: null,
      };
    }
  }
  if (actions.length === 1 && actions[0].enabled) {
    const action = actions[0];
    return {
      target,
      actions,
      hint: `Kattints: ${action.label}`,
      intent: actionIntent(action, selected),
      approach: null,
      choice: null,
      refuse: null,
    };
  }
  if (actions.length > 0) {
    const enabled = actions.filter((action) => action.enabled);
    const approach =
      enabled.length === 0 && typeof target.reason === "string" && target.reason !== ""
        ? approachMove(state, selected, target, moveMode)
        : null;
    return {
      target,
      actions,
      hint: menuHint(state, target, actions),
      intent: null,
      approach,
      choice: null,
      refuse: null,
    };
  }
  if (typeof target.reason === "string" && target.reason !== "") {
    const approach = approachMove(state, selected, target, moveMode);
    if (approach !== null) {
      return {
        target,
        actions,
        hint: target.reason,
        intent: null,
        approach,
        choice: null,
        refuse: null,
      };
    }
    return {
      target,
      actions,
      hint: target.reason,
      intent: null,
      approach: null,
      choice: null,
      refuse: target.reason,
    };
  }
  return {
    target,
    actions,
    hint: target.kind === "ally" ? "Állj mellé, és kattints rá a felrázáshoz." : null,
    intent: null,
    approach: null,
    choice: null,
    refuse: null,
  };
}

export function exploreClick(state, selected, cell, moveMode, guide = null) {
  if (
    typeof selected !== "string" ||
    !Array.isArray(cell) ||
    cell.length !== 2 ||
    !EXPLORE_MOVE_MODES.has(moveMode)
  ) {
    return null;
  }
  const target = targetAt(state, cell, selected);
  const actions =
    target === null ? [] : targetActions(state, target.id, selected, guide);
  if (target !== null) {
    const resolved = resolveTargetClick(
      state,
      selected,
      cell,
      moveMode,
      target,
      actions,
      guide,
    );
    if (
      resolved.intent !== null ||
      resolved.approach !== null ||
      resolved.choice !== null ||
      resolved.refuse !== null ||
      actions.length > 0 ||
      resolved.hint !== null
    ) {
      return resolved;
    }
  }
  const blocked = moveReason(state, cell, selected);
  if (blocked !== null) {
    return {
      target,
      actions,
      hint: blocked,
      intent: null,
      approach: null,
      choice: null,
      refuse: blocked,
    };
  }
  const moves = heroOptions(state, selected)?.moves ?? {};
  if (!Object.hasOwn(moves, cellKey(cell))) {
    return target === null
      ? null
      : {
          target,
          actions,
          hint: hoverHintFallback(state, cell),
          intent: null,
          approach: null,
          choice: null,
          refuse: null,
        };
  }
  return {
    target,
    actions,
    hint: null,
    intent: { type: "move", actor: selected, dest: [cell[0], cell[1]], mode: moveMode },
    approach: null,
    choice: null,
    refuse: null,
  };
}

function hoverHintFallback(state, cell) {
  const hazard = hazardAt(state?.hazards ?? [], cell);
  if (hazard === null) {
    return null;
  }
  const text = hazardTooltip(hazard);
  return text === "" ? null : text;
}

export function intentFor(state, selected, cell, moveMode) {
  const plan = exploreClick(state, selected, cell, moveMode);
  return plan?.intent ?? null;
}

export function rightClickIntent(state, selected, cell) {
  if (typeof selected !== "string" || !Array.isArray(cell) || cell.length !== 2) {
    return null;
  }
  const target = targetAt(state, cell, selected);
  if (target !== null) {
    const actions = targetActions(state, target.id, selected);
    if (actions.length > 1) {
      return null;
    }
    if (actions.length === 1 && actions[0].enabled) {
      return actionIntent(actions[0], selected);
    }
    if (
      (target.kind === "object" ||
        target.kind === "door" ||
        target.kind === "npc" ||
        target.kind === "ally") &&
      target.reason === null
    ) {
      return { type: "interact", actor: selected, target: target.id };
    }
  }
  const fighter = (state?.fighters ?? []).find((candidate) => candidate.id === selected);
  const fighterCell = targetCell(fighter?.position);
  if (fighterCell !== null && sameCell(fighterCell, cell)) {
    return null;
  }
  return { type: "turn", actor: selected, target: [cell[0], cell[1]] };
}

function distanceCells(left, right) {
  return Math.max(Math.abs(left[0] - right[0]), Math.abs(left[1] - right[1]));
}

export function approachMove(state, selected, target, moveMode = "walk") {
  if (typeof selected !== "string" || selected === "" || target === null || typeof target !== "object") {
    return null;
  }
  const rawCells = Array.isArray(target.cells) ? target.cells : [];
  const cells = rawCells.map(targetCell).filter((cell) => cell !== null);
  if (cells.length === 0) {
    return null;
  }
  const hero = (Array.isArray(state?.fighters) ? state.fighters : []).find(
    (fighter) => fighter?.id === selected,
  );
  const heroCell = targetCell(hero?.position);
  if (heroCell !== null && cells.some((cell) => distanceCells(heroCell, cell) <= 1)) {
    return null;
  }
  const moves = heroOptions(state, selected)?.moves;
  if (moves === null || typeof moves !== "object" || Array.isArray(moves)) {
    return null;
  }
  let best = null;
  for (const [key, rawPath] of Object.entries(moves)) {
    if (!Array.isArray(rawPath) || rawPath.length === 0) {
      continue;
    }
    const path = rawPath.map(targetCell);
    if (path.some((cell) => cell === null)) {
      continue;
    }
    const dest = path[path.length - 1];
    if (!cells.some((cell) => distanceCells(dest, cell) === 1)) {
      continue;
    }
    const candidate = { dest, path, key };
    if (
      best === null ||
      path.length < best.path.length ||
      (path.length === best.path.length &&
        (dest[1] < best.dest[1] ||
          (dest[1] === best.dest[1] &&
            (dest[0] < best.dest[0] || (dest[0] === best.dest[0] && key < best.key)))))
    ) {
      best = candidate;
    }
  }
  if (best === null) {
    return null;
  }
  return {
    dest: [...best.dest],
    path: best.path.map((cell) => [...cell]),
    mode: EXPLORE_MOVE_MODES.has(moveMode) ? moveMode : "walk",
  };
}

export function exitAt(state, cell) {
  if (!Array.isArray(cell) || cell.length !== 2) {
    return null;
  }
  const active = new Set(Array.isArray(state?.exits) ? state.exits : []);
  for (const exit of state?.scene?.exits ?? []) {
    if (!active.has(exit.id)) {
      continue;
    }
    const cells = Array.isArray(exit.cells) ? exit.cells : [];
    if (cells.some((exitCell) => sameCell(exitCell, cell))) {
      return exit;
    }
  }
  return null;
}

export function hoverHint(state, cell, selected = state?.selected) {
  if (typeof selected !== "string" || !Array.isArray(cell) || cell.length !== 2) {
    return null;
  }
  const plan = exploreClick(state, selected, cell, "walk");
  if (plan !== null && plan.hint !== null) {
    return plan.hint;
  }
  return hoverHintFallback(state, cell);
}

export function appendLog(log, events) {
  const lines = [];
  for (const event of events ?? []) {
    if (typeof event?.text === "string" && event.text !== "") {
      lines.push(event.text);
    }
  }
  return [...log, ...lines];
}

export function applyExploreState(previous, change) {
  const sceneId = typeof change?.sceneId === "string" ? change.sceneId : previous.sceneId;
  const resetReplay =
    change?.wasCombat === true ||
    (previous.sceneId !== null && sceneId !== previous.sceneId);
  return {
    sceneId,
    log: previous.log,
    replayEvents: resetReplay ? [] : [...previous.replayEvents],
    resetReplay,
  };
}

function alertGuardIds(state) {
  const ids = new Set();
  const list = Array.isArray(state?.fighters) ? state.fighters : [];
  for (const fighter of list) {
    if (fighter.alive === false || fighter.conscious === false || fighter.posture === "lying") {
      continue;
    }
    if (typeof fighter.id === "string") {
      ids.add(fighter.id);
    }
  }
  return { ids, known: list.length > 0 };
}

export function exploreExtras(state, hover, selected = state?.selected, { debugSense = false } = {}) {
  const key = Array.isArray(hover) && hover.length === 2 ? cellKey(hover) : null;
  const moves = heroOptions(state, selected)?.moves ?? {};
  const path =
    key !== null &&
    Object.hasOwn(moves, key) &&
    (Array.isArray(hover) ? moveReason(state, hover, selected) : null) === null
      ? moves[key]
      : null;
  const guards = alertGuardIds(state);
  const senseRings = debugSense
    ? (state?.sense_rings ?? [])
        .filter((ring) => !guards.known || guards.ids.has(ring?.guard))
        .map((ring) => ({
          guard: ring.guard,
          status: ring.status,
          inner: ring.inner,
          outer: ring.outer,
          noise_radius: ring.noise_radius,
          zones: (ring.zones ?? []).map((zone) => ({
            ring: zone.ring,
            sector: zone.sector,
            modifier: zone.modifier,
            cells: (zone.cells ?? []).map(copyCell),
          })),
        }))
    : [];
  const lockedIds = [];
  const lockedTargets = [];
  for (const object of state?.scene?.objects ?? []) {
    if (object?.locked !== true || typeof object?.id !== "string") {
      continue;
    }
    lockedIds.push(object.id);
    const cell = targetCell(object.pos);
    if (cell !== null) {
      lockedTargets.push({ kind: "object", id: object.id, cells: [cell] });
    }
  }
  for (const door of state?.scene?.doors ?? []) {
    if (door?.locked !== true || typeof door?.id !== "string") {
      continue;
    }
    lockedIds.push(door.id);
    lockedTargets.push({
      kind: "door",
      id: door.id,
      cells: (door.cells ?? []).map(copyCell),
    });
  }
  return {
    path: path === null ? null : path.map(copyCell),
    seen: (state?.seen ?? []).map(copyCell),
    senseRings,
    lockedIds,
    lockedTargets,
    targets: exploreTargets(state, selected),
    hazards: Array.isArray(state?.hazards)
      ? state.hazards
          .filter((hazard) => hazard !== null && typeof hazard === "object")
          .map((hazard) => ({
            ...hazard,
            cells: Array.isArray(hazard.cells) ? hazard.cells.map(copyCell) : [],
          }))
      : [],
  };
}

function livePowerPools(fighter) {
  const pools = fighter?.character_sheet?.powers?.pools;
  if (!Array.isArray(pools)) {
    return null;
  }
  const result = {};
  let found = false;
  for (const pool of pools) {
    if (
      pool !== null &&
      typeof pool === "object" &&
      typeof pool.id === "string" &&
      Number.isFinite(pool.current)
    ) {
      result[pool.id] = pool.current;
      found = true;
    }
  }
  return found ? result : null;
}

export function exploreHudState(playbackState, state, nowMs = null, liveState = undefined) {
  const live = liveState !== undefined ? liveState : liveExploreState(state, nowMs);
  const fighters = {};
  for (const [id, fighter] of Object.entries(playbackState?.fighters ?? {})) {
    fighters[id] = {
      ...fighter,
      potions: { ...(fighter.potions ?? {}) },
      motion: null,
      moving: null,
    };
  }
  for (const fighter of live?.fighters ?? []) {
    if (typeof fighter.id !== "string") {
      continue;
    }
    const current = fighters[fighter.id] ?? {};
    const hasPosition = Array.isArray(fighter.position) && fighter.position.length === 2;
    const livePools = livePowerPools(fighter);
    fighters[fighter.id] = {
      ...current,
      ...(hasPosition ? { pos: copyCell(fighter.position), motion: null } : {}),
      ...(livePools !== null
        ? { powerPools: { ...(current.powerPools ?? {}), ...livePools } }
        : {}),
      moving: fighter.moving ?? null,
      crouchWalk: fighter.side === HERO_SIDE,
      facing: fighter.facing ?? current.facing ?? null,
      ep: fighter.ep,
      fp: fighter.fp,
      maxEp: fighter.max_ep,
      maxFp: fighter.max_fp,
      alive: fighter.alive ?? current.alive,
      conscious: fighter.conscious ?? current.conscious,
      posture: fighter.posture ?? current.posture,
      potions: { ...(fighter.potions ?? {}) },
      status_effects: Array.isArray(fighter.status_effects)
        ? [...fighter.status_effects]
        : [...(current.status_effects ?? [])],
    };
  }
  const base = playbackState ?? {};
  return {
    index: base.index ?? -1,
    pass: base.pass,
    log: Array.isArray(base.log) ? base.log : [],
    lastEvent: base.lastEvent ?? null,
    previousEvent: base.previousEvent ?? null,
    nextEvent: base.nextEvent ?? null,
    fighters,
  };
}

export function hudSignature(state) {
  const fighters = Object.keys(state?.fighters ?? {})
    .sort()
    .map((id) => {
      const fighter = state.fighters[id] ?? {};
      const potions = Object.keys(fighter.potions ?? {})
        .sort()
        .map((tier) => [tier, fighter.potions[tier]]);
      const statuses = [...(fighter.status_effects ?? [])].sort();
      const pools = Object.keys(fighter.powerPools ?? {})
        .sort()
        .map((pool) => [pool, fighter.powerPools[pool]]);
      return [
        id,
        fighter.ep,
        fighter.fp,
        fighter.maxEp,
        fighter.maxFp,
        fighter.alive,
        fighter.conscious,
        potions,
        statuses,
        pools,
      ];
    });
  return JSON.stringify(fighters);
}

export function debriefView(message) {
  const outcome =
    message !== null && typeof message === "object" && Object.hasOwn(DEBRIEF_TITLES, message.outcome)
      ? message.outcome
      : "unfinished";
  const silver = Number.isInteger(message?.silver) ? message.silver : 0;
  const baseGold = Number.isInteger(message?.gold) ? message.gold : 0;
  const rewardGold = Number.isInteger(message?.reward_gold) ? message.reward_gold : 0;
  const gold = baseGold + rewardGold;
  const title = DEBRIEF_TITLES[outcome];
  const headline = typeof message?.headline === "string" ? message.headline : "";
  const text = typeof message?.text === "string" && message.text !== "" ? message.text : "";
  const voice = Array.isArray(message?.voice)
    ? message.voice.filter((clip) => typeof clip === "string")
    : [];
  const fallen = Array.isArray(message?.fallen)
    ? message.fallen.filter((name) => typeof name === "string" && name !== "")
    : [];
  const wounded = Array.isArray(message?.wounded)
    ? message.wounded.filter((name) => typeof name === "string" && name !== "")
    : [];
  return {
    outcome,
    title,
    headline: headline === title ? "" : headline,
    text: text === "" ? (DEFAULT_DEBRIEF_TEXTS[outcome] ?? "") : text,
    silver,
    gold,
    money: `Ezüst: ${silver}, arany: ${gold}`,
    modifiers: Array.isArray(message?.modifiers) ? message.modifiers : [],
    voice,
    fallen,
    wounded,
  };
}

const INVENTORY_GROUPS = [
  ["key", "Kulcsok"],
  ["note", "Levelek"],
  ["tool", "Eszközök"],
  ["other", "Egyéb tárgyak"],
];

function inventoryItem(raw) {
  return {
    id: String(raw.id),
    name: typeof raw.name === "string" ? raw.name : String(raw.id),
    description: typeof raw.description === "string" ? raw.description : "",
    text: typeof raw.text === "string" && raw.text !== "" ? raw.text : null,
    kind:
      raw.kind === "key" || raw.kind === "note" || raw.kind === "tool" ? raw.kind : "other",
  };
}

export function explorePotions(state) {
  const list = Array.isArray(state?.fighters) ? state.fighters : [];
  const options = state?.options;
  if (typeof options !== "object" || options === null) {
    return [];
  }
  return list
    .filter((fighter) => typeof fighter?.id === "string" && Object.hasOwn(options, fighter.id))
    .map((fighter) => {
      const drink = options[fighter.id]?.drink;
      const reasons = typeof drink === "object" && drink !== null ? drink : {};
      const details = options[fighter.id]?.potion_details;
      if (Array.isArray(details) && details.length > 0) {
        return {
          id: fighter.id,
          name: typeof fighter.name === "string" ? fighter.name : fighter.id,
          tiers: details
            .filter((detail) => detail !== null && typeof detail === "object")
            .map((detail) => {
              const tier = String(detail.tier ?? "");
              const count = Number.isInteger(detail.count) ? detail.count : 0;
              const enabled = detail.legal === true;
              const reason = enabled ? null : (detail.reason ?? (count > 0 ? POTION_UNAVAILABLE_REASON : NO_POTION_REASON));
              return {
                tier,
                label:
                  typeof detail.name === "string" && detail.name !== ""
                    ? detail.name
                    : (POTION_TIER_NAMES[tier] ?? tier),
                description: typeof detail.description === "string" ? detail.description : "",
                warning: typeof detail.warning === "string" ? detail.warning : null, cure_statuses: Array.isArray(detail.cure_statuses) ? detail.cure_statuses.filter((item) => typeof item === "string") : [],
                count,
                enabled,
                reason,
              };
            }),
        };
      }
      return {
        id: fighter.id,
        name: typeof fighter.name === "string" ? fighter.name : fighter.id,
        tiers: POTION_TIERS.map((tier) => {
          const count = Number.isInteger(fighter.potions?.[tier]) ? fighter.potions[tier] : 0;
          const provided = Object.hasOwn(reasons, tier) ? reasons[tier] : undefined;
          const fallback = count > 0 ? POTION_UNAVAILABLE_REASON : NO_POTION_REASON;
          const reason = provided === undefined ? fallback : provided;
          const enabled = count > 0 && reason === null;
          return {
            tier,
            label: Object.hasOwn(POTION_TIER_NAMES, tier) ? POTION_TIER_NAMES[tier] : tier,
            description: "",
            warning: null,
            count,
            enabled,
            reason: enabled ? null : (reason ?? fallback),
          };
        }),
      };
    });
}

export function inventoryView(message, exploration = null) {
  const silver = Number.isInteger(message?.silver) ? message.silver : 0;
  const gold = Number.isInteger(message?.gold) ? message.gold : 0;
  const raw = Array.isArray(message?.inventory) ? message.inventory : [];
  const items = raw
    .filter((item) => item !== null && typeof item === "object" && typeof item.id === "string")
    .map(inventoryItem);
  const groups = INVENTORY_GROUPS.map(([kind, title]) => ({
    kind,
    title,
    items: items
      .filter((item) => item.kind === kind)
      .map(({ id, name, description, text }) => ({ id, name, description, text })),
  })).filter((group) => group.items.length > 0);
  const view = { money: `Ezüst: ${silver}, arany: ${gold}`, empty: items.length === 0, groups };
  if (exploration !== null && exploration !== undefined) {
    view.potions = explorePotions(exploration);
  }
  return view;
}

function speakerKey(name) {
  return typeof name === "string" ? name.trim().toLowerCase() : "";
}

function nameTokens(name) {
  const tokens = new Set();
  for (const token of name.split(/[^\p{L}\p{N}]+/u)) {
    if (token.length >= 4) {
      tokens.add(token);
    }
  }
  return tokens;
}

function sameSpeaker(left, right) {
  if (left === "" || right === "") {
    return false;
  }
  if (left === right) {
    return true;
  }
  const leftTokens = [...nameTokens(left)];
  const rightTokens = [...nameTokens(right)];
  if (leftTokens.length === 0 || rightTokens.length === 0) {
    return false;
  }
  const shorter = leftTokens.length <= rightTokens.length ? leftTokens : rightTokens;
  const longer = leftTokens.length <= rightTokens.length ? rightTokens : leftTokens;
  if (!shorter.every((token) => longer.includes(token))) {
    return false;
  }
  if (shorter.length > 1) {
    return true;
  }
  return shorter[0].length >= 5;
}

function findSpeaker(candidates, speaker, name) {
  if (speaker !== "") {
    const byId = candidates.find((fighter) => fighter.id === speaker);
    if (byId !== undefined) {
      return byId;
    }
  }
  const key = speakerKey(name !== "" ? name : speaker);
  if (key === "") {
    return null;
  }
  const exact = candidates.filter((fighter) => speakerKey(fighter.name) === key);
  if (exact.length === 1) {
    return exact[0];
  }
  const matches = candidates.filter((fighter) => sameSpeaker(speakerKey(fighter.name), key));
  return matches.length === 1 ? matches[0] : null;
}

function heroFighter(fighters, playerSide) {
  const heroes = fighters.filter((fighter) => fighter.side === playerSide);
  return (
    heroes.find((fighter) => fighter.alive !== false && fighter.conscious !== false) ??
    heroes[0] ??
    null
  );
}

export function dialogueParticipants(fighters, speaker, playerSide, speakerName = null) {
  const list = Array.isArray(fighters) ? fighters : [];
  const id = typeof speaker === "string" ? speaker.trim() : "";
  const name =
    typeof speakerName === "string" && speakerName.trim() !== "" ? speakerName.trim() : id;
  const heroes = list.filter((fighter) => fighter.side === playerSide);
  const heroSpeaker = findSpeaker(heroes, id, name);
  const npc = findSpeaker(
    list.filter((fighter) => fighter.side !== playerSide),
    id,
    name,
  );
  const hero = heroSpeaker ?? heroFighter(list, playerSide);
  const speakers = [];
  if (hero !== null) {
    speakers.push(hero);
  }
  if (npc !== null && npc !== hero) {
    speakers.push(npc);
  }
  return {
    hero,
    npc,
    isHeroSpeaker: heroSpeaker !== null,
    speakers,
    cells: speakers
      .map((fighter) => fighter.position)
      .filter((cell) => Array.isArray(cell) && cell.length === 2),
  };
}

export function combatHiddenFighters(fighters, state, fow, playerSide) {
  const hidden = new Set();
  if (fow === null || fow === undefined || !Array.isArray(fow.visible_cells)) {
    return hidden;
  }
  const visible = new Set(fow.visible_cells.map((cell) => cellKey(cell)));
  for (const fighter of Array.isArray(fighters) ? fighters : []) {
    if (fighter.side === playerSide || fighter.intervener === true) {
      continue;
    }
    const current = state?.fighters?.[fighter.id];
    const position = current?.pos ?? fighter.position;
    if (!Array.isArray(position) || position.length !== 2) {
      continue;
    }
    if (current?.unseen === true || !visible.has(cellKey(position))) {
      hidden.add(fighter.id);
    }
  }
  return hidden;
}

function standingEnemies(fighters) {
  const standing = new Map();
  for (const fighter of fighters) {
    if (fighter.side !== HERO_SIDE && Array.isArray(fighter.position)) {
      standing.set(cellKey(fighter.position), fighter.id);
    }
  }
  return standing;
}

export function sensedMarks(cells, fighters) {
  const standing = standingEnemies(Array.isArray(fighters) ? fighters : []);
  return (cells ?? []).map((cell) => ({ cell, id: standing.get(cellKey(cell)) ?? null }));
}

export function createSensedMarkTracker() {
  let claims = new Map();
  let claimRound = null;
  return {
    marks(cells, roster, state, playerSide) {
      if (state.round !== claimRound) {
        claims = new Map();
        claimRound = state.round;
      }
      const standing = new Map();
      for (const fighter of roster) {
        const current = state.fighters?.[fighter.id];
        if (fighter.side !== playerSide && Array.isArray(current?.pos) && !current.motion) {
          standing.set(cellKey(current.pos), fighter.id);
        }
      }
      return (cells ?? []).map((cell) => {
        const key = cellKey(cell);
        const id = standing.get(key) ?? claims.get(key) ?? null;
        if (id !== null) {
          claims.set(key, id);
        }
        return { cell, id };
      });
    },
    clear() {
      claims = new Map();
      claimRound = null;
    },
  };
}

export function createExploreStateGate() {
  let pending = [];
  return {
    offer(message, postpone = false) {
      if (postpone) {
        pending.push(message);
        return null;
      }
      pending = [];
      return message;
    },
    take() {
      return pending.shift() ?? null;
    },
    hasPending() {
      return pending.length > 0;
    },
    clear() {
      pending = [];
    },
  };
}

export function markerActorId(ui, fightState) {
  if (ui?.playing === true) {
    return fightState?.actor ?? null;
  }
  return ui?.viewedActorId ?? ui?.selected ?? null;
}
