const STAT_KEYS = ["ke", "te", "ve", "ce"];

function statBlock(source) {
  const result = {};
  for (const stat of STAT_KEYS) {
    const value = source && typeof source === "object" ? source[stat] : undefined;
    result[stat] = Number.isFinite(value) ? value : 0;
  }
  return result;
}

function cloneEntry(entry) {
  if (!entry || typeof entry !== "object") {
    return entry;
  }
  return { ...entry };
}

function cloneSelection(selection) {
  const source = selection && typeof selection === "object" ? selection : {};
  return {
    hm_purchases: statBlock(source.hm_purchases),
    fp_purchase: Number.isFinite(source.fp_purchase) ? source.fp_purchase : 0,
    psi_purchase: Number.isFinite(source.psi_purchase) ? source.psi_purchase : 0,
    grace_purchase: Number.isFinite(source.grace_purchase) ? source.grace_purchase : 0,
    mana_purchase: Number.isFinite(source.mana_purchase) ? source.mana_purchase : 0,
    skill_purchases: Array.isArray(source.skill_purchases)
      ? source.skill_purchases.filter((entry) => entry && typeof entry === "object").map(cloneEntry)
      : [],
    attribute_raises: Array.isArray(source.attribute_raises)
      ? source.attribute_raises.filter((entry) => entry && typeof entry === "object").map(cloneEntry)
      : [],
    auto_hm: statBlock(source.auto_hm),
  };
}

function skillRows(sheet) {
  if (Array.isArray(sheet?.level_up?.skills)) {
    return sheet.level_up.skills;
  }
  if (Array.isArray(sheet?.skills)) {
    return sheet.skills;
  }
  if (Array.isArray(sheet?.levelUp?.skills)) {
    return sheet.levelUp.skills;
  }
  return [];
}

function isUnarmedTarget(skill, weapon) {
  return (
    skill === "pusztakezes_harc" ||
    weapon === undefined ||
    weapon === null ||
    weapon === "unarmed"
  );
}

function weaponsMatch(rowWeapon, actionWeapon, skill) {
  if (skill === "pusztakezes_harc" || actionWeapon === "unarmed") {
    return (
      rowWeapon === undefined ||
      rowWeapon === null ||
      rowWeapon === "unarmed" ||
      skill === "pusztakezes_harc"
    );
  }
  if (actionWeapon === undefined || actionWeapon === null) {
    return rowWeapon === undefined || rowWeapon === null;
  }
  return rowWeapon === actionWeapon;
}

function sameTarget(entry, action) {
  if (entry?.skill !== action.skill) {
    return false;
  }
  if (typeof action.group === "string" && action.group !== "") {
    return (
      entry.group === action.group &&
      (entry.weapon === null || entry.weapon === undefined)
    );
  }
  if (entry.group !== null && entry.group !== undefined) {
    return false;
  }
  return weaponsMatch(entry.weapon, action.weapon, action.skill);
}

function findSkill(sheet, action) {
  const rows = skillRows(sheet);
  for (const row of rows) {
    if (!row || typeof row !== "object" || row.id !== action.skill) {
      continue;
    }
    if (typeof action.group === "string" && action.group !== "") {
      if (row.entry === "group" && row.weapon_group === action.group) {
        return row;
      }
      continue;
    }
    if (row.entry === "group") {
      continue;
    }
    if (weaponsMatch(row.weapon_id, action.weapon, action.skill)) {
      return row;
    }
  }
  return null;
}

function targetFields(action) {
  const fields = { skill: action.skill };
  if (typeof action.group === "string" && action.group !== "") {
    fields.group = action.group;
    return fields;
  }
  if (!isUnarmedTarget(action.skill, action.weapon)) {
    fields.weapon = action.weapon;
  }
  return fields;
}

function putEntry(entries, action, nextEntry) {
  const index = entries.findIndex((entry) => sameTarget(entry, action));
  if (nextEntry === null) {
    if (index >= 0) {
      entries.splice(index, 1);
    }
    return;
  }
  if (index >= 0) {
    entries[index] = nextEntry;
  } else {
    entries.push(nextEntry);
  }
}

function bumpStat(block, stat, delta) {
  if (!STAT_KEYS.includes(stat)) {
    return;
  }
  const amount = Number.isFinite(delta) ? delta : 0;
  const current = Number.isFinite(block[stat]) ? block[stat] : 0;
  block[stat] = Math.max(0, current + amount);
}

function stepSkillDegree(sheet, next, action) {
  const row = findSkill(sheet, action);
  const current = Number.isFinite(row?.current_level) ? row.current_level : 0;
  const max = Number.isFinite(row?.max_level) ? row.max_level : current;
  const requested = Number.isFinite(action.to) ? action.to : current;
  const target = Math.max(current, Math.min(max, requested));
  if (target <= current) {
    putEntry(next.skill_purchases, action, null);
    return;
  }
  putEntry(next.skill_purchases, action, { ...targetFields(action), to: target });
}

