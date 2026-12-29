import { statusBadges } from "./hud.js";
import {
  aimAndLightNotes,
  ANGLE_NAMES,
  attackModifierNotes,
  BEHAVIOUR_BONUS,
  BEHAVIOUR_NAMES,
  COVER_BONUS,
  multiplierName,
  overstrikeNote,
  STANCE_NAMES,
  stanceNotes,
  TARGET_VE_BASE,
  TWO_WEAPON_STANCE_NAMES,
} from "./attack-notes-model.js";
import { POTION_TIER_NAMES } from "./potion-model.js";
import { OPEN_DEFENSE_BONUS, PINNED_DEFENSE_BONUS } from "./rule-constants.js";

const SOURCES = {
  initiative: "könyv 170",
  move: "könyv 168",
  turn: "spec 5.2",
  weapon_draw: "könyv 168",
  action: "házi szabály",
  delay: "házi szabály",
  defend: "könyv 174",
  aim: "könyv 136",
  silent_kill: "házi szabály",
  attack: "könyv 171, 173",
  ranged_attack: "könyv 168, 171, 199",
  hit_location: "könyv 174",
  damage: "könyv 173–174, 177",
  armor_wear: "könyv 211–214",
  state_change: "könyv 173–174, 177",
  attribute_check: "könyv 11, 177",
  potion_drink: "házi szabály",
  power_use: "könyv 218",
  meditate: "házi szabály",
  pray: "házi szabály",
  power_resist: "könyv 218",
  magic_damage: "könyv 218",
  cast_start: "könyv 218",
  cast_broken: "könyv 218",
  hazard_start: "házi szabály",
  hazard_damage: "házi szabály",
  hazard_end: "házi szabály",
  gather_fire: "házi szabály",
};

const POOL_LABELS = {
  psi: "Ψp",
  grace: "Kegy",
  mana: "Mp",
};

const POWER_BROKEN_REASONS = {
  damage: "sebzés miatt megszakadt",
  target_lost: "célpont elveszett",
  incapacitated: "cselekvésképtelen lett",
  combat_end: "a harc végével megszűnt",
  suppressed: "Zavarás miatt megszakadt",
};

const HAZARD_ELEMENTS = {
  fire: "tűz",
  lightning: "villám",
  none: "semleges",
};

function poolLabel(pool) {
  return typeof pool === "string" && Object.hasOwn(POOL_LABELS, pool) ? POOL_LABELS[pool] : "";
}

function hazardElement(element) {
  return typeof element === "string" && Object.hasOwn(HAZARD_ELEMENTS, element)
    ? HAZARD_ELEMENTS[element]
    : "";
}

const COMPASS = {
  n: "É",
  ne: "ÉK",
  e: "K",
  se: "DK",
  s: "D",
  sw: "DNy",
  w: "Ny",
  nw: "ÉNy",
};

const MOVE_MODE_NAMES = {
  walk: "séta",
  sprint: "rohanás",
};

const PART_NAMES = {
  head: "fej",
  torso: "törzs",
  weapon_arm: "fegyverforgató kar",
  off_arm: "másik kar",
  left_leg: "bal láb",
  right_leg: "jobb láb",
};

const STATE_NAMES = {
  unconscious: "eszméletét veszti",
  conscious: "magához tér",
  dead: "meghal",
  paralysed: "lesérült",
  severed: "súlyosan lesérült",
};

const ATTACK_RESULTS = {
  miss: "nem talál",
  hit: "talál",
  overstrike: "Túlütés",
};

const SKILL_REASON_LABELS = {
  stealth: "lopakodás",
  lockpick: "zárnyitás",
  pickpocket: "zsebmetszés",
  lockpick_noise: "zajpróba",
};

const GUARD_STATUS_RESULTS = {
  alert: "riadóztat",
  investigating: "gyanút fog",
  unalert: "nyugalomban",
};

const GUARD_REASON_LABELS = {
  stealth: "lopakodás",
  lockpick: "zárnyitás",
  lockpick_noise: "zajpróba",
  force_open: "erővel feszítés",
  pickpocket: "zsebmetszés",
  combat: "harc",
  sprint: "rohanás",
};

const TWO_WEAPON_STANCE_LABELS = {
  base: "Alapállás",
  repeat: "Ismétlő csel",
  double_defence: "Kettős védelem",
};

function nameOf(names, id) {
  return names.get(id) ?? id;
}

function partName(part) {
  return PART_NAMES[part] ?? part;
}

