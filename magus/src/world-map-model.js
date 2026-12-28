const STATUS_VALUES = new Set(["available", "locked", "done"]);
const THEMES = new Set(["forest", "city", "storm"]);

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function numberOr(value, fallback) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function pinFromLocation(location) {
  const pos = Array.isArray(location?.pos) && location.pos.length === 2
    ? [numberOr(location.pos[0], 0), numberOr(location.pos[1], 0)]
    : [0, 0];
  const status = STATUS_VALUES.has(location?.status) ? location.status : "locked";
  const reason =
    typeof location?.reason === "string" && location.reason !== "" ? location.reason : null;
  return {
    id: typeof location?.id === "string" ? location.id : "",
    name: typeof location?.name === "string" ? location.name : "",
    pos,
    status,
    reason,
    teaser: typeof location?.teaser === "string" ? location.teaser : "",
    icon: typeof location?.icon === "string" && location.icon !== "" ? location.icon : null,
    minSize: Number.isInteger(location?.min_size) ? location.min_size : null,
    maxSize: Number.isInteger(location?.max_size) ? location.max_size : null,
  };
}

export function locationPins(state) {
  const locations = Array.isArray(state?.locations) ? state.locations : [];
  return locations.filter(isObject).map(pinFromLocation);
}

export function rosterEntries(state) {
  const roster = Array.isArray(state?.roster) ? state.roster : [];
  return roster
    .filter(isObject)
    .filter((hero) => typeof hero.id === "string" && hero.id !== "")
    .map((hero) => ({
      id: hero.id,
      name: typeof hero.name === "string" && hero.name !== "" ? hero.name : hero.id,
      className:
        isObject(hero.class) && typeof hero.class.name === "string" ? hero.class.name : "",
      level: Number.isInteger(hero.level) ? hero.level : null,
      protagonist: hero.protagonist === true,
      canLevelUp: hero.can_level_up === true,
      sheet: isObject(hero.sheet) ? hero.sheet : null,
    }));
}

export function protagonistId(state) {
  return rosterEntries(state).find((hero) => hero.protagonist)?.id ?? null;
}

function statePreviousParty(state) {
  const source = Array.isArray(state?.last_party) ? state.last_party : [];
  return source.filter((id) => typeof id === "string" && id !== "");
}

export function previousPartyIds(state) {
  return statePreviousParty(state);
}

export function previousPartySelection(state, maxSize = null) {
  const roster = rosterEntries(state);
  const known = new Set(roster.map((hero) => hero.id));
  const protagonist = protagonistId(state);
  const limit =
    Number.isInteger(maxSize) && maxSize > 0 ? maxSize : Number.POSITIVE_INFINITY;
  const chosen = [];
  if (protagonist !== null) {
    chosen.push(protagonist);
  }
  const previous = new Set(statePreviousParty(state));
  for (const hero of roster) {
    if (chosen.length >= limit) {
      break;
    }
    if (known.has(hero.id) && previous.has(hero.id) && !chosen.includes(hero.id)) {
      chosen.push(hero.id);
    }
  }
  return chosen;
}

export function partySelection(state, selected = []) {
  const roster = rosterEntries(state);
  const known = new Set(roster.map((hero) => hero.id));
  const raw = Array.isArray(selected) ? selected : [];
  const chosen = new Set(raw.filter((id) => typeof id === "string" && known.has(id)));
  if (chosen.size === 0) {
    for (const id of statePreviousParty(state)) {
      if (known.has(id)) {
        chosen.add(id);
      }
    }
  }
  const protagonist = protagonistId(state);
  if (protagonist !== null) {
    chosen.add(protagonist);
  }
  return roster.map((hero) => hero.id).filter((id) => chosen.has(id));
}

export function togglePartyMember(state, selected, heroId) {
  const roster = rosterEntries(state);
  const protagonist = protagonistId(state);
  if (heroId === protagonist) {
    return partySelection(state, selected);
  }
  const current = partySelection(state, selected);
  if (!roster.some((hero) => hero.id === heroId)) {
    return current;
  }
  const next = current.includes(heroId)
    ? current.filter((id) => id !== heroId)
    : [...current, heroId];
  return partySelection(state, next);
}

export function nextCampaignLabel(state) {
  const next = state?.next_campaign;
  if (!isObject(next) || typeof next.title !== "string" || next.title === "") {
    return "";
  }
  return `Folytatás: ${next.title}`;
}

export function nextCampaign(state) {
  const next = state?.next_campaign;
  if (!isObject(next) || typeof next.id !== "string" || next.id === "") {
    return null;
  }
  return {
    id: next.id,
    title: typeof next.title === "string" ? next.title : next.id,
    label: nextCampaignLabel(state),
  };
}

