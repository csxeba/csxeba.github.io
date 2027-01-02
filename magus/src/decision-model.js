import {
  CHARGE_DAMAGE_MULTIPLIER,
  CHARGE_TE_BONUS,
  OPEN_DEFENSE_BONUS,
  PINNED_DEFENSE_BONUS,
} from "./rule-constants.js";
function multiplierName(value) {
  if (value === 2) {
    return "kétszeres";
  }
  if (value === 3) {
    return "háromszoros";
  }
  return `${value}×`;
}

export const MODE_NAMES = {
  walk: "Séta",
  sprint: "Rohanás",
};

export const MOVE_MODES = new Set(["walk", "sprint"]);
const DEFAULT_MODE = "walk";
const STEP_RADIUS_MARGIN = 0.75;
const ACTIONS_PER_ROUND = 2;
const AIM_NO_WEAPON_REASON = "A távolsági fegyver nincs kézben.";
const TURN_DIRECTIONS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];
const STEP_ATTACK_TEXT = "Odalép és támad";
const CHARGE_PREVIEW_TEXT = "Roham az 1. menet végén";
const CHARGE_TOOLTIP =
  "Roham: 2 cselekedet. Az 1. menet végén, a nem rohamozók után rohansz; megszakad, ha megsebesülsz, vagy a célpont közel lép, illetve elérhetetlen.";

export function directionBetween(from, to) {
  if (
    !Array.isArray(from) ||
    !Array.isArray(to) ||
    from.length !== 2 ||
    to.length !== 2 ||
    !from.every(Number.isFinite) ||
    !to.every(Number.isFinite)
  ) {
    return null;
  }
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  if (dx === 0 && dy === 0) {
    return null;
  }
  const angle = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
  return TURN_DIRECTIONS[Math.floor((angle + 22.5) / 45) % TURN_DIRECTIONS.length];
}

export function roundActionsLabel(round, actionsLeft) {
  const value = Number.isInteger(round) ? round : 1;
  if (!Number.isInteger(actionsLeft)) {
    return `${value}. kör`;
  }
  return `${value}. kör · ${actionsLeft}/${ACTIONS_PER_ROUND} cselekedet`;
}

export function requestBanner(request) {
  if (request === null || request === undefined) {
    return null;
  }
  const actionsLeft = Number.isInteger(request.actions_left)
    ? request.actions_left
    : request.options?.actions_left;
  return roundActionsLabel(request.round, actionsLeft);
}

export function playedBanner(playedRound, request) {
  return Number.isInteger(playedRound) && playedRound !== request?.round
    ? roundActionsLabel(playedRound)
    : requestBanner(request);
}

function sameCell(left, right) {
  return left[0] === right[0] && left[1] === right[1];
}

function findEntry(reach, mode, cell) {
  if (!MOVE_MODES.has(mode)) {
    return null;
  }
  const entries = reach?.moves?.[mode];
  if (!Array.isArray(entries) || !Array.isArray(cell) || cell.length !== 2) {
    return null;
  }
  return entries.find((entry) => Array.isArray(entry?.to) && sameCell(entry.to, cell)) ?? null;
}

function findOption(list, targetId, slot) {
  return (
    (list ?? []).find(
      (option) => option.target === targetId && (slot === undefined || option.slot === slot),
    ) ?? null
  );
}

function anyLegal(list) {
  return list.some((option) => option.legal === true);
}

function firstReason(list) {
  return list.find((option) => !option.legal && option.reason !== null)?.reason ?? null;
}

function slotKind(weapons, activeSlot) {
  return (weapons ?? []).find((weapon) => weapon.slot === activeSlot)?.kind ?? "melee";
}

function attackOptions(options, activeSlot, weapons) {
  const active = (weapons ?? []).find((weapon) => weapon.slot === activeSlot);
  if (active === undefined) {
    return [...(options.melee ?? []), ...(options.ranged ?? [])];
  }
  if (active.kind === "melee") {
    return options.melee ?? [];
  }
  return (options.ranged ?? []).filter((option) => option.slot === activeSlot);
}

export function previewForecast(reach, mode, cell) {
  return findEntry(reach, mode, cell)?.forecast ?? null;
}

export function previewHazardCells(reach, mode, cell) {
  const cells = previewForecast(reach, mode, cell)?.cells;
  return Array.isArray(cells) ? cells : [];
}

