import {
  CHARGING_DEFENDER_VE_PENALTY,
  CHARGE_TE_BONUS,
  OPEN_DEFENSE_BONUS,
  PINNED_DEFENSE_BONUS,
} from "./rule-constants.js";

export const ANGLE_NAMES = {
  front: "szemből",
  side: "oldalról",
  half_back: "félhátulról",
  back: "hátulról",
};

export const LOST_MODIFIER_NAMES = {
  weapon: "fegyver VÉ-je",
  shield: "pajzs VÉ-je",
};

export const BEHAVIOUR_NAMES = {
  still: "mozdulatlan",
  predictable: "kiszámítható",
  unpredictable: "kiszámíthatatlan",
};

export const BEHAVIOUR_BONUS = {
  still: 0,
  predictable: 10,
  unpredictable: 30,
};

export const OUTNUMBERED_VE_PENALTY = 5;
export const COVER_BONUS = 30;
export const TARGET_VE_BASE = 50;

export const STANCE_NAMES = {
  pinned: "helyhez kötve",
  prone: "fekve",
};

export function multiplierName(value) {
  if (value === 2) {
    return "kétszeres";
  }
  if (value === 3) {
    return "háromszoros";
  }
  return `${value}×`;
}

export function stanceNotes(data) {
  const notes = [];
  if (data.auto === "01") {
    notes.push("01: automatikus kudarc");
  }
  if (data.auto === "00") {
    notes.push("00: automatikus találat");
  }
  if (data.attacker_stance === "prone") {
    notes.push("támadó fekve: TÉ −20");
  }
  if (STANCE_NAMES[data.defender_stance]) {
    notes.push(`védő ${STANCE_NAMES[data.defender_stance]}: VÉ −10`);
  }
  return notes;
}

function lostModifierText(lost) {
  const names = lost.map((name) => LOST_MODIFIER_NAMES[name]).filter(Boolean);
  return names.length > 0 ? `${names.join(", ")} nélkül` : "";
}

function angleNote(data) {
  if (data.angle === undefined || data.angle === null || data.angle === "front") {
    return null;
  }
  const lost = lostModifierText(data.lost_modifiers ?? []);
  const angle = ANGLE_NAMES[data.angle] ?? data.angle;
  return lost.length > 0 ? `${angle}: ${lost}` : angle;
}

function rangedNotes(data) {
  const notes = [`távolság ${data.distance} láb`];
  const behaviour = BEHAVIOUR_NAMES[data.target_behavior] ?? data.target_behavior;
  const bonus = BEHAVIOUR_BONUS[data.target_behavior] ?? 0;
  if (bonus !== 0) {
    notes.push(`${behaviour} cél: VÉ +${bonus}`);
  }
  if (data.cover) {
    notes.push(`fedezék: VÉ +${COVER_BONUS}`);
  }
  return notes;
}

export function attackModifierNotes(data) {
  const notes = stanceNotes(data);
  const angle = angleNote(data);
  if (angle !== null) {
    notes.push(angle);
  }
  if ((data.outnumbered ?? 0) > 0) {
    notes.push(
      `Túlerő: ${data.outnumbered} többlettámadó, VÉ −${data.outnumbered * OUTNUMBERED_VE_PENALTY}`,
    );
  }
  if (data.defending === "open") {
    notes.push(`védő védekező harcban: VÉ +${OPEN_DEFENSE_BONUS}`);
  }
  if (data.defending === "pinned") {
    notes.push(`védő védekező harcban, helyhez kötve: VÉ +${PINNED_DEFENSE_BONUS}`);
  }
  if (data.defender_charged === true) {
    notes.push(`védő rohamozott: VÉ −${CHARGING_DEFENDER_VE_PENALTY}`);
  }
  if (data.charge) {
    notes.push(`roham: TÉ +${CHARGE_TE_BONUS}, ${multiplierName(data.multiplier ?? 1)} sebzés`);
  } else if ((data.multiplier ?? 1) !== 1) {
    notes.push(`${multiplierName(data.multiplier ?? 1)} sebzés`);
  }
  if (data.kind === "ranged") {
    notes.push(...rangedNotes(data));
  }
  return notes;
}
