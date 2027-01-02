export const RUNE_GLYPHS = {
  nyito_tuz: [
    [[12, 3], [8, 10], [14, 10], [10, 17], [17, 12]],
    [[12, 17], [12, 21]],
  ],
  nyito_villam: [
    [[14, 3], [8, 11], [13, 11], [9, 20], [17, 10], [12, 10], [14, 3]],
  ],
  nyito_arnyek: [
    [[15, 4], [9, 7], [7, 12], [9, 17], [15, 20]],
    [[12, 9], [12, 15]],
  ],
  zaro: [
    [[12, 4], [19, 12], [12, 20], [5, 12], [12, 4]],
    [[12, 7], [12, 17]],
  ],
  jel_01: [
    [[16, 5], [8, 12], [16, 19]],
    [[8, 12], [19, 12]],
  ],
  jel_02: [
    [[6, 6], [12, 18], [18, 6]],
    [[9, 6], [15, 6]],
  ],
  jel_03: [
    [[12, 4], [18, 12], [12, 20], [6, 12], [12, 4]],
    [[9, 12], [15, 12]],
  ],
  jel_04: [
    [[5, 8], [19, 8], [11, 19]],
    [[8, 12], [15, 12]],
  ],
  jel_05: [
    [[6, 19], [6, 5], [18, 5], [18, 13], [10, 13]],
    [[14, 17], [14, 20]],
  ],
  jel_06: [
    [[6, 12], [12, 5], [18, 12]],
    [[6, 17], [12, 10], [18, 17]],
  ],
  jel_07: [
    [[6, 6], [18, 18]],
    [[18, 6], [6, 18]],
    [[12, 3], [12, 21]],
  ],
  jel_08: [
    [[5, 12], [12, 5], [12, 19]],
    [[19, 8], [19, 16]],
  ],
  jel_09: [
    [[5, 18], [12, 6], [19, 18]],
    [[9, 13], [15, 13]],
    [[12, 6], [12, 3]],
  ],
  jel_10: [
    [[7, 5], [17, 5], [17, 12], [7, 12], [7, 19]],
    [[13, 15], [19, 19]],
  ],
  jel_11: [
    [[12, 4], [6, 10], [12, 15], [18, 10], [12, 4]],
    [[12, 15], [12, 20]],
    [[8, 20], [16, 20]],
  ],
  jel_12: [
    [[6, 7], [18, 7], [6, 17], [18, 17]],
    [[12, 3], [12, 21]],
  ],
  jel_13: [
    [[7, 5], [17, 5], [7, 12], [17, 12], [7, 19]],
    [[17, 19], [17, 16]],
  ],
  jel_14: [
    [[12, 4], [12, 20]],
    [[6, 8], [12, 4], [18, 8]],
    [[8, 16], [16, 16]],
  ],
};

export const RUNE_STAGGER_MS = 120;
export const RUNE_MAX = 10;
export const EXPLORE_RUNE_MS = 4000;

const RUNE_ARC = (150 * Math.PI) / 180;
const RUNE_TOP = 1.5;

const PALETTES = {
  fire: { id: "fire", core: "#ff8a34", glow: "#ffb86b", outline: null },
  lightning: { id: "lightning", core: "#f5ee72", glow: "#7fb3ff", outline: null },
  dark: { id: "dark", core: "#09070d", glow: "#2b2436", outline: "#d9d1be" },
  poison: { id: "poison", core: "#4fc45c", glow: "#9be37f", outline: null },
  mind: { id: "mind", core: "#d8b56a", glow: "#f5d98a", outline: null },
};

const ACTION_EVENTS = new Set([
  "action",
  "move",
  "turn",
  "interact",
  "door_open",
  "lockpick",
  "force_open",
  "pickpocket",
  "attack",
  "potion_drink",
  "weapon_draw",
  "meditate",
  "pray",
  "gather_fire",
  "search",
  "defend",
  "charge_start",
  "delay",
  "pass",
]);

export function runePalette({ element = null, school = null } = {}) {
  if (element === "fire" || school === "tuz") {
    return PALETTES.fire;
  }
  if (element === "lightning" || school === "villam") {
    return PALETTES.lightning;
  }
  if (element === "poison" || school === "mereg") {
    return PALETTES.poison;
  }
  if (element === "dark" || school === "boszorkanymester") {
    return PALETTES.dark;
  }
  return PALETTES.mind;
}

export function runeAccessibleLabel(runes) {
  const count = Array.isArray(runes) ? runes.length : 0;
  if (count === 0) {
    return "";
  }
  return `Varázslat rúnasora: ${count} rúna`;
}

export function runeLayout(runes) {
  const list = Array.isArray(runes)
    ? runes.filter((id) => typeof id === "string" && Object.hasOwn(RUNE_GLYPHS, id)).slice(0, RUNE_MAX)
    : [];
  const count = list.length;
  if (count === 0) {
    return [];
  }
  const size = count <= 5 ? 0.44 : count <= 8 ? 0.36 : 0.3;
  const spacing = size * 1.12;
  const span = Math.min(RUNE_ARC, (count - 1) * 0.42);
  const radius = count === 1 ? 0 : (spacing * (count - 1)) / span;
  return list.map((id, index) => {
    const angle = count === 1 ? 0 : span * (index / (count - 1) - 0.5);
    return {
      id,
      index,
      right: Math.sin(angle) * radius,
      height: RUNE_TOP - radius * (1 - Math.cos(angle)),
      rotation: -angle * 0.35,
      size,
      appearAtMs: index * RUNE_STAGGER_MS,
    };
  });
}