export function previewText(reach, mode, cell) {
  const entry = findEntry(reach, mode, cell);
  const name = MODE_NAMES[mode];
  if (entry === null || name === undefined) {
    return null;
  }
  const steps = Array.isArray(entry.path) ? entry.path.length : 0;
  const base = `${name}: ${steps} mező`;
  const warning = typeof entry.forecast?.warning === "string" ? entry.forecast.warning : "";
  return warning === "" ? base : `${base} · ${warning}`;
}

export function previewPath(reach, mode, cell) {
  return findEntry(reach, mode, cell)?.path ?? null;
}

export function reachableCells(reach, mode) {
  if (!MOVE_MODES.has(mode)) {
    return [];
  }
  const entries = reach?.moves?.[mode];
  if (!Array.isArray(entries)) {
    return [];
  }
  const cells = [];
  for (const entry of entries) {
    const to = entry?.to;
    if (
      !Array.isArray(to) ||
      to.length !== 2 ||
      !Number.isInteger(to[0]) ||
      !Number.isInteger(to[1])
    ) {
      continue;
    }
    cells.push([to[0], to[1]]);
  }
  return cells;
}

export function intentForGround(reach, mode, cell) {
  const entry = findEntry(reach, mode, cell);
  if (entry === null || !MOVE_MODES.has(mode)) {
    return null;
  }
  return { kind: "move", dest: [cell[0], cell[1]], mode };
}

export function defaultActiveSlot(request) {
  const value = request?.in_hand;
  return Number.isInteger(value) ? value : null;
}

function potionEntry(options, hasPotions) {
  if (!hasPotions) {
    return null;
  }
  const tiers = (options.drink ?? []).map((option) => {
    const entry = {
      tier: option.tier,
      count: option.count,
      legal: option.legal,
      reason: option.reason,
    };
    if (typeof option.name === "string") {
      entry.name = option.name;
    }
    if (typeof option.description === "string") {
      entry.description = option.description;
    }
    if (Object.hasOwn(option, "warning")) {
      entry.warning = option.warning ?? null;
    }
    if (Array.isArray(option.cure_statuses)) {
      entry.cure_statuses = option.cure_statuses.filter((item) => typeof item === "string");
    }
    if (option.lethal === true) {
      entry.lethal = true;
    }
    return entry;
  });
  const enabled = tiers.some((option) => option.legal === true);
  return { id: "potion", enabled, reason: enabled ? null : firstReason(tiers), tiers };
}