function attackDice(data) {
  return `k100=${data.roll}`;
}

function attackRelation(data) {
  return data.total >= data.ve ? "≥" : "<";
}

function attackOverstrikeCalc(data) {
  if (data.result !== "overstrike") {
    return "";
  }
  let calc = ` (+${data.total - data.ve} → Túlütés)`;
  if (Number.isInteger(data.overstrike_margin)) {
    calc += ` (Δ ≥ ${data.overstrike_margin})`;
  }
  return calc;
}

function orvtamadasNote(data) {
  const orvtamadas = data?.orvtamadas;
  if (orvtamadas === null || typeof orvtamadas !== "object") {
    return null;
  }
  const cond = orvtamadas.condition === "rear" ? "hátulról" : "meglepetés";
  return `orvtámadás (${orvtamadas.degree}. fok, ${cond}, +${orvtamadas.dice})`;
}

function orvtamadasDamageNote(data) {
  const orvtamadas = data?.orvtamadas;
  if (orvtamadas === null || typeof orvtamadas !== "object") {
    return null;
  }
  const rolls = Array.isArray(orvtamadas.rolls) ? orvtamadas.rolls.join("+") : "";
  const detail = rolls === "" ? `${orvtamadas.dice}` : `${orvtamadas.dice}: ${rolls}`;
  return `orvtámadás +${orvtamadas.bonus} (${detail})`;
}

function attackFlagNotes(data) {
  const notes = [];
  if (data.attacker_rage === true) {
    notes.push("tomboló harci láz");
  }
  if (data.attacker_surprise === true) {
    notes.push("meglepetés: TÉ +30");
  }
  if (typeof data.two_weapon_stance === "string") {
    notes.push(
      `kétkezes harc: ${TWO_WEAPON_STANCE_NAMES[data.two_weapon_stance] ?? data.two_weapon_stance}`,
    );
  }
  if (Number.isInteger(data.repeat_bonus) && data.repeat_bonus > 0) {
    notes.push(`ismétlő csel: TÉ +${data.repeat_bonus}`);
  }
  const orvtamadas = orvtamadasNote(data);
  if (orvtamadas !== null) {
    notes.push(orvtamadas);
  }
  return notes;
}

function meleeAttackCalc(data) {
  let calc = `${data.roll} + TÉ ${data.te} = ${data.total} ${attackRelation(data)} VÉ ${data.ve}`;
  calc += attackOverstrikeCalc(data);
  for (const note of attackModifierNotes(data)) {
    calc += ` (${note})`;
  }
  return calc;
}

function rangedAttackCalc(data) {
  const behaviour = BEHAVIOUR_NAMES[data.target_behavior] ?? data.target_behavior;
  const bonus = BEHAVIOUR_BONUS[data.target_behavior] ?? 0;
  let calc = `${data.roll} + CÉ ${data.ce} = ${data.total} ${attackRelation(data)} VÉ ${data.ve}`;
  let sum = `${data.distance} + ${TARGET_VE_BASE} + ${bonus} (${behaviour})`;
  if (data.cover) {
    sum += ` + ${COVER_BONUS} (fedezék)`;
  }
  if (data.defending === "open") {
    sum += ` + ${OPEN_DEFENSE_BONUS} (védekező harc)`;
  } else if (data.defending === "pinned") {
    sum += ` + ${PINNED_DEFENSE_BONUS} (védekező harc, helyhez kötve)`;
  }
  calc += ` (${sum} = ${data.ve})`;
  calc += attackOverstrikeCalc(data);
  for (const note of stanceNotes(data)) {
    calc += ` (${note})`;
  }
  for (const note of aimAndLightNotes(data)) {
    calc += ` (${note})`;
  }
  for (const note of attackFlagNotes(data)) {
    calc += ` (${note})`;
  }
  return calc;
}

function attackCalc(data) {
  return data.kind === "ranged" ? rangedAttackCalc(data) : meleeAttackCalc(data);
}

