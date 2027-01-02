import { normalizePowerOption } from "./powers-model.js";

const TARGET_KINDS = new Set([
  "ally_touch",
  "self_or_ally_touch",
  "ally_ranged",
  "enemy_touch",
  "enemy_ranged",
  "any_ranged",
]);
const CELL_KINDS = new Set(["cell", "line", "self_area"]);

function sameCell(left, right) {
  return (
    Array.isArray(left) &&
    Array.isArray(right) &&
    left[0] === right[0] &&
    left[1] === right[1]
  );
}

function pointCell(cell) {
  if (Array.isArray(cell) && cell.length === 2) {
    return Number.isInteger(cell[0]) && Number.isInteger(cell[1])
      ? [cell[0], cell[1]]
      : null;
  }
  return null;
}

function validCell(cell) {
  return pointCell(cell) !== null;
}

function normalizeCellList(cells) {
  if (!Array.isArray(cells)) {
    return [];
  }
  const result = [];
  for (const cell of cells) {
    const point = pointCell(cell);
    if (point !== null) {
      result.push(point);
    }
  }
  return result;
}

function stepAfterAttribute(option) {
  if (TARGET_KINDS.has(option.target)) {
    return "target";
  }
  if (CELL_KINDS.has(option.target)) {
    return "cell";
  }
  return "ready";
}

function stepAfterIntensity(option) {
  if (option.attributes.length > 0) {
    return "attribute";
  }
  return stepAfterAttribute(option);
}

function intensityLimit(flow, option = flow.option) {
  let limit =
    Number.isInteger(option.max_intensity) && option.max_intensity > 0
      ? option.max_intensity
      : 1;
  if (typeof flow.attribute === "string") {
    const entry = option.attributes.find((candidate) => candidate.id === flow.attribute);
    if (entry !== undefined && Number.isInteger(entry.max_intensity)) {
      limit = Math.min(limit, Math.max(1, entry.max_intensity));
    }
  }
  if (typeof flow.target === "string") {
    const entry = option.targets.find((candidate) => candidate.id === flow.target);
    if (entry !== undefined && Number.isInteger(entry.max_intensity)) {
      limit = Math.min(limit, Math.max(1, entry.max_intensity));
    }
  }
  return Math.max(1, limit);
}

function intensityFloor(flow, targetId) {
  const entry = flow.option.targets.find((candidate) => candidate.id === targetId);
  return entry !== undefined && Number.isInteger(entry.min_intensity)
    ? Math.max(1, entry.min_intensity)
    : 1;
}

export function castPreviewIntensity(flow) {
  if (flow === null || flow === undefined) {
    return 1;
  }
  let intensity = flow.intensity;
  if (flow.step === "target" && typeof flow.hoverTarget === "string") {
    const entry = flow.option.targets.find((candidate) => candidate.id === flow.hoverTarget);
    if (entry !== undefined && Number.isInteger(entry.max_intensity)) {
      intensity = Math.min(intensity, Math.max(1, entry.max_intensity));
    }
    intensity = Math.max(intensity, intensityFloor(flow, flow.hoverTarget));
  }
  return intensity;
}

function copyAffected(list) {
  if (!Array.isArray(list)) {
    return [];
  }
  const result = [];
  for (const entry of list) {
    if (entry === null || typeof entry !== "object") {
      continue;
    }
    const id = typeof entry.id === "string" ? entry.id : "";
    const name =
      typeof entry.name === "string" && entry.name !== ""
        ? entry.name
        : id;
    if (id === "" && name === "") {
      continue;
    }
    result.push({ id, name, ally: entry.ally === true });
  }
  return result;
}

function emptyPreviewState() {
  return {
    areaCells: [],
    affected: [],
    affectedIds: [],
    allyNames: [],
    enemyNames: [],
    harmful: false,
    hitChance: null,
    overhitChance: null,
    resistChance: null,
    resistBreakdown: null,
    needsConfirm: false,
    reason: null,
    warning: null,
    damage: null,
    healing: null,
    perRound: false,
    hint: null,
  };
}