export function abilityBar(
  options,
  activeSlot,
  moveMode,
  weapons,
  hasPotions = false,
  canExitCombat = false,
) {
  const source = options ?? {};
  const move = source.move ?? { legal: false, reason: null };
  const charge = source.charge ?? [];
  const defend = source.defend ?? { legal: false, reason: null, retreats: [] };
  const defendRetreats = Array.isArray(defend.retreats)
    ? defend.retreats
        .filter(
          (cell) =>
            Array.isArray(cell) &&
            cell.length === 2 &&
            Number.isInteger(cell[0]) &&
            Number.isInteger(cell[1]),
        )
        .map((cell) => [cell[0], cell[1]])
    : [];
  const attacks = attackOptions(source, activeSlot, weapons);
  const aim = Array.isArray(source.aim) ? source.aim : [];
  const aimOptions = aim.filter((option) => option.slot === activeSlot);
  const mode = MOVE_MODES.has(moveMode) ? moveMode : DEFAULT_MODE;
  const attackEnabled = anyLegal(attacks);
  const chargeEnabled = anyLegal(charge);
  const activeCost = (weapons ?? []).find((weapon) => weapon.slot === activeSlot)?.action_cost;
  const bar = [
    {
      id: "move",
      enabled: move.legal === true,
      reason: move.legal === true ? null : (move.reason ?? null),
      mode,
    },
    {
      id: "attack",
      enabled: attackEnabled,
      reason: attackEnabled ? null : firstReason(attacks),
      action_cost: Number.isInteger(activeCost) ? activeCost : 1,
    },
    {
      id: "charge",
      enabled: chargeEnabled,
      reason: chargeEnabled ? null : firstReason(charge),
      bonus: `TÉ +${CHARGE_TE_BONUS} · ${multiplierName(CHARGE_DAMAGE_MULTIPLIER)} sebzés`,
      tooltip: CHARGE_TOOLTIP,
    },
  ];
  if (aim.length > 0) {
    const aimEnabled = anyLegal(aimOptions);
    bar.push({
      id: "aim",
      enabled: aimEnabled,
      reason: aimEnabled
        ? null
        : aimOptions.length === 0
          ? AIM_NO_WEAPON_REASON
          : firstReason(aimOptions),
      action_cost: 2,
      bonus: "CÉ +10 a következő lövésre",
    });
  }
  const shieldBash = Array.isArray(source.shield_bash) ? source.shield_bash : [];
  if (shieldBash.length > 0) {
    const enabled = anyLegal(shieldBash);
    bar.push({
      id: "shield_bash",
      enabled,
      reason: enabled ? null : firstReason(shieldBash),
      action_cost: 1,
    });
  }
  const disarm = Array.isArray(source.disarm) ? source.disarm : [];
  if (disarm.length > 0) {
    const enabled = anyLegal(disarm);
    bar.push({
      id: "disarm",
      enabled,
      reason: enabled ? null : firstReason(disarm),
      action_cost: Number.isInteger(activeCost) ? activeCost : 1,
    });
  }
  bar.push(
    {
      id: "defend",
      enabled: defend.legal === true,
      reason: defend.legal === true ? null : (defend.reason ?? null),
      retreats: defendRetreats,
      bonus: `VÉ +${OPEN_DEFENSE_BONUS} · helyhez kötve +${PINNED_DEFENSE_BONUS}`,
    },
  );
  const potion = potionEntry(source, hasPotions);
  if (potion !== null) {
    bar.push(potion);
  }
  const shield = source.shield ?? null;
  if (shield !== null && typeof shield === "object" && Number.isInteger(shield.degree) && shield.degree >= 3) {
    const raiseLegal = shield.raise_legal === true;
    const lowerLegal = shield.lower_legal === true;
    const enabled = shield.legal === true || raiseLegal || lowerLegal;
    bar.push({
      id: "shield",
      enabled,
      reason: enabled ? null : (shield.reason ?? null),
      raise_legal: raiseLegal,
      raise_reason: shield.raise_reason ?? null,
      lower_legal: lowerLegal,
      lower_reason: shield.lower_reason ?? null,
      static: Number.isInteger(shield.static) ? shield.static : 0,
      dynamic: Number.isInteger(shield.dynamic) ? shield.dynamic : 0,
      aura: Number.isInteger(shield.aura) ? shield.aura : 0,
      total: Number.isInteger(shield.total) ? shield.total : 0,
      psi: Number.isInteger(shield.psi) ? shield.psi : 0,
      max_raise: Number.isInteger(shield.max_raise) ? shield.max_raise : 0,
      max_lower: Number.isInteger(shield.max_lower) ? shield.max_lower : 0,
    });
  }
  if (Array.isArray(source.powers) && source.powers.length > 0) {
    bar.push({ id: "power", enabled: true, options: source.powers });
  }
  if (source.delay !== undefined && source.delay !== null) {
    const delayEnabled = source.delay.legal === true;
    bar.push({
      id: "delay",
      enabled: delayEnabled,
      reason: delayEnabled ? null : (source.delay.reason ?? null),
    });
  }
  bar.push({ id: "pass", enabled: true, reason: null });
  if (canExitCombat) {
    bar.push({ id: "exit_combat", enabled: true, reason: null });
  }
  return bar;
}

export function drinkIntent(tier) {
  return { kind: "drink", tier };
}

export function defendIntent(retreat = null) {
  return { kind: "defend", retreat };
}

export function passIntent() {
  return { kind: "pass" };
}

export function delayIntent() {
  return { kind: "delay" };
}

export function drawIntent(slot, offSlot = null) {
  if (offSlot === null) {
    return { kind: "draw", slot };
  }
  return { kind: "draw", slot, off_slot: offSlot };
}

export function stanceIntent(stance, defenceSlot) {
  return { kind: "stance", stance, defence_slot: defenceSlot };
}

export function rageIntent() {
  return { kind: "rage" };
}

export function endRageIntent() {
  return { kind: "end_rage" };
}

export function shieldIntent(action, protection) {
  if (action !== "raise" && action !== "lower") {
    return null;
  }
  if (!Number.isInteger(protection) || protection < 1) {
    return null;
  }
  return { kind: action === "raise" ? "raise_shield" : "lower_shield", protection };
}

