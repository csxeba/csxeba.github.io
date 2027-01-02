const SKILL_REASON_LABELS = {
  stealth: "lopakodás",
  lockpick: "zárnyitás",
  pickpocket: "zsebmetszés",
  lockpick_noise: "zajpróba",
};

const ATTRIBUTE_LABELS = {
  astral: "Asztrál",
};

const RAGE_REASON_LABELS = {
  rage_sparing: "társak kímélése",
  rage_end: "harci láz megszüntetése",
};

const KIND_META = {
  armor_wear: {
    title: "Páncélkopás",
    subtitle: "",
    durationMs: 1800,
    icon: null,
  },
  endurance_check: {
    title: "Állóképesség-próba",
    subtitle: "",
    durationMs: 2200,
    icon: null,
  },
  skill_check: {
    title: "Képzettségpróba",
    subtitle: "",
    durationMs: 2200,
    icon: null,
  },
  state_change: {
    title: "Következmény",
    subtitle: "",
    durationMs: 1000,
    icon: null,
  },
  status: {
    title: "Megmérgezve",
    subtitle: "",
    durationMs: 2400,
    icon: "poison",
  },
  power: {
    title: "Mágia",
    subtitle: "",
    durationMs: 1400,
    icon: null,
  },
  power_resist: {
    title: "Mágiaellenállás",
    subtitle: "",
    durationMs: 2200,
    icon: null,
  },
};

const POOL_LABELS = {
  psi: "Ψp",
  grace: "Kegy",
  mana: "Mp",
};

const POWER_TITLES = {
  grace: "Fohász",
  psi: "Diszciplína",
  mana: "Varázslat",
};

const RESIST_KIND_LABELS = {
  astral: "asztrál",
  mental: "mentális",
  both: "asztrál és mentális",
  willpower_check: "akaraterő",
};

function poolLabelOf(pool) {
  return typeof pool === "string" && Object.hasOwn(POOL_LABELS, pool) ? POOL_LABELS[pool] : "";
}

function powerTitleOf(pool) {
  return typeof pool === "string" && Object.hasOwn(POWER_TITLES, pool)
    ? POWER_TITLES[pool]
    : "Mágia";
}

