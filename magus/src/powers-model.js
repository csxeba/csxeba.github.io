export const FAVORITE_LIMIT = 4;

function favoritesKey(heroId) {
  return `magus-powers-fav-${heroId}`;
}

function favoriteListOf(favorites) {
  if (!Array.isArray(favorites)) {
    return [];
  }
  return favorites.filter((id) => typeof id === "string").slice(0, FAVORITE_LIMIT);
}

function copyCells(cells) {
  if (!Array.isArray(cells)) {
    return [];
  }
  const result = [];
  for (const cell of cells) {
    if (Array.isArray(cell) && cell.length === 2 && Number.isFinite(cell[0]) && Number.isFinite(cell[1])) {
      result.push([cell[0], cell[1]]);
    }
  }
  return result;
}

function normalizeAttribute(attribute, fallbackMax = 0) {
  if (attribute === null || typeof attribute !== "object") {
    return null;
  }
  const id =
    typeof attribute.id === "string" && attribute.id !== ""
      ? attribute.id
      : typeof attribute.attribute === "string"
        ? attribute.attribute
        : "";
  if (id === "") {
    return null;
  }
  const maxIntensity =
    Number.isInteger(attribute.max_intensity) && attribute.max_intensity >= 0
      ? attribute.max_intensity
      : fallbackMax;
  return {
    id,
    label:
      typeof attribute.label === "string" && attribute.label !== ""
        ? attribute.label
        : typeof attribute.name === "string" && attribute.name !== ""
          ? attribute.name
          : id,
    base: Number.isFinite(attribute.base) ? attribute.base : 0,
    max_intensity: maxIntensity,
    enabled: attribute.enabled === true,
    reason: attribute.reason ?? null,
  };
}

export function normalizePowerOption(option) {
  const source = option !== null && typeof option === "object" ? option : {};
  const id =
    typeof source.power === "string" && source.power !== ""
      ? source.power
      : typeof source.id === "string"
        ? source.id
        : "";
  const maxIntensity =
    Number.isInteger(source.max_intensity) && source.max_intensity > 0
      ? source.max_intensity
      : 1;
  return {
    id,
    power: id,
    name: typeof source.name === "string" && source.name !== "" ? source.name : id,
    school: typeof source.school === "string" ? source.school : null,
    pool: typeof source.pool === "string" ? source.pool : "",
    description: typeof source.description === "string" ? source.description : "",
    element: typeof source.element === "string" ? source.element : null,
    runes: Array.isArray(source.runes)
      ? source.runes.filter((value) => typeof value === "string" && value !== "")
      : [],
    enabled: source.enabled === true,
    legal: source.enabled === true,
    reason: source.reason ?? null,
    max_intensity: maxIntensity,
    costs: Array.isArray(source.costs) ? [...source.costs] : [],
    actions: Array.isArray(source.actions) ? [...source.actions] : [],
    resolution: Array.isArray(source.resolution)
      ? source.resolution.map((value) => (typeof value === "string" ? value : "now"))
      : [],
    initiative_loss: Array.isArray(source.initiative_loss)
      ? source.initiative_loss.map((value) => (typeof value === "string" ? value : "none"))
      : [],
    intensity_label: typeof source.intensity_label === "string" ? source.intensity_label : "",
    cost_label: typeof source.cost_label === "string" ? source.cost_label : "",
    cost_labels: Array.isArray(source.cost_labels)
      ? source.cost_labels.filter((entry) => typeof entry === "string")
      : [],
    target: typeof source.target === "string" && source.target !== "" ? source.target : "self",
    targets: Array.isArray(source.targets)
      ? source.targets
          .filter((entry) => entry !== null && typeof entry === "object")
          .map((entry) => ({
            id: typeof entry.id === "string" ? entry.id : "",
            ...(Number.isInteger(entry.min_intensity) && entry.min_intensity > 1
              ? { min_intensity: entry.min_intensity }
              : {}),
            max_intensity:
              Number.isInteger(entry.max_intensity) && entry.max_intensity >= 0
                ? entry.max_intensity
                : maxIntensity,
            enabled: entry.enabled === true,
            reason: entry.reason ?? null,
          }))
          .filter((entry) => entry.id !== "")
      : [],
    cells: copyCells(source.cells),
    radius: Number.isFinite(source.radius) ? source.radius : 0,
    effective_e: Array.isArray(source.effective_e)
      ? source.effective_e.filter((value) => Number.isInteger(value) && value >= 1)
      : [],
    attributes: Array.isArray(source.attributes)
      ? source.attributes
          .map((entry) => normalizeAttribute(entry, maxIntensity))
          .filter((entry) => entry !== null)
      : [],
    upkeep: Number.isInteger(source.upkeep) && source.upkeep > 0 ? source.upkeep : 0,
    rest_rounds:
      Number.isInteger(source.rest_rounds) && source.rest_rounds > 0
        ? source.rest_rounds
        : 0,
    preview_list: Array.isArray(source.preview_list)
      ? source.preview_list.filter((entry) => typeof entry === "string" && entry !== "")
      : [],
    default_intensity: 1,
  };
}

