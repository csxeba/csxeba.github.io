import { roundActionsLabel } from "./decision-model.js";
import { initiativeEntries as modelInitiativeEntries } from "./initiative-model.js";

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
    entries.push({ id: entry.id, delayed: entry.delayed === true, status });
  }
  return entries;
}

function delayBadge() {
  const badge = element("span", "initiative-delay-badge", "Vár");
  badge.title = "Feladta a kezdeményezést – a kör végén következik";
  return badge;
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

  function renderInitiative(state, request, hidden) {
    if (initiative === null) {
      return;
    }
    const entries = initiativeEntries(state, request, hidden);
    const cards = entries.map((entry) => {
      const fighter = fightersById.get(entry.id);
      const name = typeof fighter?.name === "string" ? fighter.name : entry.id;
      const iconUrl = portraitIcon !== null && fighter !== undefined ? portraitIcon(fighter) : null;
      return {
        entry,
        name,
        friend: fighter?.side === playerSide,
        iconUrl: typeof iconUrl === "string" && iconUrl !== "" ? iconUrl : null,
      };
    });
    const signature = JSON.stringify(
      cards.map((card) => [
        card.entry.id,
        card.entry.status,
        card.entry.delayed,
        card.name,
        card.friend,
        card.iconUrl,
      ]),
    );
    if (signature === lastInitiativeSignature) {
      return;
    }
    lastInitiativeSignature = signature;
    initiative.replaceChildren();
    for (const card of cards) {
      const item = element("li", "initiative-card");
      item.classList.add(card.friend ? "is-friend" : "is-foe");
      if (card.entry.status === "current") {
        item.classList.add("is-current");
      } else if (card.entry.status === "done") {
        item.classList.add("is-done");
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
      item.append(element("span", "initiative-name", card.name));
      if (card.entry.delayed) {
        item.append(delayBadge());
      }
      initiative.append(item);
    }
    initiative.hidden = cards.length === 0;
  }

  function update(state, request = null, log = state?.log, extras = {}) {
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
    renderInitiative(state, request, extras?.hidden);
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