export function campaignFinishedView(state) {
  if (state?.finished !== true) {
    return null;
  }
  const debrief = isObject(state?.debrief)
    ? state.debrief
    : isObject(state?.last_debrief)
      ? state.last_debrief
      : null;
  const headline =
    typeof debrief?.headline === "string"
      ? debrief.headline
      : (typeof state?.headline === "string" ? state.headline : "");
  const rawFallen = Array.isArray(debrief?.fallen)
    ? debrief.fallen
    : Array.isArray(state?.fallen)
      ? state.fallen
      : [];
  const fallen = rawFallen.filter((name) => typeof name === "string" && name !== "");
  const next = nextCampaign(state);
  return {
    title: "A kampány véget ért.",
    headline,
    fallen,
    next,
    closing:
      next === null
        ? "Köszönjük a játékot! Új kampányt a kezdőképernyőn indíthatsz."
        : "",
  };
}

export function campaignSaveModel(state) {
  const save = isObject(state?.save) ? state.save : null;
  const allowed = save?.allowed === true;
  const reason = typeof save?.reason === "string" && save.reason !== "" ? save.reason : null;
  return { allowed, reason };
}

export function themeOf(state) {
  return THEMES.has(state?.theme) ? state.theme : "forest";
}

export function travelModel(state, locationId, selected = []) {
  const pin = locationPins(state).find((candidate) => candidate.id === locationId) ?? null;
  const party = partySelection(state, selected);
  if (pin === null) {
    return { allowed: false, reason: null, pin: null, party };
  }
  if (pin.status === "locked" || pin.status === "done") {
    return { allowed: false, reason: pin.reason, pin, party };
  }
  const minimum = pin.minSize;
  const maximum = pin.maxSize;
  if (
    (minimum !== null && party.length < minimum) ||
    (maximum !== null && party.length > maximum)
  ) {
    const low = minimum ?? 0;
    const high = maximum ?? low;
    const reason =
      low === high
        ? `A csapat ${low} főből állhat.`
        : `A csapat ${low}–${high} főből állhat.`;
    return { allowed: false, reason, pin, party };
  }
  return { allowed: true, reason: null, pin, party };
}

export function roadPath(pins) {
  const points = [];
  for (const pin of Array.isArray(pins) ? pins : []) {
    if (
      pin !== null &&
      typeof pin === "object" &&
      Array.isArray(pin.pos) &&
      pin.pos.length === 2 &&
      Number.isFinite(pin.pos[0]) &&
      Number.isFinite(pin.pos[1])
    ) {
      points.push(pin.pos);
    }
  }
  if (points.length < 2) {
    return "";
  }
  return points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point[0]} ${point[1]}`)
    .join(" ");
}

export function heroSheetView(state, selectedId = null) {
  const heroes = rosterEntries(state)
    .filter((hero) => hero.sheet !== null)
    .map((hero) => ({
      id: hero.id,
      name: hero.name,
      sheet: hero.sheet,
      fighterState: null,
    }));
  const ids = new Set(heroes.map((hero) => hero.id));
  const selected = typeof selectedId === "string" && ids.has(selectedId)
    ? selectedId
    : (heroes.find((hero) => hero.id === protagonistId(state))?.id ?? heroes[0]?.id ?? null);
  return { heroes, selectedId: selected };
}

export function lockedReasonText(reason) {
  const text = typeof reason === "string" ? reason.trim() : "";
  if (text === "") {
    return "";
  }
  if (text.startsWith("Zárolt:")) {
    return text;
  }
  return `Zárolt: ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}

export function campaignCardMeta(entry) {
  const parts = [];
  if (Number.isInteger(entry?.mission_count)) {
    parts.push(`${entry.mission_count} küldetés`);
  }
  if (Number.isInteger(entry?.start_level)) {
    parts.push(`Kezdő szint: ${entry.start_level}`);
  }
  return parts.join(" · ");
}

export function campaignSummary(state) {
  const karma = isObject(state?.karma) ? state.karma : null;
  const rawItems = Array.isArray(state?.inventory) ? state.inventory : [];
  return {
    title: typeof state?.title === "string" ? state.title : "",
    theme: themeOf(state),
    background:
      typeof state?.background === "string" && state.background !== "" ? state.background : null,
    karmaLabel: typeof karma?.label === "string" ? karma.label : "",
    silver: Number.isInteger(state?.silver) ? state.silver : 0,
    items: rawItems
      .map((entry) =>
        isObject(entry) && typeof entry.id === "string" && typeof entry.name === "string"
          ? entry.name
          : null,
      )
      .filter((name) => name !== null && name !== ""),
    finished: state?.finished === true,
  };
}