function uniqueNames(names) {
  const seen = new Set();
  const result = [];
  for (const name of names) {
    if (seen.has(name)) {
      continue;
    }
    seen.add(name);
    result.push(name);
  }
  return result;
}

function previewHint({
  affected,
  allyNames,
  hitChance,
  overhitChance,
  resistChance,
  resistBreakdown,
  needsConfirm,
  reason,
  warning,
  damage,
  healing,
  perRound,
}) {
  const parts = [];
  const enemies = uniqueNames(
    affected.filter((entry) => entry.ally !== true).map((entry) => entry.name),
  );
  const allies = uniqueNames(
    affected.filter((entry) => entry.ally === true).map((entry) => entry.name),
  );
  const warnedAllies = uniqueNames(allyNames);
  if (enemies.length > 0) {
    parts.push(`Ellenfelek: ${enemies.join(", ")}`);
  }
  if (allies.length > 0 && needsConfirm !== true) {
    parts.push(`Szövetségesek: ${allies.join(", ")}`);
  }
  if (typeof reason === "string" && reason !== "") {
    parts.push(reason);
  } else {
    if (Number.isInteger(hitChance) && Number.isInteger(overhitChance)) {
      const overhit = overhitChance > 0 ? ` (${overhitChance}%)` : "";
      parts.push(`Találati esély: ${hitChance}%${overhit}`);
    }
    if (Number.isInteger(resistChance)) {
      parts.push(`Célpont ellenállási esélye: ${resistChance}%`);
      if (Number.isInteger(hitChance)) {
        parts.push(`Siker esélye: ${hitChance}%`);
      }
    }
    if (resistBreakdown !== null && typeof resistBreakdown === "object") {
      parts.push(
        `ME: természetes ${resistBreakdown.natural} · statikus ${resistBreakdown.static}` +
          ` · dinamikus ${resistBreakdown.dynamic} · aura ${resistBreakdown.aura}` +
          ` = ${resistBreakdown.total} (k100, esély ${resistBreakdown.chance}%)`,
      );
    }
    if (typeof damage === "string" && damage !== "") {
      parts.push(`${perRound === true ? "Sebzés/kör" : "Sebzés"}: ${damage}`);
    }
    if (typeof healing === "string" && healing !== "") {
      parts.push(`Gyógyítás: ${healing}`);
    }
  }
  if (typeof warning === "string" && warning !== "") {
    parts.push(warning);
  }
  if (needsConfirm === true && warnedAllies.length > 0) {
    parts.push(
      `Saját társat is érint: ${warnedAllies.join(", ")}. Kattints újra a megerősítéshez.`,
    );
  }
  return parts.length === 0 ? null : parts.join(" · ");
}

export function castFlow(option) {
  const normalized = normalizePowerOption(option);
  return {
    option: normalized,
    step: "intensity",
    intensity: 1,
    attribute: null,
    target: null,
    cell: null,
    hover: null,
    hoverTarget: null,
    ...emptyPreviewState(),
    confirming: false,
  };
}

export function castSetIntensity(flow, intensity) {
  if (flow === null || flow === undefined) {
    return null;
  }
  if (!Number.isInteger(intensity) || intensity < 1) {
    return flow;
  }
  const next = Math.max(
    intensityFloor(flow, flow.target),
    Math.min(intensity, intensityLimit(flow)),
  );
  if (next === flow.intensity) {
    return flow;
  }
  return {
    ...flow,
    intensity: next,
    ...emptyPreviewState(),
    confirming: false,
  };
}

export function castChooseAttribute(flow, attributeId) {
  if (flow === null || flow === undefined || flow.step !== "attribute") {
    return flow;
  }
  const attribute = flow.option.attributes.find((entry) => entry.id === attributeId) ?? null;
  if (attribute === null || attribute.enabled !== true) {
    return flow;
  }
  return {
    ...flow,
    attribute: attribute.id,
    intensity: Math.min(flow.intensity, Math.max(1, attribute.max_intensity)),
    step: stepAfterAttribute(flow.option),
    ...emptyPreviewState(),
    confirming: false,
  };
}

