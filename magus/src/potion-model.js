export const POTION_TIER_NAMES = {
  tiny: "apró gyógyital",
  small: "kicsi gyógyital",
  normal: "közepes gyógyital",
};

export const HEAL_COLOR = "#58b368";

const CURE_STATUS_NAMES = {
  kabult: "kábult",
  gyomorrontas: "gyomorrontás",
  spicces: "spicces",
  enyhe_mereg: "enyhe méreg",
};

export function cureStatusText(statuses) {
  const list = Array.isArray(statuses) ? statuses : [];
  const names = list
    .filter((status) => typeof status === "string" && status !== "")
    .map((status) => CURE_STATUS_NAMES[status] ?? status);
  return names.length > 0 ? `Megszünteti: ${names.join(", ")}` : null;
}
