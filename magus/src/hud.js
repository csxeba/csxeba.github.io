import { CHARGE_PENDING_BADGE } from "./charge-model.js";
import { createCombatLogView } from "./combat-log-view.js";
import { playedBanner } from "./decision-model.js";
import {
  initiativeDisplayNames,
  initiativeEntries as modelInitiativeEntries,
} from "./initiative-model.js";
import { POTION_TIER_NAMES } from "./potion-model.js";
import { sideKind } from "./side-colors.js";

const STATUS_BADGE_NAMES = {
  kabult: "Kábult",
  gyomorrontas: "Gyomorrontás",
  spicces: "Spicces",
  enyhe_mereg: "Mérgezett",
};

export function statusBadges(fighter) {
  const effects = Array.isArray(fighter?.status_effects) ? fighter.status_effects : [];
  return effects
    .filter((effect) => Object.hasOwn(STATUS_BADGE_NAMES, effect))
    .map((effect) => STATUS_BADGE_NAMES[effect]);
}

function disabledState(fighter) {
  const state = {};
  if (Array.isArray(fighter?.disabled)) {
    for (const entry of fighter.disabled) {
      if (
        entry !== null &&
        typeof entry === "object" &&
        typeof entry.part === "string" &&
        typeof entry.kind === "string"
      ) {
        state[entry.part] = entry.kind;
      }
    }
  }
  return state;
}

