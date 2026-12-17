import { roundActionsLabel } from "./decision-model.js";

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

function updateBar(refs, value, max) {
  const ratio = max === 0 ? 0 : Math.max(0, Math.min(1, value / max));
  refs.fill.style.width = `${ratio * 100}%`;
  refs.track.setAttribute("aria-valuemax", String(max));
  refs.track.setAttribute("aria-valuenow", String(Math.max(0, value)));
  refs.amount.textContent = `${value} / ${max}`;
}

function potionTotal(potions) {
  return Object.values(potions ?? {}).reduce((sum, count) => sum + count, 0);
}

function potionText(total) {
  return `Gyógyital: ${total}`;
}

function badgeRowOf(card) {
  return Array.from(card.children).find((child) => child.className === "portrait-badges") ?? null;
}

function syncBadges(card, fighter) {
  const badges = statusBadges(fighter);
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

export function createPortrait(fighter, extraBars = []) {
  const card = element("article", "portrait");
  card.append(element("h3", "portrait-name", fighter.name));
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
  let potions = null;
  if (fighter.potions !== undefined) {
    potions = element("div", "portrait-potions", potionText(potionTotal(fighter.potions)));
    card.append(potions);
  }
  syncBadges(card, fighter);
  return { card, bars, potions, fighter, eligibleBadge: null };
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

export function createHud(elements, response, playerSide, onSelect = null) {
  const portraits = new Map();
  elements.portraits.replaceChildren();
  for (const fighter of response.fighters) {
    if (fighter.side !== playerSide) {
      continue;
    }
    const portrait = createPortrait(fighter);
    if (onSelect !== null && typeof portrait.card.addEventListener === "function") {
      portrait.card.addEventListener("click", () => onSelect(fighter.id));
    }
    elements.portraits.append(portrait.card);
    portraits.set(fighter.id, portrait);
  }
  let lastIndex = -2;
  let lastLogLength = -1;

  function renderLog(lines) {
    elements.log.replaceChildren();
    for (const line of lines) {
      elements.log.append(element("li", "log-line", line === "" ? "—" : line));
    }
    elements.log.scrollTop = elements.log.scrollHeight;
  }

  function update(state, request = null, log = state?.log) {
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
      syncBadges(portrait.card, {
        status_effects: Array.isArray(fighter.status_effects)
          ? fighter.status_effects
          : portrait.fighter.status_effects,
      });
      if (portrait.potions !== null) {
        portrait.potions.textContent = potionText(potionTotal(fighter.potions));
      }
      portrait.card.classList.toggle("is-down", !fighter.alive || !fighter.conscious);
    }

    const context =
      request !== null && typeof request === "object" && !Array.isArray(request) ? request : null;
    const actionsLeft = Number.isInteger(request) ? request : actionsLeftOf(state, context);
    const round = roundOf(state, context);
    if (elements.round !== null && elements.round !== undefined) {
      elements.round.textContent = roundActionsLabel(round, actionsLeft);
    }
    const lines = Array.isArray(log) ? log : [];
    const key = state.index;
    if (key !== lastIndex || lines.length !== lastLogLength) {
      renderLog(lines);
      lastIndex = key;
      lastLogLength = lines.length;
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

  return { update, setSelected, setEligible };
}