export function drawChoice(options, slot, offSlot = null) {
  const draws = Array.isArray(options?.draws) ? options.draws : [];
  const option =
    draws.find(
      (entry) => entry.slot === slot && (entry.off_slot ?? null) === (offSlot ?? null),
    ) ?? null;
  if (option === null || option.legal !== true) {
    return { intent: null, reason: option?.reason ?? "Erre most nem válthat." };
  }
  return { intent: drawIntent(slot, offSlot), reason: null };
}

export function stanceChoice(options, stance, defenceSlot) {
  const stances = Array.isArray(options?.stances) ? options.stances : [];
  const option =
    stances.find(
      (entry) => entry.stance === stance && entry.defence_slot === defenceSlot,
    ) ?? null;
  if (option === null || option.legal !== true) {
    return { intent: null, reason: option?.reason ?? "Most nem válthat állást." };
  }
  return { intent: stanceIntent(stance, defenceSlot), reason: null };
}

export function rageChoice(options) {
  const rage = options?.rage ?? null;
  if (rage?.legal !== true) {
    return { intent: null, reason: rage?.reason ?? "A Harci láz most nem használható." };
  }
  return { intent: rageIntent(), reason: null };
}

export function endRageChoice(options) {
  const rage = options?.rage ?? null;
  if (rage?.end_legal !== true) {
    return {
      intent: null,
      reason: rage?.end_reason ?? "A Harci láz most nem szakítható meg.",
    };
  }
  return { intent: endRageIntent(), reason: null };
}

export function shieldChoice(option, action, protection) {
  const shield = option?.shield ?? null;
  if (shield === null || typeof shield !== "object") {
    return { intent: null, reason: "Nincs pszi-pajzs." };
  }
  if (action === "raise") {
    if (shield.raise_legal !== true) {
      return {
        intent: null,
        reason: shield.raise_reason ?? "A pszi-pajzs most nem erősíthető.",
      };
    }
    if (!Number.isInteger(protection) || protection < 1 || protection > shield.max_raise) {
      return { intent: null, reason: "Ekkora védelmet nem tudsz a pajzsba tenni." };
    }
  } else if (action === "lower") {
    if (shield.lower_legal !== true) {
      return {
        intent: null,
        reason: shield.lower_reason ?? "A pszi-pajzs most nem gyengíthető.",
      };
    }
    if (!Number.isInteger(protection) || protection < 1 || protection > shield.max_lower) {
      return { intent: null, reason: "Ennyi védelmet nem tudsz visszavenni." };
    }
  } else {
    return { intent: null, reason: "Ismeretlen pszi-pajzs művelet." };
  }
  return { intent: shieldIntent(action, protection), reason: null };
}

export function searchIntent(actor) {
  return { type: "search", actor };
}

export function lockpickIntent(actor, target) {
  return { type: "lockpick", actor, target };
}

export function forceOpenIntent(actor, target) {
  return { type: "force_open", actor, target };
}

export function pickpocketIntent(actor, target) {
  return { type: "pickpocket", actor, target };
}

export function turnIntent(direction) {
  return { kind: "turn", direction };
}

export function intentForDoor(options, cell) {
  const option = (options?.doors ?? []).find((candidate) =>
    (candidate.cells ?? []).some((entry) => entry[0] === cell[0] && entry[1] === cell[1]),
  );
  if (option === undefined) {
    return null;
  }
  if (option.legal === true) {
    return { intent: { kind: "open_door", door: option.door } };
  }
  return { reason: option.reason ?? null };
}

function withPreview(intent, option) {
  return option.preview === undefined ? { intent } : { intent, preview: option.preview };
}

export function intentForLever(options, cell) {
  const option = (options?.levers ?? []).find(
    (candidate) => candidate.pos[0] === cell[0] && candidate.pos[1] === cell[1],
  );
  if (option === undefined) {
    return null;
  }
  if (option.legal === true) {
    return { intent: { kind: "interact", target: option.lever } };
  }
  return option.in_reach === true ? { reason: option.reason ?? null } : null;
}