export function castChooseTarget(flow, targetId) {
  if (flow === null || flow === undefined || flow.step !== "target") {
    return flow;
  }
  const entry = flow.option.targets.find((candidate) => candidate.id === targetId) ?? null;
  if (entry === null || entry.enabled !== true) {
    return flow;
  }
  const nextIntensity = Math.max(
    intensityFloor(flow, targetId),
    Math.min(flow.intensity, intensityLimit({ ...flow, target: targetId })),
  );
  const changed = nextIntensity !== flow.intensity;
  if (
    flow.needsConfirm === true &&
    flow.hoverTarget === targetId &&
    flow.confirming !== true
  ) {
    return { ...flow, intensity: nextIntensity, confirming: true };
  }
  return {
    ...flow,
    target: targetId,
    intensity: nextIntensity,
    step: "ready",
    ...(changed ? emptyPreviewState() : {}),
    confirming: false,
  };
}

export function castAutoChooseTarget(flow, actorId) {
  if (flow === null || flow === undefined || flow.step !== "target") {
    return flow;
  }
  if (typeof actorId !== "string" || actorId === "") {
    return flow;
  }
  const enabled = flow.option.targets.filter((entry) => entry.enabled === true);
  if (enabled.length !== 1 || enabled[0].id !== actorId) {
    return flow;
  }
  return castChooseTarget(flow, actorId);
}

export function castRefresh(flow, option) {
  if (flow === null || flow === undefined) {
    return null;
  }
  const normalized = normalizePowerOption(option);
  if (normalized.enabled !== true) {
    return null;
  }
  if (flow.intensity > normalized.max_intensity) {
    return null;
  }
  let attribute = flow.attribute;
  if (typeof attribute === "string") {
    const entry = normalized.attributes.find(
      (candidate) => candidate.id === attribute && candidate.enabled === true,
    );
    if (entry === undefined) {
      if (flow.step === "attribute") {
        attribute = null;
      } else {
        return null;
      }
    }
  }
  const allowed = normalizeCellList(normalized.cells);
  const hover =
    flow.step === "cell" && Array.isArray(flow.hover) &&
    !allowed.some((cell) => sameCell(cell, flow.hover))
      ? null
      : Array.isArray(flow.hover)
        ? [flow.hover[0], flow.hover[1]]
        : null;
  let hoverTarget =
    flow.step === "target" && typeof flow.hoverTarget === "string"
      ? flow.hoverTarget
      : null;
  if (
    hoverTarget !== null &&
    !normalized.targets.some((candidate) => candidate.id === hoverTarget && candidate.enabled === true)
  ) {
    hoverTarget = null;
  }
  const candidate = {
    ...flow,
    option: normalized,
    attribute,
    hover,
    hoverTarget,
  };
  const nextIntensity = Math.min(flow.intensity, intensityLimit(candidate));
  const next = { ...candidate, intensity: nextIntensity };
  if (
    nextIntensity !== flow.intensity ||
    (hover === null && flow.hover !== null) ||
    (hoverTarget === null && flow.hoverTarget !== null)
  ) {
    return { ...next, ...emptyPreviewState(), confirming: false };
  }
  return next;
}

export function castPreviewMatches(flow, preview) {
  if (
    flow === null ||
    flow === undefined ||
    preview === null ||
    preview === undefined ||
    typeof preview !== "object"
  ) {
    return false;
  }
  if (
    preview.power !== flow.option.power ||
    preview.intensity !== castPreviewIntensity(flow)
  ) {
    return false;
  }
  if (flow.step === "cell") {
    const previewCell = pointCell(preview.cell);
    return previewCell !== null && sameCell(previewCell, flow.hover);
  }
  if (flow.step === "target") {
    return typeof flow.hoverTarget === "string" && preview.target === flow.hoverTarget;
  }
  return false;
}

