import { readCreatorDraft, writeCreatorDraft } from "./save-store.js";
import { normalizeAppearance } from "./look-model.js";

export const CREATOR_STEPS = [
  { id: "class", label: "Kaszt" },
  { id: "attributes", label: "Tulajdonságok" },
  { id: "points", label: "Pontok" },
  { id: "backgrounds", label: "Háttér" },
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

function cloneBackground(item) {
  if (!isObject(item) || typeof item.id !== "string" || item.id === "") {
    return null;
  }
  const entry = {
    id: item.id,
    points: Number.isFinite(item.points) ? item.points : 0,
  };
  if (typeof item.attribute === "string" && item.attribute !== "") {
    entry.attribute = item.attribute;
  }
  return entry;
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
  const backgrounds = Array.isArray(source.backgrounds)
    ? source.backgrounds.map(cloneBackground).filter((item) => item !== null)
    : [];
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
    backgrounds,
    homeland: typeof source.homeland === "string" ? source.homeland : null,
    religion: typeof source.religion === "string" ? source.religion : null,
    skills,
    equipment: typeof source.equipment === "string" ? source.equipment : "",
    alignment_first: typeof source.alignment_first === "string" ? source.alignment_first : null,
    alignment_second: typeof source.alignment_second === "string" ? source.alignment_second : null,
  };
}

