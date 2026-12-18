import { directionBetween } from "./decision-model.js";
import { POTION_TIER_NAMES } from "./potion-model.js";

const NIGHT_LIGHTING = "night";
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
  const progress =
    msPerCell === null || !Number.isFinite(elapsed)
      ? 0
      : Math.max(0, (elapsed * STRAIGHT_STEP_COST) / msPerCell);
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
  return Object.hasOwn(reasons, id) ? reasons[id] : null;
}

function attackReason(state, id, selected) {
  const reasons = heroOptions(state, selected)?.attack ?? {};
  return Object.hasOwn(reasons, id) ? reasons[id] : null;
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

export function mergeExploreState(previous, message, selected = null) {
  const repeated =
    previous !== null &&
    previous !== undefined &&
    message !== null &&
    message !== undefined &&
    previous.request_id === message.request_id;
  return {
    repeated,
    state: message,
    selected: selectHero(message, initialSelection(message), selected),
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
    scene: { ...state.scene, lighting: NIGHT_LIGHTING },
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

export function exploreAbilityBar(state, moveMode = "walk") {
  const canEnterCombat = visibleGuards(state).length > 0;
  const mode = EXPLORE_MOVE_MODES.has(moveMode) ? moveMode : "walk";
  return [
    { id: "move", enabled: true, reason: null, mode },
    {
      id: "enter_combat",
      enabled: canEnterCombat,
      reason: canEnterCombat ? null : NO_VISIBLE_GUARD_REASON,
    },
  ];
}

export function exploreTargets(state, selected = state?.selected) {
  const targets = [];
  for (const object of state?.scene?.objects ?? []) {
    if (object.kind === "prop") {
      continue;
    }
    targets.push({
      kind: "object",
      id: object.id,
      name: object.name ?? object.id,
      cells: [copyCell(object.pos)],
      used: object.used === true,
      reason: interactReason(state, object.id, selected),
    });
  }
  for (const door of state?.scene?.doors ?? []) {
    if (door.open === true) {
      continue;
    }
    targets.push({
      kind: "door",
      id: door.id,
      name: door.name ?? door.id,
      cells: (door.cells ?? []).map(copyCell),
      reason: interactReason(state, door.id, selected),
    });
  }
  for (const fighter of state?.fighters ?? []) {
    if (fighter.side === NPC_SIDE) {
      if (fighter.alive === false || fighter.conscious === false) {
        continue;
      }
      const cell = targetCell(fighter.position);
      if (cell === null) {
        continue;
      }
      targets.push({
        kind: "npc",
        id: fighter.id,
        name: fighter.name,
        cells: [cell],
        reason: interactReason(state, fighter.id, selected),
      });
      continue;
    }
    if (fighter.side === HERO_SIDE) {
      if (fighter.id === selected || fighter.alive === false || fighter.conscious !== false) {
        continue;
      }
      if (!Object.hasOwn(heroOptions(state, selected)?.interact ?? {}, fighter.id)) {
        continue;
      }
      const cell = targetCell(fighter.position);
      if (cell === null) {
        continue;
      }
      targets.push({
        kind: "ally",
        id: fighter.id,
        name: fighter.name,
        cells: [cell],
        reason: interactReason(state, fighter.id, selected),
      });
      continue;
    }
    if (fighter.side !== ENEMY_SIDE) {
      continue;
    }
    if (fighter.alive === false || fighter.conscious === false) {
      continue;
    }
    const cell = targetCell(fighter.position);
    if (cell === null) {
      continue;
    }
    targets.push({
      kind: "guard",
      id: fighter.id,
      name: fighter.name,
      cells: [cell],
      reason: attackReason(state, fighter.id, selected),
    });
  }
  return targets;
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

export function intentFor(state, selected, cell, moveMode) {
  if (
    typeof selected !== "string" ||
    !Array.isArray(cell) ||
    cell.length !== 2 ||
    !EXPLORE_MOVE_MODES.has(moveMode)
  ) {
    return null;
  }
  const target = targetAt(state, cell, selected);
  if (target?.kind === "guard") {
    return { type: "attack", actor: selected, target: target.id };
  }
  const moves = heroOptions(state, selected)?.moves ?? {};
  if (!Object.hasOwn(moves, cellKey(cell))) {
    return null;
  }
  return { type: "move", actor: selected, dest: [cell[0], cell[1]], mode: moveMode };
}

export function rightClickIntent(state, selected, cell) {
  if (typeof selected !== "string" || !Array.isArray(cell) || cell.length !== 2) {
    return null;
  }
  const target = targetAt(state, cell, selected);
  if (
    target !== null &&
    (target.kind === "object" ||
      target.kind === "door" ||
      target.kind === "npc" ||
      target.kind === "ally") &&
    target.reason === null
  ) {
    return { type: "interact", actor: selected, target: target.id };
  }
  const fighter = (state?.fighters ?? []).find((candidate) => candidate.id === selected);
  const fighterCell = targetCell(fighter?.position);
  if (fighterCell !== null && sameCell(fighterCell, cell)) {
    return null;
  }
  return { type: "turn", actor: selected, target: [cell[0], cell[1]] };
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
  const target = targetAt(state, cell, selected);
  if (target === null) {
    return null;
  }
  if (target.kind === "guard") {
    return target.reason;
  }
  if (target.reason !== null) {
    return target.reason;
  }
  if (target.kind === "ally") {
    return `Jobb klikk: ${target.name} felrázása`;
  }
  return `Jobb klikk: ${target.name}`;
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

export function appendMissionEvents(previous, events) {
  const list = Array.isArray(events) ? events : [];
  return {
    sceneId: previous.sceneId,
    log: appendLog(previous.log, list),
    replayEvents: [...previous.replayEvents, ...list],
  };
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

export function exploreExtras(state, hover, selected = state?.selected) {
  const key = Array.isArray(hover) && hover.length === 2 ? cellKey(hover) : null;
  const moves = heroOptions(state, selected)?.moves ?? {};
  const path = key !== null && Object.hasOwn(moves, key) ? moves[key] : null;
  const guards = alertGuardIds(state);
  return {
    path: path === null ? null : path.map(copyCell),
    seen: (state?.seen ?? []).map(copyCell),
    cones: (state?.cones ?? [])
      .filter((cone) => !guards.known || guards.ids.has(cone.guard))
      .map((cone) => ({
        guard: cone.guard,
        cells: (cone.cells ?? []).map(copyCell),
      })),
    targets: exploreTargets(state, selected),
  };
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
    fighters[fighter.id] = {
      ...current,
      ...(hasPosition ? { pos: copyCell(fighter.position), motion: null } : {}),
      moving: fighter.moving ?? null,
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
  const gold = Number.isInteger(message?.gold) ? message.gold : 0;
  const title = DEBRIEF_TITLES[outcome];
  const headline = typeof message?.headline === "string" ? message.headline : "";
  const text = typeof message?.text === "string" && message.text !== "" ? message.text : "";
  const voice = Array.isArray(message?.voice)
    ? message.voice.filter((clip) => typeof clip === "string")
    : [];
  return {
    outcome,
    title,
    headline: headline === title ? "" : headline,
    text: text === "" ? (DEFAULT_DEBRIEF_TEXTS[outcome] ?? "") : text,
    money: `Ezüst: ${silver}, arany: ${gold}`,
    modifiers: Array.isArray(message?.modifiers) ? message.modifiers : [],
    voice,
  };
}

const INVENTORY_GROUPS = [
  ["key", "Kulcsok"],
  ["note", "Levelek"],
  ["other", "Egyéb tárgyak"],
];

function inventoryItem(raw) {
  return {
    id: String(raw.id),
    name: typeof raw.name === "string" ? raw.name : String(raw.id),
    description: typeof raw.description === "string" ? raw.description : "",
    text: typeof raw.text === "string" && raw.text !== "" ? raw.text : null,
    kind: raw.kind === "key" || raw.kind === "note" ? raw.kind : "other",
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
  if (left.length >= 4 && right.length >= 4 && (left.includes(right) || right.includes(left))) {
    return true;
  }
  const rightTokens = nameTokens(right);
  for (const token of nameTokens(left)) {
    if (rightTokens.has(token)) {
      return true;
    }
  }
  return false;
}

function findSpeaker(candidates, key) {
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

export function dialogueParticipants(fighters, speaker, playerSide) {
  const list = Array.isArray(fighters) ? fighters : [];
  const key = speakerKey(speaker);
  const heroes = list.filter((fighter) => fighter.side === playerSide);
  const heroSpeaker = findSpeaker(heroes, key);
  const npc = findSpeaker(
    list.filter((fighter) => fighter.side !== playerSide),
    key,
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
    if (fighter.side === playerSide) {
      continue;
    }
    const current = state?.fighters?.[fighter.id];
    const position = current?.pos ?? fighter.position;
    if (!Array.isArray(position) || position.length !== 2) {
      continue;
    }
    if (!visible.has(cellKey(position))) {
      hidden.add(fighter.id);
    }
  }
  return hidden;
}

export function createExploreStateGate() {
  let pending = null;
  return {
    offer(message, postpone = false) {
      if (postpone) {
        pending = message;
        return null;
      }
      pending = null;
      return message;
    },
    take() {
      const message = pending;
      pending = null;
      return message;
    },
    hasPending() {
      return pending !== null;
    },
    clear() {
      pending = null;
    },
  };
}

export function markerActorId(ui, fightState) {
  if (ui?.playing === true) {
    return fightState?.actor ?? null;
  }
  return ui?.viewedActorId ?? ui?.selected ?? null;
}