function powerOptionsOf(options) {
  if (Array.isArray(options)) {
    return options;
  }
  if (options !== null && typeof options === "object" && Array.isArray(options.powers)) {
    return options.powers;
  }
  return [];
}

function normalizePools(pools) {
  if (!Array.isArray(pools)) {
    return [];
  }
  const result = [];
  for (const pool of pools) {
    if (pool === null || typeof pool !== "object") {
      continue;
    }
    if (typeof pool.id !== "string") {
      continue;
    }
    result.push({
      ...pool,
      id: pool.id,
      label: typeof pool.label === "string" ? pool.label : pool.id,
      current: Number.isFinite(pool.current) ? pool.current : 0,
      max: Number.isFinite(pool.max) ? pool.max : 0,
    });
  }
  return result;
}

function normalizeSchools(schools) {
  if (!Array.isArray(schools)) {
    return [];
  }
  return schools
    .filter((school) => school !== null && typeof school === "object" && typeof school.id === "string")
    .map((school) => ({
      ...school,
      id: school.id,
      name: typeof school.name === "string" && school.name !== "" ? school.name : school.id,
      degree: Number.isInteger(school.degree) ? school.degree : 0,
    }));
}

function normalizeActive(active) {
  if (!Array.isArray(active)) {
    return [];
  }
  return active
    .filter((entry) => entry !== null && typeof entry === "object")
    .map((entry) => ({
      ...entry,
      id: typeof entry.id === "string" ? entry.id : "",
      name:
        typeof entry.name === "string" && entry.name !== ""
          ? entry.name
          : typeof entry.id === "string"
            ? entry.id
            : "",
      rounds_left: Number.isInteger(entry.rounds_left) ? entry.rounds_left : null,
    }));
}

function normalizePending(pending) {
  if (pending === null || pending === undefined || typeof pending !== "object") {
    return null;
  }
  if (typeof pending.id !== "string") {
    return null;
  }
  return {
    ...pending,
    id: pending.id,
    name: typeof pending.name === "string" && pending.name !== "" ? pending.name : pending.id,
  };
}

export function powerUser(fighter) {
  const block = fighter?.character_sheet?.powers ?? fighter?.powers;
  if (block === null || block === undefined || typeof block !== "object" || Array.isArray(block)) {
    return false;
  }
  if (Array.isArray(block.schools)) {
    return block.schools.length > 0;
  }
  if (Array.isArray(block.pools)) {
    return block.pools.length > 0;
  }
  if (Array.isArray(block.known)) {
    return block.known.length > 0;
  }
  return false;
}

