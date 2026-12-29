export const CINEMATIC_DETAIL_MODES = ["full", "compact", "off"];

export const CINEMATIC_DETAIL_NAMES = {
  full: "Teljes",
  compact: "Tömör",
  off: "Kikapcsolva",
};

export const COMPACT_CINEMATIC_KINDS = new Set(["endurance_check"]);

export function normalizeCinematicDetail(value) {
  return CINEMATIC_DETAIL_MODES.includes(value) ? value : "full";
}

export function cinematicDetailAllowed(kind, { mode = "full", notable = false } = {}) {
  const normalized = normalizeCinematicDetail(mode);
  if (normalized === "full") {
    return true;
  }
  if (normalized === "off") {
    return false;
  }
  if (kind === "attack" || kind === "damage") {
    return notable === true;
  }
  return COMPACT_CINEMATIC_KINDS.has(kind);
}

export function isCertainCheck(event) {
  return event?.data?.automatic === true || event?.data?.chance >= 100;
}