function attackBadges(data) {
  const badges = [];
  if (data.kind === "ranged") {
    badges.push("távolsági");
  }
  if (data.auto === "01" || data.auto === "00") {
    badges.push(data.auto);
  }
  const overstrike = overstrikeNote(data);
  if (overstrike !== null) {
    badges.push(overstrike);
  }
  if (data.simultaneous) {
    badges.push("egyszerre");
  }
  if (data.attacker_stance === "prone") {
    badges.push("támadó fekve");
  }
  if (STANCE_NAMES[data.defender_stance]) {
    badges.push(`védő ${STANCE_NAMES[data.defender_stance]}`);
  }
  if (data.kind !== "ranged" && data.angle !== undefined && data.angle !== null && data.angle !== "front") {
    badges.push(ANGLE_NAMES[data.angle] ?? data.angle);
  }
  if ((data.outnumbered ?? 0) > 0) {
    badges.push("Túlerő");
  }
  if (data.charge) {
    badges.push("roham");
  }
  if (data.charge && (data.multiplier ?? 1) > 1) {
    badges.push(`${multiplierName(data.multiplier ?? 1)} sebzés`);
  }
  if (data.attacker_rage === true) {
    badges.push("tomboló harci láz");
  }
  if (data.attacker_surprise === true) {
    badges.push("meglepetés");
  }
  if (typeof data.two_weapon_stance === "string") {
    badges.push(
      `kétkezes harc: ${TWO_WEAPON_STANCE_NAMES[data.two_weapon_stance] ?? data.two_weapon_stance}`,
    );
  }
  if (Number.isInteger(data.repeat_bonus) && data.repeat_bonus > 0) {
    badges.push(`ismétlő csel: TÉ +${data.repeat_bonus}`);
  }
  const orvtamadas = orvtamadasNote(data);
  if (orvtamadas !== null) {
    badges.push(orvtamadas);
  }
  return badges;
}

function cellText(cell) {
  return `(${cell[0]},${cell[1]})`;
}

function compass(direction) {
  return COMPASS[direction] ?? direction;
}

function moveCalc(data) {
  const route = (data.path ?? []).map(cellText).join(" → ");
  const mode = MOVE_MODE_NAMES[data.mode] ?? data.mode;
  return `${route} · ${mode}, irány ${compass(data.facing)}`;
}

function moveResult(data) {
  if (data.reason === "push") {
    return "hátralökve";
  }
  return data.charge ? "roham" : MOVE_MODE_NAMES[data.mode] ?? data.mode;
}

function turnCalc(data) {
  return `${compass(data.from)} → ${compass(data.to)}`;
}

function weaponDrawCalc(data, weapons) {
  return weapons.get(data.weapon) ?? data.weapon;
}

function initiativeDice(data, names) {
  return Object.entries(data.rolls)
    .map(([id, roll]) => `${nameOf(names, id)} k10=${roll.roll}`)
    .join(" · ");
}

function initiativeCalc(data) {
  return Object.values(data.rolls)
    .map((roll) => {
      const calc = `${roll.roll} + KÉ ${roll.ke} = ${roll.total}`;
      return roll.stance === "pinned" ? `${calc} (helyhez kötve: KÉ −10)` : calc;
    })
    .join("; ");
}

function initiativeResult(data, names) {
  const first = data.groups[0] ?? [];
  if (first.length > 1) {
    return "egyszerre cselekednek";
  }
  return `${first.map((id) => nameOf(names, id)).join(", ")} kezd`;
}

function initiativeBadges(data) {
  const badges = [];
  const rolls = Object.values(data.rolls);
  if (rolls.some((roll) => roll.forced_last && roll.stance !== "prone")) {
    badges.push("utolsóként (Ép)");
  }
  if (rolls.some((roll) => roll.stance === "prone")) {
    badges.push("utolsóként (fekve)");
  }
  if (rolls.some((roll) => roll.stance === "pinned")) {
    badges.push("helyhez kötve");
  }
  if ((data.groups[0] ?? []).length > 1) {
    badges.push("egyszerre");
  }
  return badges;
}

function damageDice(data) {
  return `${data.dice}: ${data.rolls.join("+")}`;
}

function damageCalc(data) {
  let calc = data.sfe_ignored
    ? `${data.raw} (SFÉ nem számít)`
    : `${data.raw} − SFÉ ${data.sfe}`;
  calc += ` = ${data.final}`;
  if (data.pool === "ep") {
    calc += " Ép";
    if (data.extra_ep > 0) {
      calc += ` +${data.extra_ep} Ép`;
    }
    calc += ` → +${data.fp_loss} Fp`;
  } else if (data.pool === "fp") {
    calc += " Fp";
    if (data.extra_ep > 0) {
      calc += `, +${data.extra_ep} Ép (+${data.fp_loss - data.final} Fp) a 00 miatt`;
    }
  } else {
    calc += " (a páncél felfogja)";
  }
  const orvtamadas = orvtamadasDamageNote(data);
  if (orvtamadas !== null) {
    calc += ` (${orvtamadas})`;
  }
  return calc;
}