function stepSkillPercent(sheet, next, action) {
  const row = findSkill(sheet, action);
  const current = Number.isFinite(row?.current_level) ? row.current_level : 0;
  const max = Number.isFinite(row?.max_level) ? row.max_level : current;
  const increment = Number.isFinite(row?.percent_increment) ? row.percent_increment : 0;
  const existing = next.skill_purchases.find((entry) => sameTarget(entry, action));
  const existingSteps = Number.isFinite(existing?.percent_steps) ? existing.percent_steps : 0;
  let requestedSteps;
  if (Number.isFinite(action.delta)) {
    requestedSteps = existingSteps + action.delta;
  } else if (Number.isFinite(action.percent_steps)) {
    requestedSteps = action.percent_steps;
  } else if (Number.isFinite(action.steps)) {
    requestedSteps = action.steps;
  } else {
    requestedSteps = existingSteps;
  }
  const maxSteps = increment > 0 ? Math.floor((max - current) / increment) : existingSteps;
  const steps = Math.max(0, Math.min(Math.max(0, maxSteps), requestedSteps));
  if (steps <= 0) {
    putEntry(next.skill_purchases, action, null);
    return;
  }
  putEntry(next.skill_purchases, action, { ...targetFields(action), percent_steps: steps });
}

function stepAttributeRaise(next, action) {
  const attribute = typeof action.attribute === "string" ? action.attribute : "";
  if (attribute.length === 0) {
    putEntry(next.attribute_raises, action, null);
    return;
  }
  putEntry(next.attribute_raises, action, { ...targetFields(action), attribute });
}

export function createLevelUpDraft(sheet) {
  return {
    hm_purchases: { ke: 0, te: 0, ve: 0, ce: 0 },
    fp_purchase: 0,
    psi_purchase: 0,
    grace_purchase: 0,
    mana_purchase: 0,
    skill_purchases: [],
    attribute_raises: [],
    auto_hm: { ke: 0, te: 0, ve: 0, ce: 0 },
  };
}

export function recommendedPools(sheet) {
  const source = sheet?.level_up?.recommended_pools;
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    return {};
  }
  const result = {};
  for (const [pool, amount] of Object.entries(source)) {
    if (Number.isFinite(amount) && amount > 0) {
      result[pool] = amount;
    }
  }
  return result;
}

export function takeRecommendedPool(sheet, selection, pool) {
  const next = cloneSelection(selection);
  const recommended = recommendedPools(sheet);
  const amount = Number.isFinite(recommended[pool]) ? recommended[pool] : 0;
  const costs = sheet?.level_up?.costs;
  const cost = costs && typeof costs === "object" && Number.isFinite(costs[pool]) ? costs[pool] : 0;
  if (amount <= 0 || cost <= 0) {
    return next;
  }
  const available = availableKap(sheet, null);
  if (available === null) {
    return next;
  }
  const field = `${pool}_purchase`;
  const withoutPool = { ...cloneSelection(selection), [field]: 0 };
  const otherCost = selectionCost(sheet, withoutPool);
  if (otherCost === null) {
    return next;
  }
  const budget = available - otherCost;
  next[field] = Math.max(0, Math.min(amount, Math.floor(budget / cost)));
  return next;
}

export function stepSelection(sheet, selection, action) {
  const next = cloneSelection(selection);
  const kind = action?.kind;
  if (kind === "recommended_pool") {
    return takeRecommendedPool(sheet, selection, action.pool);
  }
  if (kind === "hm") {
    bumpStat(next.hm_purchases, action.stat, action.delta);
  } else if (kind === "fp") {
    next.fp_purchase = Math.max(0, next.fp_purchase + (Number.isFinite(action.delta) ? action.delta : 0));
  } else if (kind === "psi") {
    next.psi_purchase = Math.max(0, next.psi_purchase + (Number.isFinite(action.delta) ? action.delta : 0));
  } else if (kind === "grace") {
    next.grace_purchase = Math.max(0, next.grace_purchase + (Number.isFinite(action.delta) ? action.delta : 0));
  } else if (kind === "mana") {
    next.mana_purchase = Math.max(0, next.mana_purchase + (Number.isFinite(action.delta) ? action.delta : 0));
  } else if (kind === "skill_degree") {
    stepSkillDegree(sheet, next, action);
  } else if (kind === "skill_percent") {
    stepSkillPercent(sheet, next, action);
  } else if (kind === "attribute_raise") {
    stepAttributeRaise(next, action);
  } else if (kind === "auto_hm") {
    bumpStat(next.auto_hm, action.stat, action.delta);
  }
  return next;
}