export function stepForField(field) {
  if (typeof field !== "string") {
    return "class";
  }
  if (field === "class_id" || field === "god_id" || field === "equipment") {
    return "class";
  }
  if (
    field === "backgrounds" ||
    field.startsWith("backgrounds.") ||
    field === "homeland" ||
    field === "religion" ||
    field === "alignment_first" ||
    field === "alignment_second" ||
    field === "alignment"
  ) {
    return "backgrounds";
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
    field.startsWith("pools.")
  ) {
    return "points";
  }
  if (field === "skills" || field.startsWith("skills.")) {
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
    backgroundCost: value("background_cost"),
    backgroundsKap: value("backgrounds_kap"),
    perLevelKap: value("per_level_kap"),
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
  return rows.find((row) => row?.key === weaponId || row?.id === weaponId) ?? null;
}

export function equipmentOption(payload, equipmentId) {
  const rows = Array.isArray(payload?.equipment_sets) ? payload.equipment_sets : [];
  return rows.find((row) => row?.id === equipmentId) ?? null;
}

export function appearanceOption(payload, appearanceId) {
  const rows = Array.isArray(payload?.appearances) ? payload.appearances : [];
  return rows.find((row) => row?.id === appearanceId) ?? null;
}

export function backgroundOptions(payload) {
  return Array.isArray(payload?.backgrounds) ? payload.backgrounds : [];
}

export function homelandOptions(payload) {
  return Array.isArray(payload?.homelands) ? payload.homelands : [];
}

export function religionOptions(payload) {
  return Array.isArray(payload?.religions) ? payload.religions : [];
}

export function alignmentOptions(payload) {
  return Array.isArray(payload?.alignments) ? payload.alignments : [];
}

export function alignmentRecommendation(payload) {
  const recommendation = isObject(payload?.alignment_recommendation)
    ? payload.alignment_recommendation
    : {};
  const label =
    typeof recommendation.label === "string"
      ? recommendation.label.replace(/^Jellem:\s*/, "")
      : "";
  return {
    first: typeof recommendation.first === "string" ? recommendation.first : null,
    second: typeof recommendation.second === "string" ? recommendation.second : null,
    label,
  };
}

export function stepBackground(draft, option, delta) {
  const next = cloneDraft(draft);
  const id = typeof option?.id === "string" ? option.id : "";
  if (id === "") {
    return next;
  }
  const costs = Array.isArray(option.costs)
    ? option.costs.filter((value) => Number.isInteger(value) && value > 0).sort((a, b) => a - b)
    : [];
  const index = next.backgrounds.findIndex((item) => item.id === id);
  const current = index >= 0 ? next.backgrounds[index] : null;
  const currentPoints = current === null ? 0 : current.points;
  const amount = Number.isFinite(delta) ? delta : 0;
  let target = 0;
  if (amount > 0) {
    target = costs.find((value) => value > currentPoints) ?? currentPoints;
  } else if (amount < 0 && current !== null) {
    const lower = costs.filter((value) => value < currentPoints);
    target = lower.length > 0 ? lower[lower.length - 1] : 0;
  } else {
    target = currentPoints;
  }
  if (target <= 0) {
    if (index >= 0) {
      next.backgrounds.splice(index, 1);
    }
    return next;
  }
  const entry = { id, points: target };
  if (current !== null && typeof current.attribute === "string" && current.attribute !== "") {
    entry.attribute = current.attribute;
  }
  if (index >= 0) {
    next.backgrounds[index] = entry;
  } else {
    next.backgrounds.push(entry);
  }
  return next;
}

export function setBackgroundAttribute(draft, id, attribute) {
  const next = cloneDraft(draft);
  const entry = next.backgrounds.find((item) => item.id === id);
  if (!entry) {
    return next;
  }
  if (typeof attribute === "string" && attribute !== "") {
    entry.attribute = attribute;
  } else {
    delete entry.attribute;
  }
  return next;
}

export function setHomeland(draft, homeland) {
  const next = cloneDraft(draft);
  next.homeland = typeof homeland === "string" && homeland !== "" ? homeland : null;
  return next;
}

export function setReligion(draft, religion) {
  const next = cloneDraft(draft);
  next.religion = typeof religion === "string" && religion !== "" ? religion : null;
  return next;
}

export function setAlignmentFirst(draft, first) {
  const next = cloneDraft(draft);
  next.alignment_first = typeof first === "string" && first !== "" ? first : null;
  return next;
}

export function setAlignmentSecond(draft, second) {
  const next = cloneDraft(draft);
  next.alignment_second = typeof second === "string" && second !== "" ? second : null;
  return next;
}

export function supportedPools(payload) {
  const classData = currentClass(payload);
  const pools = Array.isArray(classData?.supported_pools) ? classData.supported_pools : [];
  return pools.filter((pool) => typeof pool === "string");
}

export function recommendedPools(payload) {
  const classData = currentClass(payload);
  const source = isObject(classData?.recommended_pools) ? classData.recommended_pools : {};
  const result = {};
  for (const [pool, amount] of Object.entries(source)) {
    if (Number.isFinite(amount) && amount > 0) {
      result[pool] = amount;
    }
  }
  return result;
}

export function recommendedPoolAmount(payload, pool) {
  const recommended = recommendedPools(payload);
  return Number.isFinite(recommended[pool]) ? recommended[pool] : 0;
}

export function takeRecommendedPool(draft, pool, payload) {
  const next = cloneDraft(draft);
  const recommended = recommendedPoolAmount(payload, pool);
  const cost = purchaseCosts(payload)[pool] ?? 0;
  if (recommended <= 0 || cost <= 0) {
    return next;
  }
  const points = creatorPoints(payload);
  const current = Number.isFinite(next.pools[pool]) ? next.pools[pool] : 0;
  const budget = (points.kapRemaining ?? 0) + current * cost;
  const target = Math.max(0, Math.min(recommended, Math.floor(budget / cost)));
  if (target <= 0) {
    delete next.pools[pool];
  } else {
    next.pools[pool] = target;
  }
  return next;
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

function skillOptionKey(option) {
  if (isObject(option)) {
    if (typeof option.key === "string" && option.key !== "") {
      return option.key;
    }
    if (typeof option.id === "string" && option.id !== "") {
      return option.id;
    }
  }
  return null;
}

export function stepSkill(draft, option, delta) {
  const next = cloneDraft(draft);
  const key = skillOptionKey(option);
  if (key === null) {
    return next;
  }
  const starting = Number.isFinite(option.starting) ? option.starting : 0;
  const max = Number.isFinite(option.max_level) ? option.max_level : starting;
  const current = Number.isFinite(next.skills[key])
    ? next.skills[key]
    : Number.isFinite(option.current)
      ? option.current
      : starting;
  const amount = Number.isFinite(delta) ? delta : 0;
  const step = option.kind === "percent" && Number.isFinite(option.percent_increment) ? option.percent_increment : 1;
  const target = Math.max(starting, Math.min(max, current + amount * step));
  if (target <= 0 && starting <= 0) {
    delete next.skills[key];
  } else {
    next.skills[key] = target;
  }
  return next;
}

export function stepWeaponSkill(draft, option, delta) {
  const next = cloneDraft(draft);
  const key = skillOptionKey(option);
  if (key === null) {
    return next;
  }
  const starting = Number.isFinite(option.starting) ? option.starting : 0;
  const max = Number.isFinite(option.max_level) ? option.max_level : starting;
  const current = Number.isFinite(next.skills[key])
    ? next.skills[key]
    : Number.isFinite(option.current)
      ? option.current
      : starting;
  const amount = Number.isFinite(delta) ? delta : 0;
  const weaponDegree = option.skill === "fegyverhasznalat" && option.entry === "weapon";
  if (weaponDegree) {
    if (amount > 0) {
      const desired = current < 3 ? 3 : current + amount;
      const target = Math.min(max, Math.max(current, desired));
      if (target > current) {
        next.skills[key] = target;
      }
    } else if (amount < 0 && current > starting) {
      const target = Math.max(starting, current + amount);
      if (target < 3 && starting < 3) {
        delete next.skills[key];
      } else {
        next.skills[key] = target;
      }
    }
    return next;
  }
  const target = Math.max(starting, Math.min(max, current + amount));
  if (target <= 0) {
    delete next.skills[key];
  } else {
    next.skills[key] = target;
  }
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