function damageResult(data) {
  if (data.pool === "ep") {
    return "Ép-sebzés";
  }
  if (data.pool === "fp") {
    return "Fp-sebzés";
  }
  return "felfogva";
}

function damageBadges(data) {
  return data.ep_loss > 0 ? ["Ép-veszteség"] : [];
}

function armorCalc(data) {
  const sfe = Number.isInteger(data.sfe_before)
    ? `SFÉ ${data.sfe_before} → ${data.sfe_after}`
    : `SFÉ ${data.sfe_after}`;
  return `STP −${data.stp_loss} → ${data.stp_after}, ${sfe}`;
}

function armorResult(data) {
  return data.destroyed ? "megsemmisült" : "kopik";
}

function hitLocationResult(data) {
  return partName(data.part);
}

function stateCalc(data) {
  return data.part === null ? "" : partName(data.part);
}

function combatEndResult(data, names) {
  if (data.kind === "win") {
    return `${nameOf(names, data.winner)} győzött (${data.rounds}. kör)`;
  }
  if (data.kind === "draw") {
    return `döntetlen (${data.rounds}. kör)`;
  }
  return `nem dőlt el (${data.rounds}. kör)`;
}

function attributeCheckCalc(data) {
  const relation = data.success ? "≤" : ">";
  let calc = `${data.roll} ${relation} ${data.limit}`;
  if (Number.isInteger(data.value)) {
    const base = data.value - 10;
    const modifier = data.limit - base;
    if (modifier === 0) {
      calc += ` (${data.value} − 10)`;
    } else {
      calc += ` (${data.value} − 10 ${modifier > 0 ? "+" : "−"} ${Math.abs(modifier)})`;
    }
  }
  return calc;
}

function attributeCheckBadges(data) {
  return data.retry === true ? ["újradobás"] : [];
}

function stanceChangeCalc(data, weapons) {
  const weaponId = data.defence_weapon;
  if (weaponId === null || weaponId === undefined) {
    return "";
  }
  return `védekező fegyver: ${weapons.get(weaponId) ?? weaponId}`;
}

function stanceChangeResult(data) {
  return TWO_WEAPON_STANCE_LABELS[data.stance] ?? data.stance;
}

function rageCalc(data) {
  if (data.active === true) {
    return Number.isInteger(data.rounds) ? `${data.rounds} kör` : "";
  }
  return "harci láz letelt";
}

function rageResult(data) {
  return data.active === true ? "tomboló harci láz" : "kijózanul";
}

function repeatFeintCalc(data) {
  return `+${data.bonus} TÉ a következő támadásra`;
}

function potionCalc(data) {
  const tier =
    typeof data.name === "string" && data.name !== ""
      ? data.name
      : (POTION_TIER_NAMES[data.tier] ?? data.tier);
  const gains = [];
  if (data.ep_gained > 0) {
    gains.push(`+${data.ep_gained} Ép`);
  }
  if (data.fp_gained > 0) {
    gains.push(`+${data.fp_gained} Fp`);
  }
  if (Number.isInteger(data.mp_gained) && data.mp_gained > 0) {
    gains.push(`+${data.mp_gained} Mp`);
  }
  if (Number.isInteger(data.health_drain) && data.health_drain > 0) {
    gains.push(`Egészség -${data.health_drain}`);
  }
  return `${tier}: ${gains.length > 0 ? gains.join(", ") : "hatás nélkül"}`;
}

function potionBadges(data) {
  return (data.cured ?? []).length > 0 ? ["lesérülés gyógyult"] : [];
}

function powerUseCalc(data) {
  const parts = [];
  const label = poolLabel(data.pool);
  if (data.hidden !== true && Number.isInteger(data.cost) && data.cost > 0) {
    parts.push(label === "" ? `−${data.cost}` : `${label} −${data.cost}`);
  }
  const effect =
    typeof data.name === "string" && data.name.length > 0 ? data.name : data.power;
  if (typeof effect === "string" && effect.length > 0) {
    parts.push(effect);
  }
  if (Number.isInteger(data.attribute_points) && data.attribute_points > 0) {
    parts.push(
      typeof data.attribute === "string" && data.attribute.length > 0
        ? `${data.attribute} +${data.attribute_points}`
        : `+${data.attribute_points}`,
    );
  }
  if (Number.isInteger(data.te_bonus) && data.te_bonus > 0) {
    parts.push(`+${data.te_bonus} TÉ`);
  }
  return parts.join(" · ");
}