export function loadFavorites(storage, heroId) {
  try {
    const raw = storage?.getItem?.(favoritesKey(heroId));
    if (typeof raw !== "string") {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((id) => typeof id === "string").slice(0, FAVORITE_LIMIT);
  } catch {
    return [];
  }
}

export function toggleFavorite(storage, heroId, powerId) {
  const current = loadFavorites(storage, heroId);
  let next = current;
  if (typeof powerId === "string" && current.includes(powerId)) {
    next = current.filter((id) => id !== powerId);
  } else if (
    typeof powerId === "string" &&
    powerId.length > 0 &&
    current.length < FAVORITE_LIMIT
  ) {
    next = [...current, powerId];
  }
  if (next !== current) {
    try {
      storage?.setItem?.(favoritesKey(heroId), JSON.stringify(next));
    } catch {
      return [...next];
    }
  }
  return [...next];
}

export function mergePowerState(fullPowers, livePowers) {
  const merged =
    fullPowers !== null && typeof fullPowers === "object" && !Array.isArray(fullPowers)
      ? { ...fullPowers }
      : {};
  if (livePowers !== null && typeof livePowers === "object" && !Array.isArray(livePowers)) {
    for (const key of ["pools", "schools", "known", "active"]) {
      if (Array.isArray(livePowers[key])) {
        merged[key] = livePowers[key].map((entry) =>
          entry !== null && typeof entry === "object" ? { ...entry } : entry,
        );
      }
    }
    if (Object.hasOwn(livePowers, "pending")) {
      merged.pending =
        livePowers.pending !== null && typeof livePowers.pending === "object"
          ? { ...livePowers.pending }
          : null;
    }
  }
  return merged;
}

export function powerRows(options, state = null) {
  const activeIds = new Set(
    Array.isArray(state?.active)
      ? state.active.map((entry) => entry?.id).filter((id) => typeof id === "string")
      : [],
  );
  const rows = [];
  for (const raw of powerOptionsOf(options)) {
    if (raw === null || typeof raw !== "object") {
      continue;
    }
    const row = normalizePowerOption(raw);
    row.favorite = false;
    row.active = activeIds.has(row.id);
    rows.push(row);
  }
  return rows;
}

function rowCost(row) {
  const cost = Array.isArray(row.costs) ? row.costs[0] : undefined;
  if (Number.isFinite(cost)) {
    return cost;
  }
  const match =
    typeof row.cost_label === "string" ? row.cost_label.match(/\d+/) : null;
  return match === null ? Number.POSITIVE_INFINITY : Number(match[0]);
}

function orderedRows(rows) {
  return [...rows].sort((left, right) => {
    const leftGroup = left.enabled === true ? 0 : 1;
    const rightGroup = right.enabled === true ? 0 : 1;
    if (leftGroup !== rightGroup) {
      return leftGroup - rightGroup;
    }
    const leftCost = rowCost(left);
    const rightCost = rowCost(right);
    if (leftCost === rightCost) {
      return 0;
    }
    return leftCost < rightCost ? -1 : 1;
  });
}

function groupRows(pools, rows) {
  const groups = [];
  const known = new Set();
  for (const pool of pools) {
    known.add(pool.id);
    groups.push({
      id: pool.id,
      label: pool.label,
      current: pool.current,
      max: pool.max,
      rows: orderedRows(rows.filter((row) => row.pool === pool.id)),
    });
  }
  for (const row of rows) {
    if (known.has(row.pool)) {
      continue;
    }
    known.add(row.pool);
    groups.push({
      id: row.pool,
      label: row.pool,
      current: null,
      max: null,
      rows: orderedRows(rows.filter((candidate) => candidate.pool === row.pool)),
    });
  }
  return groups;
}

export function powerPanelModel(
  fullPowers,
  optionsPowers,
  favorites = [],
  livePowers = null,
  meditate = undefined,
  pray = undefined,
  gatherFire = undefined,
) {
  const favoriteList = favoriteListOf(favorites);
  const merged = mergePowerState(fullPowers, livePowers);
  const state = {
    pools: normalizePools(merged.pools),
    schools: normalizeSchools(merged.schools),
    active: normalizeActive(merged.active),
    pending: normalizePending(merged.pending),
  };
  const rows = powerRows(optionsPowers, state).map((row) => ({
    ...row,
    favorite: favoriteList.includes(row.id),
  }));
  return {
    pools: state.pools,
    schools: state.schools,
    active: state.active,
    pending: state.pending,
    rows,
    groups: groupRows(state.pools, rows),
    favorites: favoriteList,
    meditate: {
      shown: meditate !== undefined,
      available: meditate === null,
      reason: meditate ?? null,
    },
    pray: {
      shown: pray !== undefined,
      available: pray === null,
      reason: pray ?? null,
    },
    gather_fire: {
      shown: gatherFire !== undefined,
      available: gatherFire === null,
      reason: gatherFire ?? null,
    },
  };
}

export function powerIntent(power, intensity = null, target = null, cell = null, attribute = null) {
  const intent = { kind: "cast", power };
  if (Number.isInteger(intensity)) {
    intent.intensity = intensity;
  }
  if (typeof target === "string" && target.length > 0) {
    intent.target = target;
  }
  if (Array.isArray(cell) && cell.length === 2) {
    intent.cell = [cell[0], cell[1]];
  }
  if (typeof attribute === "string" && attribute.length > 0) {
    intent.attribute = attribute;
  }
  return intent;
}

export function explorePowerIntent(
  actor,
  power,
  intensity = null,
  target = null,
  attribute = null,
) {
  const intent = { type: "cast", actor, power };
  if (Number.isInteger(intensity)) {
    intent.intensity = intensity;
  }
  if (typeof target === "string" && target.length > 0) {
    intent.target = target;
  }
  if (typeof attribute === "string" && attribute.length > 0) {
    intent.attribute = attribute;
  }
  return intent;
}

export function meditateIntent(actor) {
  return { type: "meditate", actor };
}

export function prayIntent(actor) {
  return { type: "pray", actor };
}

export function gatherFireIntent(actor) {
  return { type: "gather_fire", actor };
}

export function favoriteBarEntries(options, favorites) {
  const rows = powerRows(options);
  const result = [];
  for (const id of favoriteListOf(favorites)) {
    const row = rows.find((candidate) => candidate.id === id);
    if (row === undefined) {
      continue;
    }
    result.push({ ...row, favorite: true });
  }
  return result;
}

export function poolLabelOf(label) {
  return typeof label === "string" ? label : "";
}