export function castApplyPreview(flow, preview) {
  if (flow === null || flow === undefined || preview === null || typeof preview !== "object") {
    return flow;
  }
  const areaCells = normalizeCellList(preview.cells);
  const affected = copyAffected(preview.affected);
  const affectedIds = affected.map((entry) => entry.id).filter((id) => id !== "");
  const allyNames = affected
    .filter((entry) => entry.ally === true)
    .map((entry) => entry.name);
  const harmful = preview.harmful === true;
  const needsConfirm = harmful && allyNames.length > 0;
  const hitChance = Number.isInteger(preview.hit_chance) ? preview.hit_chance : null;
  const overhitChance = Number.isInteger(preview.overhit_chance)
    ? preview.overhit_chance
    : null;
  const resistChance = Number.isInteger(preview.target_resist_chance)
    ? preview.target_resist_chance
    : null;
  const resistBreakdown =
    preview.target_resistance !== null &&
    typeof preview.target_resistance === "object" &&
    Number.isInteger(preview.target_resistance.chance)
      ? {
          natural: Number.isInteger(preview.target_resistance.natural)
            ? preview.target_resistance.natural
            : 0,
          static: Number.isInteger(preview.target_resistance.static)
            ? preview.target_resistance.static
            : 0,
          dynamic: Number.isInteger(preview.target_resistance.dynamic)
            ? preview.target_resistance.dynamic
            : 0,
          aura: Number.isInteger(preview.target_resistance.aura)
            ? preview.target_resistance.aura
            : 0,
          total: Number.isInteger(preview.target_resistance.total)
            ? preview.target_resistance.total
            : 0,
          chance: preview.target_resistance.chance,
        }
      : null;
  const reason =
    typeof preview.reason === "string" && preview.reason !== "" ? preview.reason : null;
  const warning =
    typeof preview.warning === "string" && preview.warning !== "" ? preview.warning : null;
  const damage = typeof preview.damage === "string" && preview.damage !== "" ? preview.damage : null;
  const healing =
    typeof preview.healing === "string" && preview.healing !== "" ? preview.healing : null;
  const perRound = preview.per_round === true;
  const hint = previewHint({
    affected,
    allyNames,
    hitChance,
    overhitChance,
    resistChance,
    resistBreakdown,
    needsConfirm,
    reason,
    warning,
    damage,
    healing,
    perRound,
  });
  return {
    ...flow,
    areaCells,
    affected,
    affectedIds,
    allyNames,
    enemyNames: affected
      .filter((entry) => entry.ally !== true)
      .map((entry) => entry.name),
    harmful,
    hitChance,
    overhitChance,
    resistChance,
    resistBreakdown,
    needsConfirm,
    reason,
    warning,
    damage,
    healing,
    perRound,
    hint,
  };
}

export function castHover(flow, cell, context = {}) {
  if (flow === null || flow === undefined) {
    return null;
  }
  if (!validCell(cell)) {
    return {
      ...flow,
      hover: null,
      ...emptyPreviewState(),
      confirming: false,
    };
  }
  const point = pointCell(cell);
  if (point === null) {
    return flow;
  }
  const hover = [point[0], point[1]];
  if (sameCell(flow.hover, hover)) {
    return flow;
  }
  const next = {
    ...flow,
    hover,
    ...emptyPreviewState(),
    confirming: false,
  };
  return castApplyPreview(next, {
    cells: [],
    affected: [],
    harmful: false,
    hit_chance: null,
    target_resist_chance: null,
  });
}

export function castHoverTarget(flow, targetId, hint = null) {
  if (flow === null || flow === undefined) {
    return null;
  }
  const nextId = typeof targetId === "string" && targetId !== "" ? targetId : null;
  if (flow.hoverTarget === nextId) {
    if (flow.hint !== null || flow.affected.length > 0 || flow.areaCells.length > 0) {
      return flow;
    }
    const nextHint = hint ?? flow.hint;
    return nextHint === flow.hint ? flow : { ...flow, hint: nextHint };
  }
  const next = {
    ...flow,
    hoverTarget: nextId,
    ...emptyPreviewState(),
    confirming: false,
    hint: typeof hint === "string" ? hint : null,
  };
  return next;
}

