import { accusative, sublative } from "./hungarian-model.js";
import { attackModifierNotes } from "./attack-notes-model.js";

const OVERHIT_RESULTS = new Set(["overhit", "overstrike"]);
const HIT_RESULTS = new Set(["hit", "overhit", "overstrike"]);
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
};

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

export function strikeCinematicKinds(attack) {
  const kinds = [];
  if (attackIsDoubleZero(attack)) {
    kinds.push("roll_00");
  }
  if (attackIsOverhit(attack)) {
    kinds.push("overhit");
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

function fighterName(fighters, id) {
  const fighter = fighterById(fighters, id);
  return fighter?.name ?? id;
}

function attackWeapon(attack, fighters) {
  const weaponId = eventData(attack).weapon;
  if (weaponId === null || weaponId === undefined) {
    return null;
  }
  const attacker = fighterById(fighters, attack?.actor);
  const weapons = Array.isArray(attacker?.weapons) ? attacker.weapons : [];
  return weapons.find((weapon) => weapon !== null && weapon?.id === weaponId) ?? null;
}

function attackHeader(attack, fighters) {
  const attacker = fighterName(fighters, attack?.actor);
  const target = fighterName(fighters, attack?.target);
  const data = eventData(attack);
  const weapon = attackWeapon(attack, fighters);
  if (data.charge === true) {
    return `${attacker} rohamozza ${accusative(target)}`;
  }
  if (data.kind === "ranged") {
    if (weapon?.kind === "thrown") {
      return `${attacker} céloz ${sublative(target)}`;
    }
    return `${attacker} lő ${sublative(target)}`;
  }
  return `${attacker} támadja ${accusative(target)}`;
}

function capitalise(text) {
  return typeof text === "string" && text.length > 0
    ? `${text.charAt(0).toUpperCase()}${text.slice(1)}`
    : text;
}

function attackFooter(attack) {
  const data = eventData(attack);
  const ranged = attackIsRanged(attack);
  const first = ranged ? `CÉ ${data.ce} · VÉ ${data.ve}` : `TÉ ${data.te} · VÉ ${data.ve}`;
  return [first, ...attackModifierNotes(data).map(capitalise)];
}

function damageFooter(attack, damage, fighters) {
  const data = eventData(damage);
  const weapon = attackWeapon(attack, fighters);
  const weaponName = capitalise(weapon?.name ?? "");
  const dice = typeof data.dice === "string" ? data.dice : "";
  const lines = [];
  if (weaponName !== "" || dice !== "") {
    lines.push(weaponName !== "" ? `${weaponName} ${dice}`.trim() : dice);
  }
  const multiplier = data.multiplier ?? 1;
  if (multiplier !== 1) {
    lines[0] = lines.length > 0 ? `${lines[0]} × ${multiplier}` : `× ${multiplier}`;
  }
  if (data.sfe_ignored) {
    lines.push("A páncél nem számít");
  } else if ((data.sfe ?? 0) > 0) {
    lines.push(`Páncél: SFÉ −${data.sfe}`);
  }
  return lines;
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
    header: attackHeader(fields.attack, fields.fighters),
    footer: isDamageKind(kind)
      ? damageFooter(fields.attack, fields.damage, fields.fighters)
      : attackFooter(fields.attack),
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
    fighters: fighters ?? null,
  };
  if (isDamageKind(kind)) {
    return damageDescriptor(kind, fields);
  }
  return rollDescriptor(kind, fields);
}