export function conditionBadge(fighter) {
  if (fighter?.alive === false) {
    return "Halott";
  }
  const parts = disabledState(fighter);
  if (parts.weapon_arm === "severed") {
    return "Súlyosan lesérült kar";
  }
  if (parts.head === "paralysed" || parts.weapon_arm === "paralysed") {
    return "Lesérült";
  }
  if (fighter?.conscious === false) {
    return "Eszméletlen";
  }
  return null;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function createBar(label, kind, value, max) {
  const row = element("div", `portrait-bar portrait-bar-${kind}`);
  row.append(element("span", "portrait-bar-label", label));
  const track = element("div", "portrait-bar-track");
  track.setAttribute("role", "progressbar");
  track.setAttribute("aria-label", label);
  track.setAttribute("aria-valuemin", "0");
  track.setAttribute("aria-valuemax", String(max));
  track.setAttribute("aria-valuenow", String(value));
  const fill = element("div", "portrait-bar-fill");
  track.append(fill);
  const amount = element("span", "portrait-bar-value", `${value} / ${max}`);
  row.append(track, amount);
  return { row, track, fill, amount };
}

function poolDefinitions(fighter) {
  const pools = Array.isArray(fighter?.character_sheet?.powers?.pools)
    ? fighter.character_sheet.powers.pools
    : [];
  const result = [];
  for (const pool of pools) {
    if (pool === null || typeof pool !== "object" || typeof pool.id !== "string") {
      continue;
    }
    const label =
      typeof pool.label === "string" && pool.label !== "" ? pool.label : pool.id;
    result.push({
      id: pool.id,
      label,
      current: Number.isFinite(pool.current) ? pool.current : 0,
      max: Number.isFinite(pool.max) ? pool.max : 0,
    });
  }
  return result;
}

function updateBar(refs, value, max) {
  const ratio = max === 0 ? 0 : Math.max(0, Math.min(1, value / max));
  refs.fill.style.width = `${ratio * 100}%`;
  refs.track.setAttribute("aria-valuemax", String(max));
  refs.track.setAttribute("aria-valuenow", String(Math.max(0, value)));
  refs.amount.textContent = `${value} / ${max}`;
}

function potionTotal(potions) {
  if (potions === null || typeof potions !== "object") {
    return 0;
  }
  let total = 0;
  for (const [tier, count] of Object.entries(potions)) {
    if (!Object.hasOwn(POTION_TIER_NAMES, tier) || !Number.isInteger(count)) {
      continue;
    }
    total += Math.max(0, count);
  }
  return total;
}

function potionText(total) {
  return `Gyógyital: ${total}`;
}

function badgeRowOf(card) {
  return Array.from(card.children).find((child) => child.className === "portrait-badges") ?? null;
}

function syncBadges(card, fighter) {
  const condition = conditionBadge(fighter);
  const badges = [
    ...statusBadges(fighter),
    ...(fighter.pendingCharge === true ? [CHARGE_PENDING_BADGE] : []),
    ...(condition === null ? [] : [condition]),
  ];
  const existing = badgeRowOf(card);
  if (badges.length === 0) {
    if (existing !== null) {
      card.removeChild(existing);
    }
    return;
  }
  const badgeRow = existing ?? element("div", "portrait-badges");
  badgeRow.replaceChildren();
  for (const badge of badges) {
    badgeRow.append(element("span", "portrait-badge", badge));
  }
  if (existing === null) {
    card.append(badgeRow);
  }
}

export function createPortrait(fighter, extraBars = [], onOpenSheet = null) {
  const card = element("article", "portrait");
  card.append(element("h3", "portrait-name", fighter.name));
  const characterSheet = fighter.character_sheet;
  const level = characterSheet?.experience?.level ?? characterSheet?.level ?? null;
  if (level !== null && level !== undefined && level !== "") {
    card.append(element("span", "portrait-level-badge", `${level}. sz.`));
  }
  if (characterSheet?.level_up?.available === true) {
    const marker = element("span", "portrait-levelup-marker", "+");
    marker.title = "Szintlépés elérhető";
    card.append(marker);
  }
  if (typeof onOpenSheet === "function") {
    const sheetButton = element("button", "portrait-sheet-button", "C");
    sheetButton.setAttribute("type", "button");
    sheetButton.title = "Karakterlap (C)";
    sheetButton.setAttribute("aria-label", "Karakterlap");
    sheetButton.addEventListener("click", (event) => {
      event?.stopPropagation?.();
      onOpenSheet(fighter.id);
    });
    card.append(sheetButton);
  }
  const bars = new Map();
  const definitions = [
    { label: "Ép", kind: "ep", value: fighter.max_ep, max: fighter.max_ep },
    ...(fighter.max_fp > 0
      ? [{ label: "Fp", kind: "fp", value: fighter.max_fp, max: fighter.max_fp }]
      : []),
    ...extraBars,
  ];
  for (const definition of definitions) {
    const refs = createBar(definition.label, definition.kind, definition.value, definition.max);
    card.append(refs.row);
    bars.set(definition.kind, refs);
  }
  const poolBars = [];
  for (const pool of poolDefinitions(fighter)) {
    const kind = `pool-${pool.id}`;
    const refs = createBar(pool.label, kind, pool.current, pool.max);
    card.append(refs.row);
    bars.set(kind, refs);
    poolBars.push({ id: pool.id, refs, max: pool.max });
  }
  let potions = null;
  if (fighter.potions !== undefined) {
    potions = element("div", "portrait-potions", potionText(potionTotal(fighter.potions)));
    card.append(potions);
  }
  card.classList.toggle("is-down", conditionBadge(fighter) !== null);
  card.classList.toggle("is-dead", fighter.alive === false);
  syncBadges(card, fighter);
  return { card, bars, poolBars, potions, fighter, eligibleBadge: null, keBadge: null };
}

function actionsLeftOf(state, context) {
  const candidates = [
    context?.actions_left,
    context?.options?.actions_left,
    context?.actionsLeft,
    state?.actions_left,
    state?.actionsLeft,
    state?.request?.actions_left,
    state?.request?.options?.actions_left,
  ];
  for (const value of candidates) {
    if (Number.isInteger(value)) {
      return value;
    }
  }
  return null;
}

function roundOf(state, context) {
  if (Number.isInteger(context?.round)) {
    return context.round;
  }
  if (Number.isInteger(state?.round)) {
    return state.round;
  }
  if (Number.isInteger(state?.request?.round)) {
    return state.request.round;
  }
  return 1;
}

function initiativeEntries(state, request, hidden) {
  const override =
    request !== null &&
    typeof request === "object" &&
    Number.isInteger(request.pass) &&
    typeof request.actor === "string"
      ? { pass: request.pass, actor: request.actor }
      : null;
  const useOverride =
    override !== null && Array.isArray(state?.initiative?.order);
  let source = Array.isArray(state?.initiative?.entries) ? state.initiative.entries : [];
  if (useOverride) {
    source = modelInitiativeEntries(state.initiative, override);
  }
  const totals = state?.initiative?.totals ?? {};
  const hiddenSet = hidden instanceof Set ? hidden : null;
  const requestActor =
    !useOverride &&
    request !== null &&
    typeof request === "object" &&
    typeof request.actor === "string"
      ? request.actor
      : null;
  const entries = [];
  for (const entry of source) {
    if (hiddenSet !== null && hiddenSet.has(entry.id)) {
      continue;
    }
    let status = entry.status;
    if (requestActor !== null) {
      if (entry.id === requestActor) {
        status = "current";
      } else if (status === "current") {
        status = "done";
      }
    }
    const total = Number.isFinite(totals[entry.id])
      ? totals[entry.id]
      : Number.isFinite(entry.total)
        ? entry.total
        : null;
    entries.push({ id: entry.id, delayed: entry.delayed === true, status, total });
  }
  return entries;
}

function delayBadge() {
  const badge = element("span", "initiative-delay-badge", "Vár");
  badge.title = "Feladta a kezdeményezést – a sor végén következik";
  return badge;
}

function syncKeBadge(portrait, total) {
  if (!Number.isFinite(total)) {
    if (portrait.keBadge !== null) {
      portrait.card.removeChild(portrait.keBadge);
      portrait.keBadge = null;
    }
    return;
  }
  const text = `KÉ: ${total}`;
  if (portrait.keBadge === null) {
    portrait.keBadge = element("span", "portrait-ke-badge", text);
    portrait.card.append(portrait.keBadge);
  } else {
    portrait.keBadge.textContent = text;
  }
}

export function createHud(elements, response, playerSide, onSelect = null, options = {}) {
  const portraits = new Map();
  const initiative = elements.initiative ?? null;
  const portraitIcon = typeof options?.portraitIcon === "function" ? options.portraitIcon : null;
  const fightersById = new Map(
    (Array.isArray(response?.fighters) ? response.fighters : []).map((fighter) => [
      fighter.id,
      fighter,
    ]),
  );
  let lastInitiativeSignature = null;
  elements.portraits.replaceChildren();
  for (const fighter of response.fighters) {
    if (fighter.side !== playerSide || fighter.ally === true) {
      continue;
    }
    const portrait = createPortrait(fighter, [], options?.onOpenSheet ?? null);
    if (onSelect !== null && typeof portrait.card.addEventListener === "function") {
      portrait.card.addEventListener("click", () => onSelect(fighter.id));
    }
    elements.portraits.append(portrait.card);
    portraits.set(fighter.id, portrait);
  }
  let lastIndex = -2;
  let lastLogLength = -1;
  let lastLogGeneration = null;
  let lastLogModel = null;
  const logView = createCombatLogView(elements.log ?? null);

  function renderLog(logModel) {
    if (logModel === null || logModel === undefined) {
      return;
    }
    logView.render(logModel);
  }

  function renderInitiative(state, request, hidden) {
    if (initiative === null) {
      return;
    }
    const entries = initiativeEntries(state, request, hidden);
    const names = entries.map((entry) => {
      const fighter = fightersById.get(entry.id);
      return typeof fighter?.name === "string" ? fighter.name : entry.id;
    });
    const displayNames = initiativeDisplayNames(names);
    const cards = entries.map((entry, index) => {
      const fighter = fightersById.get(entry.id);
      const iconUrl = portraitIcon !== null && fighter !== undefined ? portraitIcon(fighter) : null;
      return {
        entry,
        name: names[index],
        displayName: displayNames[index],
        sideKind: sideKind(playerSide, fighter?.side ?? null),
        ally: fighter?.ally === true,
        iconUrl: typeof iconUrl === "string" && iconUrl !== "" ? iconUrl : null,
        total: Number.isFinite(entry.total) ? entry.total : null,
      };
    });
    const signature = JSON.stringify(
      cards.map((card) => [
        card.entry.id,
        card.entry.status,
        card.entry.delayed,
        card.name,
        card.displayName,
        card.sideKind,
        card.ally,
        card.iconUrl,
        card.total,
      ]),
    );
    if (signature === lastInitiativeSignature) {
      return;
    }
    lastInitiativeSignature = signature;
    initiative.replaceChildren();
    for (const card of cards) {
      const item = element("li", "initiative-card");
      item.classList.add(`is-${card.sideKind}`);
      if (card.entry.status === "current") {
        item.classList.add("is-current");
      } else if (card.entry.status === "done") {
        item.classList.add("is-done");
      }
      if (card.ally) {
        item.classList.add("is-ally");
      }
      if (card.iconUrl !== null) {
        const portrait = element("img", "initiative-portrait");
        portrait.src = card.iconUrl;
        portrait.alt = card.name;
        portrait.width = 44;
        portrait.height = 44;
        item.append(portrait);
      } else {
        item.append(
          element(
            "span",
            "initiative-fallback",
            String(card.name).slice(0, 1).toUpperCase(),
          ),
        );
      }
      if (card.total !== null) {
        item.append(element("span", "initiative-ke-badge", `KÉ: ${card.total}`));
      }
      const nameNode = element("span", "initiative-name", card.displayName);
      nameNode.title = card.name;
      nameNode.setAttribute("title", card.name);
      item.title = card.name;
      item.append(nameNode);
      if (card.ally) {
        const allyBadge = element("span", "initiative-ally-badge", "Szöv.");
        allyBadge.title = "Szövetséges";
        item.append(allyBadge);
      }
      if (card.entry.delayed) {
        item.append(delayBadge());
      }
      initiative.append(item);
    }
    initiative.hidden = cards.length === 0;
  }

  function update(state, request = null, log = null, extras = {}) {
    const initiativeTotals = state?.initiative?.totals ?? {};
    const initiativeSource = Array.isArray(state?.initiative?.entries)
      ? state.initiative.entries
      : [];
    const totalFor = (id) => {
      if (Number.isFinite(initiativeTotals[id])) {
        return initiativeTotals[id];
      }
      const entry = initiativeSource.find((item) => item !== null && item.id === id);
      return entry !== undefined && Number.isFinite(entry.total) ? entry.total : null;
    };
    for (const [id, portrait] of portraits) {
      const fighter = state.fighters[id];
      if (fighter === undefined) {
        continue;
      }
      updateBar(portrait.bars.get("ep"), fighter.ep, fighter.maxEp);
      const fpBar = portrait.bars.get("fp");
      if (fpBar !== undefined) {
        updateBar(fpBar, fighter.fp, fighter.maxFp);
      }
      for (const poolBar of portrait.poolBars) {
        const value = fighter.powerPools?.[poolBar.id];
        if (Number.isFinite(value)) {
          updateBar(poolBar.refs, Math.max(0, value), poolBar.max);
        }
      }
      const badgeFighter = {
        alive: fighter.alive,
        conscious: fighter.conscious,
        disabled: fighter.disabled,
        pendingCharge: fighter.pendingCharge,
        status_effects: Array.isArray(fighter.status_effects)
          ? fighter.status_effects
          : portrait.fighter.status_effects,
      };
      syncBadges(portrait.card, badgeFighter);
      if (portrait.potions !== null) {
        portrait.potions.textContent = potionText(potionTotal(fighter.potions));
      }
      syncKeBadge(portrait, totalFor(id));
      portrait.card.classList.toggle("is-down", conditionBadge(badgeFighter) !== null);
      portrait.card.classList.toggle("is-dead", fighter.alive === false);
    }

    const context =
      request !== null && typeof request === "object" && !Array.isArray(request) ? request : null;
    const actionsLeft = Number.isInteger(request) ? request : actionsLeftOf(state, context);
    const round = roundOf(state, context);
    if (elements.round !== null && elements.round !== undefined) {
      elements.round.textContent = playedBanner(
        extras?.playedRound ?? null,
        { round, actions_left: actionsLeft },
      );
    }
    renderInitiative(state, request, extras?.hidden);
    const key = state.index;
    const logModel = log !== null && typeof log === "object" ? log : null;
    const logLength = typeof logModel?.length === "number" ? logModel.length : -1;
    const logGeneration = logModel?.generation ?? null;
    if (
      key !== lastIndex ||
      logModel !== lastLogModel ||
      logLength !== lastLogLength ||
      logGeneration !== lastLogGeneration
    ) {
      renderLog(logModel);
      lastIndex = key;
      lastLogModel = logModel;
      lastLogLength = logLength;
      lastLogGeneration = logGeneration;
    }
  }

  function setSelected(id) {
    for (const [fighterId, portrait] of portraits) {
      portrait.card.classList.toggle("is-active", fighterId === id);
    }
  }

  function setEligible(ids) {
    const eligible = new Set(Array.isArray(ids) ? ids : []);
    for (const [fighterId, portrait] of portraits) {
      const active = eligible.has(fighterId);
      portrait.card.classList.toggle("is-eligible", active);
      if (active && portrait.eligibleBadge === null) {
        const badge = element("span", "portrait-eligible-badge", "Sor");
        badge.title = "Cselekvésre kész";
        portrait.card.append(badge);
        portrait.eligibleBadge = badge;
      } else if (!active && portrait.eligibleBadge !== null) {
        portrait.card.removeChild(portrait.eligibleBadge);
        portrait.eligibleBadge = null;
      }
    }
  }

  function addFighters(list) {
    if (!Array.isArray(list)) {
      return;
    }
    let changed = false;
    for (const fighter of list) {
      if (fighter === null || typeof fighter !== "object" || typeof fighter.id !== "string") {
        continue;
      }
      if (!fightersById.has(fighter.id)) {
        fightersById.set(fighter.id, fighter);
        changed = true;
      }
    }
    if (changed) {
      lastInitiativeSignature = null;
    }
  }

  return { update, setSelected, setEligible, addFighters };
}
