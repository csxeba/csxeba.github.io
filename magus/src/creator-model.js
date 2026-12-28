import { readCreatorDraft, writeCreatorDraft } from "./save-store.js";
import { normalizeAppearance } from "./look-model.js";

export const CREATOR_STEPS = [
  { id: "class", label: "Kaszt" },
  { id: "attributes", label: "Tulajdonságok" },
  { id: "points", label: "Pontok" },
  { id: "skills", label: "Képzettségek" },
  { id: "identity", label: "Név és kinézet" },
];

export const CREATOR_ATTRIBUTE_ORDER = [
  "strength",
  "endurance",
  "speed",
  "dexterity",
  "health",
  "willpower",
  "perception",
  "charisma",
  "intelligence",
  "astral",
];

const POINT_COST_FIELDS = ["hm", "fp", "kp", "psi", "grace", "mana"];

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function cloneDraft(draft) {
  const source = isObject(draft) ? draft : {};
  const attributes = {};
  const sourceAttributes = isObject(source.attributes) ? source.attributes : {};
  for (const [key, value] of Object.entries(sourceAttributes)) {
    attributes[key] = value;
  }
  const pools = {};
  const sourcePools = isObject(source.pools) ? source.pools : {};
  for (const [key, value] of Object.entries(sourcePools)) {
    pools[key] = value;
  }
  const skills = {};
  const sourceSkills = isObject(source.skills) ? source.skills : {};
  for (const [key, value] of Object.entries(sourceSkills)) {
    skills[key] = value;
  }
  const weaponSkills = {};
  const sourceWeaponSkills = isObject(source.weapon_skills) ? source.weapon_skills : {};
  for (const [key, value] of Object.entries(sourceWeaponSkills)) {
    weaponSkills[key] = value;
  }
  return {
    name: typeof source.name === "string" ? source.name : "",
    class_id: typeof source.class_id === "string" ? source.class_id : "",
    god_id: typeof source.god_id === "string" ? source.god_id : null,
    appearance: normalizeAppearance(source.appearance),
    attributes,
    hm: Array.isArray(source.hm) && source.hm.length === 4 ? [...source.hm] : [0, 0, 0, 0],
    fp: Number.isFinite(source.fp) ? source.fp : 0,
    kp: Number.isFinite(source.kp) ? source.kp : 0,
    pools,
    backgrounds: Array.isArray(source.backgrounds) ? source.backgrounds.filter((item) => typeof item === "string") : [],
    skills,
    weapon_skills: weaponSkills,
    equipment: typeof source.equipment === "string" ? source.equipment : "",
  };
}

export function stepForField(field) {
  if (typeof field !== "string") {
    return "class";
  }
  if (field === "class_id" || field === "god_id" || field === "equipment") {
    return "class";
  }
  if (field === "attributes" || field.startsWith("attributes.")) {
    return "attributes";
  }
  if (
    field === "hm" ||
    field === "fp" ||
    field === "kp" ||
    field === "kap" ||
    field === "pools" ||
    field.startsWith("pools.") ||
    field === "backgrounds"
  ) {
    return "points";
  }
  if (
    field === "skills" ||
    field.startsWith("skills.") ||
    field === "weapon_skills" ||
    field.startsWith("weapon_skills.")
  ) {
    return "skills";
  }
  if (field === "name" || field === "appearance" || field.startsWith("name.")) {
    return "identity";
  }
  return "class";
}

export function problemsByStep(problems) {
  const grouped = {};
  for (const step of CREATOR_STEPS) {
    grouped[step.id] = [];
  }
  const list = Array.isArray(problems) ? problems : [];
  for (const problem of list) {
    if (!isObject(problem)) {
      continue;
    }
    const explicit = typeof problem.step === "string" ? problem.step : "";
    const step =
      CREATOR_STEPS.some((entry) => entry.id === explicit)
        ? explicit
        : stepForField(problem.field);
    const entry = {
      field: typeof problem.field === "string" ? problem.field : "",
      text: typeof problem.text === "string" ? problem.text : "",
    };
    grouped[step].push(entry);
  }
  return grouped;
}

export function markedSteps(problems) {
  const grouped = problemsByStep(problems);
  return CREATOR_STEPS.filter((step) => grouped[step.id].length > 0).map((step) => step.id);
}

export function creatorPoints(payload) {
  const points = isObject(payload?.points) ? payload.points : {};
  const value = (key) => (Number.isFinite(points[key]) ? points[key] : null);
  return {
    attributeTotal: value("attribute_total"),
    attributeSpent: value("attribute_spent"),
    attributeRemaining: value("attribute_remaining"),
    kapTotal: value("kap_total"),
    classCost: value("class_cost"),
    kapSpent: value("kap_spent"),
    kapRemaining: value("kap_remaining"),
    kpTotal: value("kp_total"),
    kpSpent: value("kp_spent"),
    kpRemaining: value("kp_remaining"),
  };
}