export function intentForEnemy(options, reach, ability, activeSlot, weapons, targetId) {
  if (ability === "attack") {
    if (slotKind(weapons, activeSlot) === "melee") {
      const option = findOption(options?.melee, targetId);
      if (option !== null && option.legal === true) {
        return withPreview({ kind: "melee", target: targetId }, option);
      }
      return { reason: option?.reason ?? null };
    }
    const option = findOption(options?.ranged, targetId, activeSlot);
    if (option !== null && option.legal === true) {
      return withPreview({ kind: "ranged", target: targetId, slot: activeSlot }, option);
    }
    return { reason: option?.reason ?? null };
  }
  if (ability === "aim") {
    const option = findOption(options?.aim, targetId, activeSlot);
    if (option !== null && option.legal === true) {
      return { intent: { kind: "aim", target: targetId, slot: activeSlot } };
    }
    return { reason: option?.reason ?? null };
  }
  if (ability === "shield_bash") {
    const option = findOption(options?.shield_bash, targetId);
    if (option !== null && option.legal === true) {
      return withPreview({ kind: "shield_bash", target: targetId }, option);
    }
    return { reason: option?.reason ?? null };
  }
  if (ability === "disarm") {
    const option = findOption(options?.disarm, targetId);
    if (option !== null && option.legal === true) {
      return withPreview({ kind: "disarm", target: targetId }, option);
    }
    return { reason: option?.reason ?? null };
  }
  if (ability === "charge") {
    const option = findOption(options?.charge, targetId);
    if (option !== null && option.legal === true) {
      return withPreview({ kind: "charge", target: targetId }, option);
    }
    if (option === null) {
      const entry = (reach?.charges ?? []).find((candidate) => candidate.target === targetId);
      if (entry !== undefined) {
        return { intent: { kind: "charge", target: targetId } };
      }
    }
    return { reason: option?.reason ?? null };
  }
  return { reason: null };
}

export function attackPreviewText(preview) {
  if (preview === null || typeof preview !== "object" || !Number.isInteger(preview.hit_chance)) {
    return null;
  }
  const label = preview.feint === true ? "Csel esélye" : "Találati esély";
  const parts = [`${label}: ${preview.hit_chance}%`];
  if (typeof preview.damage === "string" && preview.damage !== "") {
    const range = Number.isInteger(preview.damage_max)
      ? `${preview.damage_min}–${preview.damage_max}`
      : `${preview.damage_min}+`;
    parts.push(`Sebzés: ${preview.damage} (${range})`);
  }
  if (Number.isInteger(preview.flight_cells) && preview.flight_cells > 0) {
    parts.push(`Hátralökés: ${preview.flight_cells} mező`);
  }
  if (preview.wall_hit === true) {
    parts.push("Falnak csapódik: +1k6 Fp");
  }
  return parts.join(" · ");
}

export function enemyPreview(result, reach, targetId, cell) {
  const kind = result?.intent?.kind;
  const odds = attackPreviewText(result?.preview);
  const withOdds = (text) => [text, odds].filter((part) => part !== null).join(" · ");
  if (kind === "melee") {
    const step = (reach?.steps ?? []).find((entry) => entry.target === targetId);
    if (step !== undefined) {
      const warning = step.forecast?.warning ?? null;
      const hazardCells = step.forecast?.cells ?? [];
      return {
        path: step.path,
        text: withOdds(warning === null ? STEP_ATTACK_TEXT : `${STEP_ATTACK_TEXT} · ${warning}`),
        cell,
        ...(hazardCells.length > 0 ? { hazardCells } : {}),
      };
    }
  }
  if (kind === "charge") {
    const route = (reach?.charges ?? []).find((entry) => entry.target === targetId);
    const warning = route?.forecast?.warning ?? null;
    const hazardCells = route?.forecast?.cells ?? [];
    return {
      path: route?.path ?? [],
      text: withOdds(
        warning === null ? CHARGE_PREVIEW_TEXT : `${CHARGE_PREVIEW_TEXT} · ${warning}`,
      ),
      cell,
      ...(hazardCells.length > 0 ? { hazardCells } : {}),
    };
  }
  if (odds !== null) {
    return { path: [], text: odds, cell };
  }
  const reason = result?.reason ?? null;
  return typeof reason === "string" ? { path: [], text: reason, cell } : null;
}

export function stepCircles(request, fighters, enemyIds) {
  const cells = request?.reach?.step_cells;
  if (!Number.isInteger(cells)) {
    return [];
  }
  const radius = cells + STEP_RADIUS_MARGIN;
  const circle = (id, own) => {
    const pos = fighters?.[id]?.pos;
    return Array.isArray(pos) ? [{ center: [pos[0] + 0.5, pos[1] + 0.5], radius, own }] : [];
  };
  const armed = (request.weapons ?? []).some(
    (weapon) => weapon.slot === request.in_hand && weapon.kind === "melee",
  );
  const own = armed && request.actions_left > 0 ? circle(request.actor, true) : [];
  return [...own, ...enemyIds.flatMap((id) => circle(id, false))];
}
