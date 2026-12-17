const OVERHIT_RESULTS = new Set(["overhit", "overstrike"]);
const HIT_RESULTS = new Set(["hit", "overhit", "overstrike"]);
const INCAPACITATING_STATES = new Set(["dead", "unconscious"]);
const INCAPACITATING_PARTS = new Set(["head", "torso", "weapon_arm"]);

const KIND_META = {
  overhit: {
    title: "Túlütés!",
    subtitle: "A csapás ereje megduplázódik.",
    durationMs: 3000,
    icon: "sword",
  },
  roll_00: {
    title: "100!",
    subtitle: "Dupla nulla — a találat automatikus.",
    durationMs: 3000,
    icon: null,
  },
  archery: {
    title: "Íjászszabály!",
    subtitle: "A legnagyobb sebzéskocka újradobható.",
    durationMs: 2600,
    icon: null,
  },
  finishing_move: {
    title: "Végső csapás!",
    subtitle: "Lassítás — a harc véget ér.",
    durationMs: 3600,
    icon: "sword",
  },
};

function toEventList(events) {
  if (events === null || events === undefined) {
    return [];
  }
  if (!Array.isArray(events)) {
    return typeof events === "object" ? [events] : [];
  }
  return events.filter((event) => event !== null && event !== undefined && typeof event === "object");
}

function eventData(event) {
  if (event === null || event === undefined || typeof event !== "object") {
    return {};
  }
  return event.data !== null && typeof event.data === "object" ? event.data : {};
}

function toCell(raw) {
  if (!Array.isArray(raw) || raw.length < 2) {
    return null;
  }
  const x = Number(raw[0]);
  const y = Number(raw[1]);
  return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null;
}

function positionOf(fighter) {
  if (fighter === null || fighter === undefined || typeof fighter !== "object") {
    return null;
  }
  return toCell(fighter.position ?? fighter.pos);
}

function fighterById(fighters, id) {
  if (fighters === null || fighters === undefined || id === null || id === undefined) {
    return null;
  }
  if (Array.isArray(fighters)) {
    return fighters.find((fighter) => fighter !== null && fighter.id === id) ?? null;
  }
  if (typeof fighters === "object") {
    return fighters[id] ?? null;
  }
  return null;
}

function eventFocus(event) {
  if (event === null || event === undefined || typeof event !== "object") {
    return null;
  }
  const data = eventData(event);
  return toCell(
    event.pos ?? event.position ?? event.cell ?? data.pos ?? data.position ?? data.cell,
  );
}

function resolveCell(fighters, id, fallback) {
  return positionOf(fighterById(fighters, id)) ?? fallback ?? null;
}

function focusOf(attackerCell, defenderCell) {
  if (attackerCell !== null && defenderCell !== null) {
    return [
      (attackerCell[0] + defenderCell[0]) / 2,
      (attackerCell[1] + defenderCell[1]) / 2,
    ];
  }
  return defenderCell ?? attackerCell;
}

function attackRoll(event) {
  const data = eventData(event);
  if (Number.isFinite(data.roll)) {
    return data.roll;
  }
  if (Number.isFinite(event.roll)) {
    return event.roll;
  }
  return null;
}

function attackResult(event) {
  const data = eventData(event);
  return data.result ?? event.result ?? null;
}

function attackAuto(event) {
  const data = eventData(event);
  return data.auto ?? event.auto ?? null;
}

function attackKind(event) {
  const data = eventData(event);
  return data.kind ?? event.kind ?? null;
}

function attackIsOverhit(event) {
  return OVERHIT_RESULTS.has(attackResult(event));
}

function attackIsDoubleZero(event) {
  const roll = attackRoll(event);
  return roll === 100 || roll === 0 || attackAuto(event) === "00";
}

function attackIsRanged(event) {
  return attackKind(event) === "ranged";
}

function pairedDamage(events, attackIndex, attack) {
  for (let index = attackIndex + 1; index < events.length; index += 1) {
    const candidate = events[index];
    if (candidate.type !== "damage") {
      continue;
    }
    if (candidate.actor === attack.actor && candidate.target === attack.target) {
      return candidate;
    }
  }
  return (
    events.find(
      (candidate) =>
        candidate.type === "damage" &&
        candidate.actor === attack.actor &&
        candidate.target === attack.target,
    ) ?? null
  );
}

export function parseDamageDice(damageEvent) {
  if (damageEvent === null || damageEvent === undefined) {
    return null;
  }
  const data = eventData(damageEvent);
  const diceText = typeof data.dice === "string" ? data.dice : "";
  const sidesMatch = /[kKdD](\d+)/.exec(diceText);
  const sides = sidesMatch === null ? null : Number(sidesMatch[1]);
  const rolls = Array.isArray(data.rolls)
    ? data.rolls
        .filter((value) => Number.isFinite(value))
        .map((value) => Math.round(value))
        .filter((value) => value >= 1 && value <= sides)
    : [];
  if ((sides !== 6 && sides !== 10) || rolls.length === 0) {
    return null;
  }
  return rolls.map((value) => ({
    sides,
    value,
    label: String(value),
    tag: `K${sides}`,
  }));
}