export function purchaseCosts(payload) {
  const costs = isObject(payload?.costs) ? payload.costs : {};
  const result = {};
  for (const key of POINT_COST_FIELDS) {
    result[key] = Number.isFinite(costs[key]) ? costs[key] : 0;
  }
  return result;
}

export function classOption(payload, classId) {
  const classes = Array.isArray(payload?.classes) ? payload.classes : [];
  return classes.find((entry) => entry?.id === classId) ?? null;
}

export function currentClass(payload) {
  if (isObject(payload?.class)) {
    return payload.class;
  }
  return classOption(payload, payload?.draft?.class_id);
}

export function attributeOption(payload, attributeId) {
  const rows = Array.isArray(payload?.attributes) ? payload.attributes : [];
  return rows.find((row) => row?.id === attributeId) ?? null;
}

export function skillOption(payload, skillId) {
  const rows = Array.isArray(payload?.skills) ? payload.skills : [];
  return rows.find((row) => row?.id === skillId) ?? null;
}

export function weaponSkillOption(payload, weaponId) {
  const rows = Array.isArray(payload?.weapon_skills) ? payload.weapon_skills : [];
  return rows.find((row) => row?.id === weaponId) ?? null;
}

export function equipmentOption(payload, equipmentId) {
  const rows = Array.isArray(payload?.equipment_sets) ? payload.equipment_sets : [];
  return rows.find((row) => row?.id === equipmentId) ?? null;
}

export function appearanceOption(payload, appearanceId) {
  const rows = Array.isArray(payload?.appearances) ? payload.appearances : [];
  return rows.find((row) => row?.id === appearanceId) ?? null;
}

export function supportedPools(payload) {
  const classData = currentClass(payload);
  const pools = Array.isArray(classData?.supported_pools) ? classData.supported_pools : [];
  return pools.filter((pool) => typeof pool === "string");
}

export function stepAttribute(draft, attributeId, delta, payload) {
  const next = cloneDraft(draft);
  const option = attributeOption(payload, attributeId);
  const minimum = Number.isFinite(option?.min) ? option.min : 0;
  const maximum = Number.isFinite(option?.max) ? option.max : 99;
  const current = Number.isFinite(next.attributes[attributeId]) ? next.attributes[attributeId] : minimum;
  const amount = Number.isFinite(delta) ? delta : 0;
  next.attributes[attributeId] = Math.max(minimum, Math.min(maximum, current + amount));
  return next;
}

export function stepHm(draft, stat, delta) {
  const next = cloneDraft(draft);
  const indexes = { ke: 0, te: 1, ve: 2, ce: 3 };
  const index = indexes[stat];
  if (index === undefined) {
    return next;
  }
  const amount = Number.isFinite(delta) ? delta : 0;
  next.hm[index] = Math.max(0, next.hm[index] + amount);
  return next;
}

export function stepCounter(draft, field, delta) {
  const next = cloneDraft(draft);
  const amount = Number.isFinite(delta) ? delta : 0;
  if (field === "fp" || field === "kp") {
    next[field] = Math.max(0, next[field] + amount);
    return next;
  }
  if (field === "psi" || field === "grace" || field === "mana") {
    const current = Number.isFinite(next.pools[field]) ? next.pools[field] : 0;
    const value = Math.max(0, current + amount);
    if (value === 0) {
      delete next.pools[field];
    } else {
      next.pools[field] = value;
    }
  }
  return next;
}

export function stepSkill(draft, option, delta) {
  const next = cloneDraft(draft);
  if (!isObject(option) || typeof option.id !== "string") {
    return next;
  }
  const starting = Number.isFinite(option.starting) ? option.starting : 0;
  const max = Number.isFinite(option.max_level) ? option.max_level : starting;
  const current = Number.isFinite(next.skills[option.id]) ? next.skills[option.id] : starting;
  const amount = Number.isFinite(delta) ? delta : 0;
  const step = option.kind === "percent" && Number.isFinite(option.percent_increment) ? option.percent_increment : 1;
  const target = Math.max(starting, Math.min(max, current + amount * step));
  if (target <= 0 && starting <= 0) {
    delete next.skills[option.id];
  } else {
    next.skills[option.id] = target;
  }
  return next;
}

export function stepWeaponSkill(draft, option, delta) {
  const next = cloneDraft(draft);
  if (!isObject(option) || typeof option.id !== "string") {
    return next;
  }
  const starting = Number.isFinite(option.starting) ? option.starting : 0;
  const max = Number.isFinite(option.max_level) ? option.max_level : starting;
  const current = Number.isFinite(next.weapon_skills[option.id])
    ? next.weapon_skills[option.id]
    : starting;
  const amount = Number.isFinite(delta) ? delta : 0;
  next.weapon_skills[option.id] = Math.max(starting, Math.min(max, current + amount));
  return next;
}

export function loadStoredDraft(storage) {
  return readCreatorDraft(storage);
}

export function storeDraft(storage, draft) {
  writeCreatorDraft(storage, draft);
}

export function displayText(value) {
  return typeof value === "string" ? value : value === null || value === undefined ? "" : String(value);
}
