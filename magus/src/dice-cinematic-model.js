const OVERHIT_RESULTS = new Set(["overhit", "overstrike"]);
const HIT_RESULTS = new Set(["hit", "overhit", "overstrike"]);
const INCAPACITATING_STATES = new Set(["dead", "unconscious"]);
const INCAPACITATING_PARTS = new Set(["head", "torso", "weapon_arm"]);
const ARCHERY_COMBO_KIND = /^archery_x(\d+)$/;
const ARCHERY_TRIGGER = 6;
export const MAX_ANIMATED_DICE = 5;

const KIND_META = {
  attack_roll: {
    title: "Támadódobás",
    subtitle: "",
    durationMs: 1800,
    icon: null,
  },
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
  damage_roll: {
    title: "Sebzés",
    subtitle: "",
    durationMs: 2400,
    icon: null,
  },
  archery: {
    title: "Íjászszabály!",
    subtitle: "",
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

function damageDiceCount(damage) {
  const data = eventData(damage);
  if (typeof data.dice !== "string") {
    return null;
  }
  const countMatch = /(\d*)[kKdD]/.exec(data.dice);
  if (countMatch === null) {
    return null;
  }
  return countMatch[1] === "" ? 1 : Number(countMatch[1]);
}

export function damageExploded(damage) {
  const count = damageDiceCount(damage);
  if (count === null) {
    return false;
  }
  const rolls = eventData(damage).rolls;
  return Array.isArray(rolls) && rolls.length > count;
}

function countSixes(dice) {
  return dice.filter((die) => die.value === ARCHERY_TRIGGER).length;
}

function diceSum(dice) {
  return dice.reduce((total, die) => total + die.value, 0);
}

function archeryTitle(combo) {
  return combo >= 2 ? `Íjászszabály combo x${combo}!` : "Íjászszabály!";
}

function archeryKind(combo) {
  return combo >= 2 ? `archery_x${combo}` : "archery";
}

export function damageDiceRounds(damage) {
  const dice = parseDamageDice(damage);
  const count = damageDiceCount(damage);
  if (dice === null || count === null || count <= 0) {
    return [];
  }
  const baseDice = dice.slice(0, count);
  if (baseDice.length === 0) {
    return [];
  }
  const remaining = dice.slice(count);
  let sixes = countSixes(baseDice);
  let combo = sixes >= 2 ? sixes : 1;
  const rounds = [
    {
      kind: "damage_roll",
      combo: null,
      title: KIND_META.damage_roll.title,
      dice: baseDice,
      sum: diceSum(baseDice),
    },
  ];
  while (remaining.length > 0 && sixes > 0) {
    const roundDice = remaining.splice(0, Math.min(sixes, remaining.length));
    rounds.push({
      kind: archeryKind(combo),
      combo,
      title: archeryTitle(combo),
      dice: roundDice,
      sum: diceSum(roundDice),
    });
    sixes = countSixes(roundDice);
    combo += 1;
  }
  return rounds;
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
  if (kinds.length === 0) {
    kinds.push("attack_roll");
  }
  return kinds;
}

export function damageCinematicKinds(attack, damage) {
  if (!HIT_RESULTS.has(attackResult(attack))) {
    return [];
  }
  return damageDiceRounds(damage).map((round) => round.kind);
}

function kindMeta(kind) {
  if (KIND_META[kind] !== undefined) {
    return KIND_META[kind];
  }
  return ARCHERY_COMBO_KIND.test(kind) ? KIND_META.archery : KIND_META.attack_roll;
}

function isArcheryKind(kind) {
  return kind === "archery" || ARCHERY_COMBO_KIND.test(kind);
}

function isDamageKind(kind) {
  return kind === "damage_roll" || isArcheryKind(kind);
}

function roundForKind(kind, damage) {
  const rounds = damageDiceRounds(damage);
  if (kind === "damage_roll") {
    return rounds[0] ?? null;
  }
  const combo = archeryComboForKind(kind);
  if (combo === null) {
    return null;
  }
  return rounds.find((round) => round.combo === combo) ?? null;
}

function attackRollSubtitle(attack) {
  return HIT_RESULTS.has(attackResult(attack)) ? "Talált!" : "Mellé!";
}

function damageSubtitle(isArchery, sum) {
  return isArchery ? `+${sum} sebzés.` : `Összesen ${sum} sebzés.`;
}

function baseDescriptor(kind, fields) {
  const meta = kindMeta(kind);
  const attackerCell = fields.attackerCell ?? null;
  const defenderCell = fields.defenderCell ?? null;
  return {
    kind,
    title: meta.title,
    subtitle: meta.subtitle,
    icon: meta.icon,
    roll: null,
    k100Value: null,
    tens: null,
    ones: null,
    isDoubleZero: false,
    diceMode: "none",
    dice: null,
    attackerCell,
    defenderCell,
    focus: focusOf(attackerCell, defenderCell),
    isRanged: fields.isRanged === true,
    actorId: fields.actorId ?? null,
    targetId: fields.targetId ?? null,
    durationMs: meta.durationMs,
  };
}

function archeryComboForKind(kind) {
  if (kind === "archery") {
    return 1;
  }
  const match = ARCHERY_COMBO_KIND.exec(kind);
  return match === null ? null : Number(match[1]);
}

function rollDescriptor(kind, fields) {
  const descriptor = baseDescriptor(kind, fields);
  const split = splitPercentileRoll(fields.roll);
  descriptor.subtitle =
    kind === "attack_roll" ? attackRollSubtitle(fields.attack) : descriptor.subtitle;
  descriptor.roll = split.total === null ? null : fields.roll;
  descriptor.k100Value = split.total;
  descriptor.tens = split.tens;
  descriptor.ones = split.ones;
  descriptor.isDoubleZero = split.isDoubleZero;
  descriptor.diceMode = "percentile";
  descriptor.dice = null;
  return descriptor;
}

function damageDescriptor(kind, fields) {
  const descriptor = baseDescriptor(kind, fields);
  const archery = isArcheryKind(kind);
  const round = roundForKind(kind, fields.damage);
  if (round === null) {
    if (archery) {
      descriptor.title = archeryTitle(archeryComboForKind(kind) ?? 1);
    }
    return descriptor;
  }
  const shown = round.dice.slice(0, MAX_ANIMATED_DICE);
  descriptor.title = round.title;
  descriptor.subtitle = damageSubtitle(archery, round.sum);
  descriptor.diceMode = shown.length > 0 ? "damage" : "none";
  descriptor.dice = shown.length > 0 ? shown : null;
  return descriptor;
}

export function cinematicFor(kind, { attack, damage = null, fighters = null }) {
  const fields = {
    attack,
    damage,
    roll: attackRoll(attack),
    attackerCell: resolveCell(fighters, attack.actor, eventFocus(attack)),
    defenderCell: resolveCell(fighters, attack.target ?? damage?.target, null),
    isRanged: attackIsRanged(attack),
    actorId: attack.actor ?? null,
    targetId: attack.target ?? damage?.target ?? null,
  };
  if (isDamageKind(kind)) {
    return damageDescriptor(kind, fields);
  }
  return rollDescriptor(kind, fields);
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