function powerUseResult(data) {
  if (data.reason === "expired") {
    return "lejárt";
  }
  if (data.reason === "broken") {
    return "megszakadt";
  }
  if (data.reason === "combat_end") {
    return "harc vége";
  }
  return data.active === true ? "aktív" : "inaktív";
}

function meditateCalc(data) {
  if (!Number.isInteger(data.points_before) || !Number.isInteger(data.points_after)) {
    return "";
  }
  const label = poolLabel(data.pool);
  return label === ""
    ? `${data.points_before} → ${data.points_after}`
    : `${label} ${data.points_before} → ${data.points_after}`;
}

function gatherFireCalc(data) {
  const parts = [];
  if (Number.isInteger(data.psi_before) && Number.isInteger(data.psi_after)) {
    parts.push(`Ψp ${data.psi_before} → ${data.psi_after}`);
  }
  if (Number.isInteger(data.points_before) && Number.isInteger(data.points_after)) {
    parts.push(`Mp ${data.points_before} → ${data.points_after}`);
  }
  return parts.join(" · ");
}

function powerResistCalc(data) {
  const parts = [];
  if (Number.isInteger(data.roll)) {
    parts.push(`k10=${data.roll}`);
  }
  if (Number.isInteger(data.total)) {
    parts.push(`→ ${data.total}`);
  }
  if (Number.isInteger(data.resistance)) {
    parts.push(`${data.success === true ? ">" : "≤"} ${data.resistance}`);
  }
  return parts.join(" ");
}

function powerResistBadges(data) {
  const labels = {
    astral: "asztrál",
    mental: "mentális",
    both: "asztrál és mentális",
    willpower_check: "akaraterő",
  };
  return typeof data.kind === "string" && Object.hasOwn(labels, data.kind)
    ? [labels[data.kind]]
    : [];
}

function magicDamageCalc(data) {
  const parts = [];
  if (Array.isArray(data.rolls) && data.rolls.length > 0) {
    parts.push(`dobás [${data.rolls.join("+")}]`);
  }
  if (Number.isFinite(data.rolled)) {
    parts.push(`=${data.rolled}`);
  }
  if (Number.isInteger(data.sfe)) {
    parts.push(`SFÉ ${data.sfe}`);
  }
  if (Number.isInteger(data.fp_loss) && data.fp_loss > 0) {
    parts.push(`Fp −${data.fp_loss}`);
  }
  if (Number.isInteger(data.ep_loss) && data.ep_loss > 0) {
    parts.push(`Ép −${data.ep_loss}`);
  }
  return parts.join(" · ");
}

function castStartCalc(data) {
  const name =
    typeof data.name === "string" && data.name.length > 0
      ? data.name
      : typeof data.power === "string"
        ? data.power
        : "";
  return name;
}

function castBrokenResult(data) {
  if (data.reason === "refused" && typeof data.detail === "string") {
    return data.detail;
  }
  return typeof data.reason === "string" && Object.hasOwn(POWER_BROKEN_REASONS, data.reason)
    ? POWER_BROKEN_REASONS[data.reason]
    : "megszakadt";
}

function hazardStartCalc(data) {
  const parts = [];
  const element = hazardElement(data.element);
  if (element !== "") {
    parts.push(element);
  }
  if (Array.isArray(data.cells)) {
    parts.push(`${data.cells.length} mező`);
  }
  if (Number.isInteger(data.rounds_left)) {
    parts.push(`${data.rounds_left} kör`);
  }
  return parts.join(" · ");
}

function defendCalc(data) {
  if (data.mode === "pinned") {
    return "VÉ +25 (helyhez kötve)";
  }
  return "VÉ +40";
}

function defendResult(data) {
  if (data.mode === "pinned") {
    return "védekező harc helyhez kötve";
  }
  return "védekező harc";
}

function defendBadges(data) {
  return data.mode === "pinned" ? ["helyhez kötve"] : [];
}

function signedModifier(value) {
  return value > 0 ? `+${value}` : `−${Math.abs(value)}`;
}

function skillCheckBreakdownText(breakdown) {
  if (!Array.isArray(breakdown)) {
    return "";
  }
  const parts = [];
  for (const item of breakdown) {
    if (item === null || typeof item !== "object") {
      continue;
    }
    if (!Number.isFinite(item.value) || item.value === 0) {
      continue;
    }
    const label = item.label === null || item.label === undefined ? "" : String(item.label);
    parts.push(`${label} ${signedModifier(item.value)}`.trim());
  }
  return parts.length > 0 ? ` (${parts.join(", ")})` : "";
}