export const PART_NAMES = {
  head: "Fej",
  torso: "Törzs",
  weapon_arm: "Fegyverforgató kar",
  off_arm: "Másik kar",
  right_leg: "Jobb láb",
  left_leg: "Bal láb",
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

function positionFocus(event) {
  if (event === null || event === undefined || typeof event !== "object") {
    return null;
  }
  const data = eventData(event);
  return toCell(event.pos ?? event.position ?? data.pos ?? data.position);
}

function eventFocus(event) {
  const position = positionFocus(event);
  if (position !== null) {
    return position;
  }
  if (event === null || event === undefined || typeof event !== "object") {
    return null;
  }
  const data = eventData(event);
  return toCell(event.cell ?? data.cell);
}

function cellList(raw) {
  if (!Array.isArray(raw)) {
    return [];
  }
  const cells = [];
  for (const value of raw) {
    const cell = toCell(value);
    if (cell !== null) {
      cells.push(cell);
    }
  }
  return cells;
}

function sameCell(left, right) {
  return left[0] === right[0] && left[1] === right[1];
}

function extremeCells(cells) {
  if (cells.length === 0) {
    return [];
  }
  let minX = cells[0];
  let maxX = cells[0];
  let minY = cells[0];
  let maxY = cells[0];
  for (const cell of cells) {
    if (cell[0] < minX[0]) {
      minX = cell;
    }
    if (cell[0] > maxX[0]) {
      maxX = cell;
    }
    if (cell[1] < minY[1]) {
      minY = cell;
    }
    if (cell[1] > maxY[1]) {
      maxY = cell;
    }
  }
  const result = [];
  for (const cell of [minX, maxX, minY, maxY]) {
    if (!result.some((existing) => sameCell(existing, cell))) {
      result.push(cell);
    }
  }
  return result;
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

function eventValue(event, key) {
  const data = eventData(event);
  if (data[key] !== undefined && data[key] !== null) {
    return data[key];
  }
  return event !== null && event !== undefined ? (event[key] ?? null) : null;
}

function finiteNumber(...values) {
  for (const value of values) {
    if (Number.isFinite(value)) {
      return value;
    }
  }
  return null;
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

function fighterName(fighters, id) {
  const fighter = fighterById(fighters, id);
  return fighter?.name ?? id;
}

function capitalise(text) {
  return typeof text === "string" && text.length > 0
    ? `${text.charAt(0).toUpperCase()}${text.slice(1)}`
    : text;
}

function baseDescriptor(kind, fields) {
  const meta = KIND_META[kind];
  const attackerCell = fields.attackerCell ?? null;
  const defenderCell = fields.defenderCell ?? null;
  return {
    kind,
    title: meta.title,
    subtitle: meta.subtitle,
    icon: meta.icon,
    header: "",
    footer: [],
    formula: "",
    badges: [],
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
    isRanged: false,
    actorId: fields.actorId ?? null,
    targetId: fields.targetId ?? null,
    durationMs: meta.durationMs,
  };
}

function armorWearDescriptor({ wear, fighters }) {
  const actorId = eventValue(wear, "actor");
  const sfeBefore = eventValue(wear, "sfe_before");
  const sfeAfter = eventValue(wear, "sfe_after");
  const stpLoss = eventValue(wear, "stp_loss");
  const stpAfter = eventValue(wear, "stp_after");
  const destroyed = eventValue(wear, "destroyed") === true;
  const descriptor = baseDescriptor("armor_wear", {
    attackerCell: resolveCell(fighters, actorId, eventFocus(wear)),
    defenderCell: null,
    actorId,
    targetId: null,
  });
  if (actorId !== null && actorId !== undefined) {
    descriptor.header = fighterName(fighters, actorId);
  }
  descriptor.formula =
    Number.isFinite(sfeBefore) && Number.isFinite(sfeAfter)
      ? `SFÉ ${sfeBefore} → ${sfeAfter}`
      : "";
  descriptor.subtitle = destroyed
    ? "megsemmisült"
    : `kopik: STP −${Number.isFinite(stpLoss) ? stpLoss : 0} → ${
        Number.isFinite(stpAfter) ? stpAfter : 0
      }`;
  return descriptor;
}

function enduranceCheckDescriptor({ check, fighters }) {
  const roll = finiteNumber(eventValue(check, "roll"));
  const limit = eventValue(check, "limit");
  const success = eventValue(check, "success") === true;
  const retry = eventValue(check, "retry") === true;
  const attribute = eventValue(check, "attribute");
  const reason = eventValue(check, "reason");
  const actorId = eventValue(check, "actor");
  const descriptor = baseDescriptor("endurance_check", {
    attackerCell: resolveCell(fighters, actorId, eventFocus(check)),
    defenderCell: null,
    actorId,
    targetId: null,
  });
  if (reason === "force_open") {
    descriptor.title = "Erőpróba";
  } else if (attribute !== null && attribute !== undefined && attribute !== "endurance") {
    const label = ATTRIBUTE_LABELS[String(attribute)] ?? capitalise(String(attribute));
    descriptor.title = `${label}-próba`;
  }
  const chance = eventValue(check, "chance");
  const chanceText = Number.isInteger(chance) ? ` (${chance}%)` : "";
  descriptor.roll = roll;
  descriptor.diceMode = roll === null ? "none" : "damage";
  descriptor.dice =
    roll === null ? null : [{ sides: 10, value: roll, label: String(roll), tag: "K10" }];
  descriptor.formula =
    roll === null || limit === null || limit === undefined
      ? ""
      : `k10=${roll} ${success ? "≤" : ">"} ${limit}${chanceText}`;
  const loss = reason === "rage_sparing" && !success ? " · irányításvesztés" : "";
  descriptor.subtitle = `${success ? "sikerül" : "nem sikerül"}${loss}${
    retry ? " · újradobás" : ""
  }`;
  descriptor.badges = retry ? ["újradobás"] : [];
  const rageLabel = RAGE_REASON_LABELS[reason];
  if (rageLabel !== undefined) {
    descriptor.badges.push(rageLabel);
  }
  if (actorId !== null && actorId !== undefined) {
    descriptor.header = fighterName(fighters, actorId);
  }
  return descriptor;
}

function signedModifier(value) {
  return value > 0 ? `+${value}` : `−${Math.abs(value)}`;
}

function skillBreakdownText(breakdown) {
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

function skillCheckFormula(check) {
  const skillName = eventValue(check, "skill_name") ?? "";
  const skillPercent = eventValue(check, "skill_percent");
  const note = eventValue(check, "note");
  const noteText = typeof note === "string" && note.length > 0 ? ` · ${note}` : "";
  if (eventValue(check, "automatic") === true) {
    return `${skillName} ${skillPercent}% = 100% (automatikus)${noteText}`;
  }
  const modText = skillBreakdownText(eventValue(check, "breakdown"));
  const formula = `${skillName} ${skillPercent}%${modText} = ${eventValue(check, "chance")}%`;
  return `${formula}${noteText}`;
}

function skillCheckDescriptor({ check, fighters }) {
  const actorId = eventValue(check, "actor");
  const targetId = eventValue(check, "target");
  const descriptor = baseDescriptor("skill_check", {
    attackerCell: resolveCell(fighters, actorId, eventFocus(check)),
    defenderCell: resolveCell(fighters, targetId, null),
    actorId,
    targetId,
  });
  if (actorId !== null && actorId !== undefined) {
    descriptor.header = fighterName(fighters, actorId);
  }
  const automatic = eventValue(check, "automatic") === true;
  const roll = eventValue(check, "roll");
  if (!automatic && Number.isInteger(roll)) {
    const split = splitPercentileRoll(roll);
    descriptor.roll = roll;
    descriptor.k100Value = split.total;
    descriptor.tens = split.tens;
    descriptor.ones = split.ones;
    descriptor.isDoubleZero = split.isDoubleZero;
    descriptor.diceMode = "percentile";
    descriptor.dice = null;
  } else {
    descriptor.diceMode = "none";
  }
  const success = eventValue(check, "success") === true;
  const retry = eventValue(check, "retry_allowed") === true;
  descriptor.formula = skillCheckFormula(check);
  descriptor.subtitle = success ? "siker" : retry ? "bukás; újrapróba lehetséges" : "bukás";
  const badges = [];
  const reasonLabel = SKILL_REASON_LABELS[eventValue(check, "reason")];
  if (reasonLabel !== undefined) {
    badges.push(reasonLabel);
  }
  if (retry) {
    badges.push("újrapróba");
  }
  if (automatic) {
    badges.push("automatikus");
  }
  descriptor.badges = badges;
  return descriptor;
}

function partNameOf(part) {
  if (part === null || part === undefined) {
    return "";
  }
  return PART_NAMES[part] ?? String(part);
}

function stateChangeSubtitle(state, part) {
  const partName = partNameOf(part);
  if (state === "severed") {
    return partName === "" ? "súlyosan lesérült" : `${partName}: súlyosan lesérült`;
  }
  if (state === "paralysed") {
    return partName === "" ? "lesérült" : `${partName}: lesérült`;
  }
  if (state === "unconscious") {
    return "eszméletlenül összeesik";
  }
  if (state === "conscious") {
    return "magához tér";
  }
  if (state === "dead") {
    return "meghal";
  }
  return typeof state === "string" ? state : "";
}

function stateChangeEntry(change, fighters) {
  const actorId = eventValue(change, "actor") ?? eventValue(change, "target");
  const state = eventValue(change, "state");
  const part = eventValue(change, "part");
  return {
    header:
      actorId !== null && actorId !== undefined ? fighterName(fighters, actorId) : "",
    subtitle: stateChangeSubtitle(state, part),
    actorId,
    cell: resolveCell(fighters, actorId, eventFocus(change)),
  };
}

function stateChangeDescriptor({ changes, fighters }) {
  const entries = (Array.isArray(changes) ? changes : [])
    .filter((change) => change !== null && change !== undefined && typeof change === "object")
    .map((change) => stateChangeEntry(change, fighters));
  const first = entries[0] ?? null;
  const descriptor = baseDescriptor("state_change", {
    attackerCell: first?.cell ?? null,
    defenderCell: null,
    actorId: first?.actorId ?? null,
    targetId: null,
  });
  descriptor.entries = entries;
  if (first !== null) {
    descriptor.header = first.header;
    descriptor.subtitle = first.subtitle;
  }
  descriptor.durationMs = entries.length * 1000;
  return descriptor;
}

function statusDescriptor({ status, fighters }) {
  const data = eventData(status);
  const actorId = eventValue(status, "actor");
  const targetId = eventValue(status, "target");
  const descriptor = baseDescriptor("status", {
    attackerCell: resolveCell(fighters, actorId, eventFocus(status)),
    defenderCell: resolveCell(fighters, targetId, null),
    actorId,
    targetId,
  });
  descriptor.header =
    targetId !== null && targetId !== undefined ? fighterName(fighters, targetId) : "";
  descriptor.subtitle = [
    [data.strength, "Erő"],
    [data.te, "TÉ"],
  ]
    .filter(([value]) => Number.isInteger(value) && value !== 0)
    .map(([value, label]) => `${signedModifier(value)} ${label}`)
    .join(", ");
  return descriptor;
}

export function powerCinematic(event, fighters = null) {
  const data = eventData(event);
  const hidden = data.hidden === true;
  const actorId = eventValue(event, "actor");
  const targetValue = eventValue(event, "target");
  const targetId = typeof targetValue === "string" ? targetValue : null;
  const actorCell = resolveCell(fighters, actorId, positionFocus(event));
  const targetCell =
    targetId === null || targetId === actorId
      ? null
      : resolveCell(fighters, targetId, null);
  const descriptor = baseDescriptor("power", {
    attackerCell: actorCell,
    defenderCell: targetCell,
    actorId,
    targetId,
  });
  const rawCells = Array.isArray(data.cells)
    ? data.cells
    : Array.isArray(event?.cells)
      ? event.cells
      : [];
  const areaCells = cellList(rawCells);
  const singularCell = toCell(data.cell ?? event?.cell ?? null);
  if (areaCells.length > 0 || singularCell !== null) {
    if (singularCell !== null) {
      areaCells.push(singularCell);
    }
    const focusCells = [];
    const addCell = (cell) => {
      if (cell !== null && !focusCells.some((existing) => sameCell(existing, cell))) {
        focusCells.push(cell);
      }
    };
    addCell(actorCell);
    addCell(targetCell);
    for (const cell of extremeCells(areaCells)) {
      addCell(cell);
    }
    descriptor.focusCells = focusCells;
  }
  if (actorId !== null && actorId !== undefined) {
    descriptor.header = fighterName(fighters, actorId);
  }
  if (hidden) {
    return descriptor;
  }
  const poolName = eventValue(event, "pool");
  const pool = poolLabelOf(poolName);
  descriptor.title = powerTitleOf(poolName);
  if (event?.type === "meditate" || event?.type === "pray") {
    descriptor.title = event.type === "pray" ? "Ima" : "Meditáció";
    const formula = [];
    if (Number.isInteger(data.points_before) && Number.isInteger(data.points_after)) {
      formula.push(
        pool === ""
          ? `${data.points_before} → ${data.points_after}`
          : `${pool} ${data.points_before} → ${data.points_after}`,
      );
    }
    descriptor.formula = formula.join(" · ");
    return descriptor;
  }
  const name =
    typeof data.name === "string" && data.name.length > 0
      ? data.name
      : typeof data.power === "string"
        ? data.power
        : "";
  descriptor.subtitle = name;
  const formula = [];
  if (Number.isInteger(data.cost) && data.cost > 0) {
    formula.push(pool === "" ? `−${data.cost}` : `${pool} −${data.cost}`);
  }
  if (Number.isInteger(data.points_before) && Number.isInteger(data.points_after)) {
    formula.push(
      pool === ""
        ? `${data.points_before} → ${data.points_after}`
        : `${pool} ${data.points_before} → ${data.points_after}`,
    );
  }
  descriptor.formula = formula.join(" · ");
  if (Number.isInteger(data.rounds_left) && data.rounds_left > 0) {
    descriptor.footer.push(`${data.rounds_left} kör`);
  }
  if (Number.isInteger(data.attribute_points) && data.attribute_points > 0) {
    descriptor.footer.push(
      typeof data.attribute === "string" && data.attribute.length > 0
        ? `${data.attribute} +${data.attribute_points}`
        : `+${data.attribute_points}`,
    );
  }
  if (Number.isInteger(data.te_bonus) && data.te_bonus > 0) {
    descriptor.footer.push(`+${data.te_bonus} TÉ`);
  }
  return descriptor;
}

export function powerResistCinematic(event, fighters = null) {
  const data = eventData(event);
  const actorId = eventValue(event, "actor");
  const targetValue = eventValue(event, "target");
  const targetId = typeof targetValue === "string" ? targetValue : null;
  const descriptor = baseDescriptor("power_resist", {
    attackerCell: resolveCell(fighters, actorId, eventFocus(event)),
    defenderCell: targetId === null ? null : resolveCell(fighters, targetId, null),
    actorId,
    targetId,
  });
  if (actorId !== null && actorId !== undefined) {
    descriptor.header = fighterName(fighters, actorId);
  }
  const roll = finiteNumber(eventValue(event, "roll"), data.roll);
  const chance = finiteNumber(eventValue(event, "chance"), data.chance);
  const resistance = finiteNumber(eventValue(event, "resistance"), data.resistance);
  const success = eventValue(event, "success") === true;
  const kind = eventValue(event, "kind");
  const check = kind === "willpower_check" || kind === "strength_check";
  descriptor.roll = roll;
  if (roll !== null) {
    if (check) {
      descriptor.diceMode = "damage";
      descriptor.dice = [{ sides: 10, value: roll, label: String(roll), tag: "K10" }];
    } else {
      const split = splitPercentileRoll(roll);
      descriptor.k100Value = split.total;
      descriptor.tens = split.tens;
      descriptor.ones = split.ones;
      descriptor.isDoubleZero = split.isDoubleZero;
      descriptor.diceMode = "percentile";
    }
  }
  descriptor.subtitle = success ? "sikerül" : "nem sikerül";
  const formula = [];
  if (roll !== null) {
    formula.push(check ? `k10=${roll}` : `k100=${roll}`);
  }
  if (check) {
    if (resistance !== null) {
      formula.push(`${success ? ">" : "≤"} ${resistance}`);
    }
  } else if (chance !== null) {
    formula.push(`${success ? "≤" : ">"} ${chance}%`);
  }
  descriptor.formula = formula.join(" ");
  if (typeof kind === "string" && Object.hasOwn(RESIST_KIND_LABELS, kind)) {
    descriptor.badges = [RESIST_KIND_LABELS[kind]];
  }
  return descriptor;
}

export function cinematicFor(
  kind,
  { fighters = null, wear = null, check = null, changes = null, power = null, resist = null, status = null } = {},
) {
  if (kind === "armor_wear") {
    return armorWearDescriptor({ wear, fighters });
  }
  if (kind === "endurance_check") {
    return enduranceCheckDescriptor({ check, fighters });
  }
  if (kind === "skill_check") {
    return skillCheckDescriptor({ check, fighters });
  }
  if (kind === "state_change") {
    return stateChangeDescriptor({ changes, fighters });
  }
  if (kind === "power") {
    return powerCinematic(power, fighters);
  }
  if (kind === "status") {
    return statusDescriptor({ status, fighters });
  }
  if (kind === "power_resist") {
    return powerResistCinematic(resist, fighters);
  }
  return null;
}