function nonZeroStats(source) {
  const result = {};
  for (const stat of STAT_KEYS) {
    const value = source && typeof source === "object" ? source[stat] : undefined;
    if (Number.isFinite(value) && value !== 0) {
      result[stat] = value;
    }
  }
  return result;
}

function cleanTarget(entry) {
  const result = { skill: entry.skill };
  if (typeof entry.group === "string" && entry.group !== "") {
    result.group = entry.group;
    return result;
  }
  if (!isUnarmedTarget(entry.skill, entry.weapon)) {
    result.weapon = entry.weapon;
  }
  return result;
}

function cleanSkillPurchase(entry) {
  if (!entry || typeof entry !== "object" || typeof entry.skill !== "string" || entry.skill.length === 0) {
    return null;
  }
  const result = cleanTarget(entry);
  if (Number.isFinite(entry.to)) {
    result.to = entry.to;
  }
  if (Number.isFinite(entry.percent_steps)) {
    result.percent_steps = entry.percent_steps;
  }
  return result;
}

function cleanAttributeRaise(entry) {
  if (!entry || typeof entry !== "object" || typeof entry.skill !== "string" || entry.skill.length === 0) {
    return null;
  }
  if (typeof entry.attribute !== "string" || entry.attribute.length === 0) {
    return null;
  }
  const result = cleanTarget(entry);
  result.attribute = entry.attribute;
  return result;
}

export function selectionForRequest(selection) {
  const source = selection && typeof selection === "object" ? selection : {};
  const request = {};
  const hm = nonZeroStats(source.hm_purchases);
  if (Object.keys(hm).length > 0) {
    request.hm_purchases = hm;
  }
  if (Number.isFinite(source.fp_purchase) && source.fp_purchase !== 0) {
    request.fp_purchase = source.fp_purchase;
  }
  if (Number.isFinite(source.psi_purchase) && source.psi_purchase !== 0) {
    request.psi_purchase = source.psi_purchase;
  }
  if (Number.isFinite(source.grace_purchase) && source.grace_purchase !== 0) {
    request.grace_purchase = source.grace_purchase;
  }
  if (Number.isFinite(source.mana_purchase) && source.mana_purchase !== 0) {
    request.mana_purchase = source.mana_purchase;
  }
  const skills = Array.isArray(source.skill_purchases)
    ? source.skill_purchases.map(cleanSkillPurchase).filter((entry) => entry !== null)
    : [];
  if (skills.length > 0) {
    request.skill_purchases = skills;
  }
  const raises = Array.isArray(source.attribute_raises)
    ? source.attribute_raises.map(cleanAttributeRaise).filter((entry) => entry !== null)
    : [];
  if (raises.length > 0) {
    request.attribute_raises = raises;
  }
  const auto = nonZeroStats(source.auto_hm);
  if (Object.keys(auto).length > 0) {
    request.auto_hm = auto;
  }
  return request;
}

export function levelUpKapModel(sheet) {
  const kap = sheet?.level_up?.kap;
  if (kap === null || kap === undefined || typeof kap !== "object") {
    return null;
  }
  const pool = Number.isFinite(kap.pool) ? kap.pool : 50;
  const backgrounds = Number.isFinite(kap.backgrounds) ? kap.backgrounds : 0;
  const perLevel = Number.isFinite(kap.per_level) ? kap.per_level : pool - backgrounds;
  const reductionReason =
    typeof kap.reduction_reason === "string" && kap.reduction_reason !== ""
      ? kap.reduction_reason
      : backgrounds > 0
        ? `Szintenként ${backgrounds} KAP levonva.`
        : null;
  return {
    pool,
    backgrounds,
    classCost: Number.isFinite(kap.class_cost) ? kap.class_cost : 0,
    backgroundCost: Number.isFinite(kap.background_cost) ? kap.background_cost : 0,
    perLevel,
    reductionReason,
    unspent: Number.isFinite(kap.unspent) ? kap.unspent : 0,
    available: Number.isFinite(kap.available)
      ? kap.available
      : (Number.isFinite(kap.unspent) ? kap.unspent : 0) + pool - backgrounds,
  };
}

function availableKap(sheet, preview) {
  if (Number.isFinite(preview?.kap_remaining)) {
    return preview.kap_remaining;
  }
  const kap = sheet?.level_up?.kap;
  if (kap === null || typeof kap !== "object") {
    return null;
  }
  if (Number.isFinite(kap.available)) {
    return kap.available;
  }
  if (![kap.pool, kap.unspent, kap.backgrounds].some(Number.isFinite)) {
    return null;
  }
  const pool = Number.isFinite(kap.pool) ? kap.pool : 0;
  const unspent = Number.isFinite(kap.unspent) ? kap.unspent : 0;
  const backgrounds = Number.isFinite(kap.backgrounds) ? kap.backgrounds : 0;
  return unspent + pool - backgrounds;
}