export function createRuneState() {
  return { casts: {} };
}

function cleanRunes(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((id) => typeof id === "string" && Object.hasOwn(RUNE_GLYPHS, id))
    .slice(0, RUNE_MAX);
}

function sameRunes(left, right) {
  return (
    Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

function eventCast(event) {
  if (event === null || event === undefined || typeof event !== "object") {
    return null;
  }
  const data = event.data !== null && typeof event.data === "object" ? event.data : {};
  if (event.type === "cast_start") {
    const runes = cleanRunes(data.runes);
    if (runes.length === 0 || typeof event.actor !== "string" || event.actor === "") {
      return null;
    }
    return {
      actor: event.actor,
      runes,
      element: typeof data.element === "string" ? data.element : null,
      school: typeof data.school === "string" ? data.school : null,
      pending: true,
    };
  }
  if (event.type === "power_use" && data.phase === "cast") {
    const runes = cleanRunes(data.runes);
    if (runes.length === 0 || typeof event.actor !== "string" || event.actor === "") {
      return null;
    }
    return {
      actor: event.actor,
      runes,
      element: typeof data.element === "string" ? data.element : null,
      school: typeof data.school === "string" ? data.school : null,
      pending: false,
    };
  }
  return null;
}

export function applyRuneEvent(state, event, nowMs = 0) {
  const casts = { ...(state?.casts ?? {}) };
  if (event === null || event === undefined || typeof event !== "object") {
    return { casts };
  }
  if (event.type === "combat_end") {
    return { casts: {} };
  }
  const cast = eventCast(event);
  if (cast !== null) {
    const existing = casts[cast.actor];
    if (
      existing !== undefined &&
      cast.pending === false &&
      existing.pending === true &&
      sameRunes(existing.runes, cast.runes)
    ) {
      casts[cast.actor] = { ...existing, pending: false };
    } else {
      casts[cast.actor] = { ...cast, startedAt: nowMs };
    }
    return { casts };
  }
  const actor = typeof event.actor === "string" ? event.actor : null;
  if (event.type === "cast_broken") {
    if (actor !== null) {
      delete casts[actor];
    }
    return { casts };
  }
  if (event.type === "state_change") {
    const id = actor ?? (typeof event.target === "string" ? event.target : null);
    const state_name = event.data?.state;
    if (
      id !== null &&
      (state_name === "dead" || state_name === "unconscious" || state_name === "paralysed" || state_name === "severed")
    ) {
      delete casts[id];
    }
    return { casts };
  }
  if (ACTION_EVENTS.has(event.type) && actor !== null) {
    delete casts[actor];
  }
  return { casts };
}

export function applyRuneEvents(state, events, nowMs = 0) {
  let next = state;
  for (const event of Array.isArray(events) ? events : []) {
    next = applyRuneEvent(next, event, nowMs);
  }
  return next;
}

export function expireRunes(state, nowMs, lifetimeMs = EXPLORE_RUNE_MS) {
  const casts = Object.fromEntries(
    Object.entries(state?.casts ?? {}).filter(
      ([, entry]) => !Number.isFinite(entry.startedAt) || nowMs - entry.startedAt < lifetimeMs,
    ),
  );
  return { casts };
}

export function restoreRuneState(fighters) {
  const casts = {};
  for (const fighter of Array.isArray(fighters) ? fighters : []) {
    if (fighter === null || typeof fighter !== "object" || typeof fighter.id !== "string") {
      continue;
    }
    const pending = fighter.character_sheet?.powers?.pending ?? null;
    if (pending === null || typeof pending !== "object") {
      continue;
    }
    const runes = cleanRunes(pending.runes);
    if (runes.length === 0) {
      continue;
    }
    casts[fighter.id] = {
      runes,
      element: typeof pending.element === "string" ? pending.element : null,
      school: typeof pending.school === "string" ? pending.school : null,
      pending: true,
      startedAt: null,
    };
  }
  return { casts };
}

export function activeRuneEntries(state, nowMs = 0, { staggerMs = RUNE_STAGGER_MS } = {}) {
  const casts = state?.casts ?? {};
  const entries = [];
  for (const actor of Object.keys(casts).sort()) {
    const entry = casts[actor];
    if (entry === null || typeof entry !== "object" || !Array.isArray(entry.runes)) {
      continue;
    }
    const layout = runeLayout(entry.runes);
    if (layout.length === 0) {
      continue;
    }
    let revealed = layout.length;
    if (Number.isFinite(entry.startedAt)) {
      const elapsed = Math.max(0, nowMs - entry.startedAt);
      revealed = Math.min(layout.length, 1 + Math.floor(elapsed / Math.max(1, staggerMs)));
    }
    entries.push({
      actor,
      runes: [...entry.runes],
      element: entry.element ?? null,
      school: entry.school ?? null,
      palette: runePalette(entry),
      layout,
      revealed,
    });
  }
  return entries;
}