function skillCheckCalc(data) {
  if (data.automatic === true) {
    return `${data.skill_name} ${data.skill_percent}% = 100% (automatikus)`;
  }
  const modText = skillCheckBreakdownText(data.breakdown);
  return `${data.skill_name} ${data.skill_percent}%${modText} = ${data.chance}%`;
}

function skillCheckBadges(data) {
  const badges = [];
  const reasonLabel = SKILL_REASON_LABELS[data.reason];
  if (reasonLabel !== undefined) {
    badges.push(reasonLabel);
  }
  if (data.retry_allowed === true) {
    badges.push("újrapróba");
  }
  if (data.automatic === true) {
    badges.push("automatikus");
  }
  return badges;
}

function lockpickResult(data) {
  if (data.jammed === true) {
    return "elakadt a zár";
  }
  if (data.success === true) {
    return "kinyitja";
  }
  return "nem sikerül";
}

function lockpickBadges(data) {
  if (data.jammed === true) {
    return ["elakadt"];
  }
  if (data.success !== true && data.retry_allowed === true) {
    return ["újrapróba"];
  }
  return [];
}

function forceOpenResult(data) {
  return data.success === true ? "felfeszíti" : "nem sikerül";
}

function pickpocketResult(data) {
  return data.success === true ? "kizsebeli" : "nem sikerül";
}

function guardAlertResult(data) {
  return GUARD_STATUS_RESULTS[data.status] ?? data.status ?? "";
}

function guardAlertBadges(data) {
  const reasonLabel = GUARD_REASON_LABELS[data.reason];
  return reasonLabel === undefined ? [] : [reasonLabel];
}

function statusCalc(data) {
  return [
    [data.strength, "Erő"],
    [data.te, "TÉ"],
  ]
    .filter(([value]) => Number.isInteger(value) && value !== 0)
    .map(([value, label]) => `${value > 0 ? "+" : "−"}${Math.abs(value)} ${label}`)
    .join(", ");
}