export function splitPercentileRoll(roll) {
  if (roll === null || roll === undefined) {
    return { tens: null, ones: null, total: null, isDoubleZero: false };
  }
  const numeric = Number(roll);
  if (!Number.isFinite(numeric)) {
    return { tens: null, ones: null, total: null, isDoubleZero: false };
  }
  const value = Math.round(numeric);
  if (value <= 0 || value >= 100) {
    return { tens: "00", ones: "0", total: 100, isDoubleZero: true };
  }
  return {
    tens: String(Math.floor(value / 10) * 10).padStart(2, "0"),
    ones: String(value % 10),
    total: value,
    isDoubleZero: false,
  };
}

export function damageExploded(damage) {
  if (damage === null || damage === undefined) {
    return false;
  }
  const data = eventData(damage);
  if (typeof data.dice !== "string") {
    return false;
  }
  const countMatch = /(\d*)[kKdD]/.exec(data.dice);
  if (countMatch === null) {
    return false;
  }
  const count = countMatch[1] === "" ? 1 : Number(countMatch[1]);
  const rolls = Array.isArray(data.rolls) ? data.rolls : [];
  return rolls.length > count;
}

export function strikeCinematicKinds(attack, isFinishing) {
  const kinds = [];
  if (attackIsDoubleZero(attack)) {
    kinds.push("roll_00");
  }
  if (attackIsOverhit(attack)) {
    kinds.push("overhit");
  }
  if (isFinishing === true) {
    kinds.push("finishing_move");
  }
  return kinds;
}

function buildCinematic(kind, fields) {
  const meta = KIND_META[kind];
  const split = splitPercentileRoll(fields.roll);
  const attackerCell = fields.attackerCell ?? null;
  const defenderCell = fields.defenderCell ?? null;
  const damageMode = kind === "archery";
  const dice = damageMode ? parseDamageDice(fields.damage) : null;
  const percentile = damageMode ? null : split;
  return {
    kind,
    title: meta.title,
    subtitle: meta.subtitle,
    icon: meta.icon,
    roll: split.total === null ? null : fields.roll,
    k100Value: percentile === null ? null : percentile.total,
    tens: percentile === null ? null : percentile.tens,
    ones: percentile === null ? null : percentile.ones,
    isDoubleZero: percentile === null ? false : percentile.isDoubleZero,
    diceMode: dice !== null ? "damage" : damageMode ? "none" : "percentile",
    dice,
    attackerCell,
    defenderCell,
    focus: focusOf(attackerCell, defenderCell),
    isRanged: fields.isRanged === true,
    actorId: fields.actorId ?? null,
    targetId: fields.targetId ?? null,
    durationMs: meta.durationMs,
  };
}

export function cinematicFor(kind, { attack, damage = null, fighters = null }) {
  const actorId = attack.actor ?? null;
  const targetId = attack.target ?? damage?.target ?? null;
  return buildCinematic(kind, {
    roll: attackRoll(attack),
    damage,
    attackerCell: resolveCell(fighters, attack.actor, eventFocus(attack)),
    defenderCell: resolveCell(fighters, attack.target ?? damage?.target, null),
    isRanged: attackIsRanged(attack),
    actorId,
    targetId,
  });
}

function stateChangeTarget(event) {
  return event.actor ?? eventData(event).target ?? null;
}

function isIncapacitating(event) {
  if (event.type !== "state_change") {
    return false;
  }
  const data = eventData(event);
  if (INCAPACITATING_STATES.has(data.state)) {
    return true;
  }
  if (data.state === "severed" || data.state === "paralysed" || data.state === "paralyzed") {
    return data.part === null || data.part === undefined || INCAPACITATING_PARTS.has(data.part);
  }
  return false;
}

function combatEndEvent(events) {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    if (events[index].type === "combat_end") {
      return events[index];
    }
  }
  return null;
}

function combatEndsWithKill(events, context) {
  const end = combatEndEvent(events);
  if (context.isCombatEnd !== true && end === null) {
    return false;
  }
  if (end === null) {
    return true;
  }
  const kind = eventData(end).kind;
  return kind === null || kind === undefined || kind === "win" || kind === "draw";
}

export function finishingAttackIndex(events, context = {}) {
  const list = toEventList(events);
  const settings = context ?? {};
  if (!combatEndsWithKill(list, settings)) {
    return -1;
  }
  const incapacitated = list.filter(isIncapacitating);
  if (incapacitated.length === 0) {
    return -1;
  }
  for (let index = list.length - 1; index >= 0; index -= 1) {
    const candidate = list[index];
    if (candidate.type !== "attack" || !HIT_RESULTS.has(attackResult(candidate))) {
      continue;
    }
    const damage = pairedDamage(list, index, candidate);
    const candidateTarget = candidate.target ?? damage?.target ?? null;
    if (
      candidateTarget !== null &&
      incapacitated.some((event) => stateChangeTarget(event) === candidateTarget)
    ) {
      return index;
    }
  }
  return -1;
}