export function castClickCell(flow, cell, context = {}) {
  if (flow === null || flow === undefined || flow.step !== "cell" || !validCell(cell)) {
    return flow;
  }
  const allowed = normalizeCellList(flow.option.cells);
  if (!allowed.some((candidate) => sameCell(candidate, cell))) {
    return flow;
  }
  if (!sameCell(flow.hover, cell)) {
    return castHover(flow, cell, context);
  }
  if (flow.needsConfirm === true) {
    if (flow.confirming === true) {
      return {
        ...flow,
        cell: [cell[0], cell[1]],
        confirming: false,
        step: "ready",
      };
    }
    return {
      ...flow,
      cell: null,
      confirming: true,
      step: "cell",
    };
  }
  return {
    ...flow,
    cell: [cell[0], cell[1]],
    confirming: false,
    step: "ready",
  };
}

export function castAdvance(flow, value = undefined) {
  if (flow === null || flow === undefined) {
    return null;
  }
  if (flow.step === "intensity") {
    const next =
      Number.isInteger(value) && value >= 1
        ? Math.min(value, intensityLimit(flow))
        : flow.intensity;
    return {
      ...flow,
      intensity: next,
      step: stepAfterIntensity(flow.option),
      ...emptyPreviewState(),
      confirming: false,
    };
  }
  if (flow.step === "attribute") {
    if (typeof value === "string") {
      return castChooseAttribute(flow, value);
    }
    const first = flow.option.attributes.find((entry) => entry.enabled === true) ?? null;
    if (first === null) {
      return flow;
    }
    return castChooseAttribute(flow, first.id);
  }
  if (flow.step === "target") {
    if (typeof value === "string") {
      return castChooseTarget(flow, value);
    }
    if (typeof flow.target === "string") {
      return { ...flow, step: "ready" };
    }
    return flow;
  }
  if (flow.step === "cell") {
    if (validCell(value)) {
      return castClickCell(flow, value, {});
    }
    if (validCell(flow.cell)) {
      return { ...flow, step: "ready" };
    }
    return flow;
  }
  return flow;
}

export function castCancel() {
  return null;
}

export function castAllowedCells(flow) {
  if (flow === null || flow === undefined) {
    return [];
  }
  return normalizeCellList(flow.option.cells);
}

export function castTargetMarkers(flow) {
  if (flow === null || flow === undefined || flow.step !== "target") {
    return [];
  }
  const color =
    flow.option.target.startsWith("ally") || flow.option.target === "self_or_ally_touch"
      ? "green"
      : "red";
  return flow.option.targets
    .filter((entry) => entry.enabled === true)
    .map((entry) => ({ id: entry.id, color }));
}

export function castIntent(flow) {
  if (flow === null || flow === undefined) {
    return null;
  }
  const intent = { kind: "cast", power: flow.option.power };
  if (Number.isInteger(flow.intensity)) {
    intent.intensity = flow.intensity;
  }
  if (typeof flow.attribute === "string" && flow.attribute !== "") {
    intent.attribute = flow.attribute;
  }
  if (typeof flow.target === "string" && flow.target !== "") {
    intent.target = flow.target;
  }
  if (validCell(flow.cell)) {
    intent.cell = [flow.cell[0], flow.cell[1]];
  }
  return intent;
}

export function exploreCastIntent(actor, flow) {
  if (flow === null || flow === undefined) {
    return null;
  }
  const intent = { type: "cast", actor, power: flow.option.power };
  if (Number.isInteger(flow.intensity)) {
    intent.intensity = flow.intensity;
  }
  if (typeof flow.attribute === "string" && flow.attribute !== "") {
    intent.attribute = flow.attribute;
  }
  if (typeof flow.target === "string" && flow.target !== "") {
    intent.target = flow.target;
  }
  return intent;
}