function describe(event, names, weapons) {
  const data = event.data ?? {};
  switch (event.type) {
    case "round_start":
      return { dice: "", calc: "", result: "kör kezdete", badges: [] };
    case "initiative":
      return {
        dice: initiativeDice(data, names),
        calc: initiativeCalc(data),
        result: initiativeResult(data, names),
        badges: initiativeBadges(data),
      };
    case "move":
      return {
        dice: "",
        calc: moveCalc(data),
        result: moveResult(data),
        badges: data.charge ? ["roham"] : [],
      };
    case "turn":
      return {
        dice: "",
        calc: turnCalc(data),
        result: "megfordul",
        badges: [],
      };
    case "weapon_draw":
      return {
        dice: "",
        calc: weaponDrawCalc(data, weapons),
        result: "fegyverrántás",
        badges: [],
      };
    case "action":
      return {
        dice: "",
        calc: `${data.pass}. menet`,
        result: "cselekszik",
        badges: [],
      };
    case "delay":
      return {
        dice: "",
        calc: "Kezdeményezés feladása",
        result: "a kör végén következik",
        badges: [],
      };
    case "defend":
      return {
        dice: "",
        calc: defendCalc(data),
        result: defendResult(data),
        badges: defendBadges(data),
      };
    case "aim":
      return {
        dice: "",
        calc: data.rounds > 0 ? `CÉ +${data.bonus} a következő lövésre` : "",
        result: data.rounds > 0 ? "célba veszi" : "célzása megszakad",
        badges: [],
      };
    case "silent_kill":
      return {
        dice: "",
        calc: "",
        result: "csendes leszúrás",
        badges: [],
      };
    case "attack":
      return {
        dice: attackDice(data),
        calc: attackCalc(data),
        result: ATTACK_RESULTS[data.result] ?? data.result,
        badges: attackBadges(data),
      };
    case "hit_location":
      return {
        dice: `k10=${data.roll}`,
        calc: `k10=${data.roll} → ${hitLocationResult(data)}`,
        result: hitLocationResult(data),
        badges: [],
      };
    case "damage":
      return {
        dice: damageDice(data),
        calc: damageCalc(data),
        result: damageResult(data),
        badges: damageBadges(data),
      };
    case "armor_wear":
      return { dice: "", calc: armorCalc(data), result: armorResult(data), badges: [] };
    case "status":
      return {
        dice: "",
        calc: statusCalc(data),
        result: "megmérgezve",
        badges: [],
      };
    case "state_change":
      return {
        dice: "",
        calc: stateCalc(data),
        result: STATE_NAMES[data.state] ?? data.state,
        badges: [],
      };
    case "attribute_check":
      return {
        dice: `k10=${data.roll}`,
        calc: attributeCheckCalc(data),
        result: data.success ? "sikerül" : "nem sikerül",
        badges: attributeCheckBadges(data),
      };
    case "skill_check":
      return {
        dice: Number.isInteger(data.roll) ? `k100=${data.roll}` : "",
        calc: skillCheckCalc(data),
        result: data.success === true ? "sikerül" : "nem sikerül",
        badges: skillCheckBadges(data),
      };
    case "lockpick":
      return {
        dice: "",
        calc: "",
        result: lockpickResult(data),
        badges: lockpickBadges(data),
      };
    case "force_open":
      return { dice: "", calc: "", result: forceOpenResult(data), badges: [] };
    case "pickpocket":
      return { dice: "", calc: "", result: pickpocketResult(data), badges: [] };
    case "guard_alert":
      return {
        dice: "",
        calc: "",
        result: guardAlertResult(data),
        badges: guardAlertBadges(data),
      };
    case "stance_change":
      return {
        dice: "",
        calc: stanceChangeCalc(data, weapons),
        result: stanceChangeResult(data),
        badges: [],
      };
    case "rage":
      return {
        dice: "",
        calc: rageCalc(data),
        result: rageResult(data),
        badges: [],
      };
    case "repeat_feint":
      return {
        dice: "",
        calc: repeatFeintCalc(data),
        result: "ismétlő csel",
        badges: [],
      };
    case "potion_drink":
      return {
        dice: "",
        calc: potionCalc(data),
        result: "gyógyital",
        badges: potionBadges(data),
      };
    case "power_use":
      return {
        dice: "",
        calc: powerUseCalc(data),
        result: powerUseResult(data),
        badges: ["mágia"],
      };
    case "meditate":
      return {
        dice: "",
        calc: meditateCalc(data),
        result: "meditál",
        badges: ["mágia"],
      };
    case "pray":
      return {
        dice: "",
        calc: meditateCalc(data),
        result: "imádkozik",
        badges: ["mágia"],
      };
    case "gather_fire":
      return {
        dice: "",
        calc: gatherFireCalc(data),
        result: "tűzgyújtás",
        badges: ["mágia"],
      };
    case "power_resist":
      return {
        dice: Number.isInteger(data.roll) ? `k10=${data.roll}` : "",
        calc: powerResistCalc(data),
        result: data.success === true ? "sikerül" : "nem sikerül",
        badges: powerResistBadges(data),
      };
    case "magic_damage":
      return {
        dice: "",
        calc: magicDamageCalc(data),
        result: "mágikus sebzés",
        badges: ["mágia"],
      };
    case "cast_start":
      return {
        dice: "",
        calc: castStartCalc(data),
        result: "varázsolni kezd",
        badges: [],
      };
    case "cast_broken":
      return {
        dice: "",
        calc: castStartCalc(data),
        result: castBrokenResult(data),
        badges: [],
      };
    case "hazard_start":
      return {
        dice: "",
        calc: hazardStartCalc(data),
        result: "tartós hatás létrejött",
        badges: ["mágia"],
      };
    case "hazard_damage":
      return {
        dice: "",
        calc: magicDamageCalc(data),
        result: "tartós hatás sebez",
        badges: ["mágia"],
      };
    case "hazard_end":
      return {
        dice: "",
        calc: hazardElement(data.element),
        result: "tartós hatás megszűnt",
        badges: ["mágia"],
      };
    case "combat_end":
      return { dice: "", calc: "", result: combatEndResult(data, names), badges: [] };
    default:
      return { dice: "", calc: "", result: "", badges: [] };
  }
}

function weaponNames(fighters) {
  const weapons = new Map();
  for (const fighter of fighters) {
    for (const weapon of fighter.weapons ?? []) {
      weapons.set(weapon.id, weapon.name);
    }
  }
  return weapons;
}