export function kpText(value) {
  return typeof value === "string" && value !== "" ? value.replaceAll("KAP", "Kp") : "";
}

function nonNegativeInt(value) {
  return Number.isInteger(value) && value >= 0;
}

export function selectionCost(sheet, draft) {
  if (draft === null || typeof draft !== "object") {
    return null;
  }
  const costs = sheet?.level_up?.costs;
  if (costs === null || typeof costs !== "object") {
    return null;
  }
  let total = 0;
  const add = (count, price) => {
    if (!nonNegativeInt(count) || !nonNegativeInt(price)) {
      return false;
    }
    total += count * price;
    return true;
  };
  const hm = draft.hm_purchases ?? {};
  let hmCount = 0;
  for (const stat of STAT_KEYS) {
    const value = hm[stat] ?? 0;
    if (!nonNegativeInt(value)) {
      return null;
    }
    hmCount += value;
  }
  if (!add(hmCount, costs.hm ?? 0)) {
    return null;
  }
  for (const [field, key] of [
    ["fp_purchase", "fp"],
    ["psi_purchase", "psi"],
    ["grace_purchase", "grace"],
    ["mana_purchase", "mana"],
  ]) {
    if (!add(draft[field] ?? 0, costs[key] ?? 0)) {
      return null;
    }
  }
  for (const purchase of Array.isArray(draft.skill_purchases) ? draft.skill_purchases : []) {
    if (
      purchase === null ||
      typeof purchase !== "object" ||
      typeof purchase.skill !== "string" ||
      purchase.skill === ""
    ) {
      return null;
    }
    const row = findSkill(sheet, purchase);
    if (row === null) {
      return null;
    }
    if (row.kind === "percent") {
      if (!add(purchase.percent_steps, costs.percent_step_cost ?? 0)) {
        return null;
      }
      continue;
    }
    const table = Array.isArray(row.costs) ? row.costs : null;
    const current = Number.isFinite(row.current_level) ? row.current_level : 0;
    const to = purchase.to;
    if (
      table === null ||
      !Number.isInteger(to) ||
      to < 1 ||
      to > table.length ||
      current < 0 ||
      current > table.length
    ) {
      return null;
    }
    const targetCost = table[to - 1];
    const currentCost = current > 0 ? table[current - 1] : 0;
    if (!Number.isFinite(targetCost) || !Number.isFinite(currentCost)) {
      return null;
    }
    total += targetCost - currentCost;
  }
  return total;
}

export function levelUpSummary(sheet, preview, draft = null) {
  const valid = preview?.valid === true;
  const base = availableKap(sheet, null);
  const spent = draft === null ? null : selectionCost(sheet, draft);
  const draftRemaining = base !== null && spent !== null ? base - spent : null;
  const kapRemaining =
    valid && Number.isFinite(preview?.kap_remaining)
      ? preview.kap_remaining
      : draftRemaining !== null
        ? draftRemaining
        : availableKap(sheet, preview);
  const rawReason = preview?.reason;
  return {
    valid,
    reason: typeof rawReason === "string" && rawReason !== "" ? kpText(rawReason) : null,
    kapRemaining,
    automatic: preview?.automatic ?? null,
    warning:
      typeof preview?.warning === "string" && preview.warning !== ""
        ? kpText(preview.warning)
        : null,
    sheet: preview?.sheet ?? null,
  };
}

export function canCommit(sheet, preview) {
  return preview?.valid === true;
}

export function unlockedPowerText(skill, selected = 0) {
  const offers = Array.isArray(skill?.powers_by_degree) ? skill.powers_by_degree : [];
  if (offers.length === 0) {
    return "";
  }
  const first = offers[0].degree;
  const reached = Math.max(first, selected);
  const gained = offers.filter((entry) => entry.degree <= reached).flatMap((entry) => entry.powers);
  const later = offers
    .filter((entry) => entry.degree > reached && entry.powers.length > 0)
    .map((entry) => `${entry.degree}. fok: ${entry.powers.join(", ")}`)
    .join("; ");
  const parts = [];
  if (gained.length > 0) {
    const degree = reached > first ? `${reached}. fokig` : `${reached}. fok`;
    parts.push(`Új képességek (${degree}): ${gained.join(", ")}`);
  }
  if (later !== "") {
    parts.push(`${gained.length > 0 ? "később" : "Később"}: ${later}`);
  }
  return parts.join(" · ");
}