export function buildRows(response) {
  const events = response.events ?? [];
  const fighters = response.fighters ?? [];
  const names = new Map(fighters.map((fighter) => [fighter.id, fighter.name]));
  const weapons = weaponNames(fighters);
  const statuses = new Map(
    fighters.map((fighter) => [fighter.id, statusBadges(fighter)]),
  );
  const fpAfter = {};
  const epAfter = {};
  for (const fighter of fighters) {
    fpAfter[fighter.id] = fighter.max_fp;
    epAfter[fighter.id] = fighter.max_ep;
  }
  const rows = [];
  events.forEach((event, index) => {
    if (event.type === "damage" && event.target != null && event.data != null) {
      fpAfter[event.target] = event.data.fp_after;
      epAfter[event.target] = event.data.ep_after;
    }
    if (event.type === "magic_damage" && event.target != null && event.data != null) {
      if (Number.isInteger(event.data.fp_after)) {
        fpAfter[event.target] = event.data.fp_after;
      } else if (Number.isFinite(event.data.fp_loss)) {
        fpAfter[event.target] = Math.max(0, (fpAfter[event.target] ?? 0) - event.data.fp_loss);
      }
      if (Number.isInteger(event.data.ep_after)) {
        epAfter[event.target] = event.data.ep_after;
      } else if (Number.isFinite(event.data.ep_loss)) {
        epAfter[event.target] = Math.max(0, (epAfter[event.target] ?? 0) - event.data.ep_loss);
      }
    }
    if (event.type === "potion_drink" && event.actor != null && event.data != null) {
      fpAfter[event.actor] = event.data.fp_after;
      epAfter[event.actor] = event.data.ep_after;
    }
    if (event.type === "status" && event.target != null) {
      const known = statuses.get(event.target) ?? [];
      const added = statusBadges({ status_effects: [event.data?.status] });
      statuses.set(event.target, [...new Set([...known, ...added])]);
    }
    const description = describe(event, names, weapons);
    const isRanged = event.type === "attack" && event.data?.kind === "ranged";
    const actorStatuses =
      statuses.get(event.type === "status" ? event.target : event.actor) ?? [];
    rows.push({
      index,
      round: event.round,
      type: event.type,
      actor: event.actor ?? null,
      target: event.target ?? null,
      dice: description.dice,
      calc: description.calc,
      result: description.result,
      fpAfter: { ...fpAfter },
      epAfter: { ...epAfter },
      badges: [...description.badges, ...actorStatuses],
      source: isRanged ? SOURCES.ranged_attack : SOURCES[event.type] ?? "",
      text: event.text ?? null,
      fpLoss:
        event.type === "damage" || event.type === "magic_damage" || event.type === "hazard_damage"
          ? (event.data?.fp_loss ?? 0)
          : 0,
      epLoss:
        event.type === "damage" || event.type === "magic_damage" || event.type === "hazard_damage"
          ? (event.data?.ep_loss ?? 0)
          : 0,
    });
  });
  return rows;
}

function emptySummary(row) {
  const summary = {};
  for (const id of Object.keys(row.fpAfter ?? {})) {
    summary[id] = { attacks: 0, hits: 0, overstrikes: 0, fpLost: 0, epLost: 0 };
  }
  return summary;
}

export function groupByRound(rows) {
  const groups = [];
  const byRound = new Map();
  for (const row of rows) {
    let group = byRound.get(row.round);
    if (group === undefined) {
      group = { round: row.round, initiative: null, rows: [], summary: emptySummary(row) };
      byRound.set(row.round, group);
      groups.push(group);
    }
    if (row.type === "initiative" && group.initiative === null) {
      group.initiative = row;
    } else {
      group.rows.push(row);
    }
    if (row.type === "attack" && group.summary[row.actor] !== undefined) {
      const stat = group.summary[row.actor];
      stat.attacks += 1;
      if (row.result === "talál") {
        stat.hits += 1;
      }
      if (row.result === "Túlütés") {
        stat.overstrikes += 1;
      }
    }
    if (
      (row.type === "damage" || row.type === "magic_damage" || row.type === "hazard_damage") &&
      group.summary[row.target] !== undefined
    ) {
      const stat = group.summary[row.target];
      stat.fpLost += row.fpLoss;
      stat.epLost += row.epLoss;
    }
  }
  return groups;
}

export function filterRows(rows, { actor, types, onlyHits } = {}) {
  const allowedTypes = types && types.length > 0 ? new Set(types) : null;
  return rows.filter((row) => {
    if (allowedTypes !== null && !allowedTypes.has(row.type)) {
      return false;
    }
    if (actor && row.actor !== actor && row.target !== actor) {
      return false;
    }
    if (onlyHits && row.type === "attack" && row.result === "nem talál") {
      return false;
    }
    return true;
  });
}
