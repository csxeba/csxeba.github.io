import { weaponHudModel } from "./weapon-hud-model.js";

function heroOptions(state, selected) {
  const options = state?.options;
  if (typeof options !== "object" || options === null || typeof selected !== "string") {
    return null;
  }
  return Object.hasOwn(options, selected) ? options[selected] : null;
}

function cellKey(cell) {
  return `${cell[0]},${cell[1]}`;
}

export function exploreMoveForecast(state, cell, selected = state?.selected) {
  if (!Array.isArray(cell) || cell.length !== 2) {
    return null;
  }
  const options = heroOptions(state, selected);
  const forecasts = options?.move_forecasts;
  if (typeof forecasts !== "object" || forecasts === null || Array.isArray(forecasts)) {
    return null;
  }
  const key = cellKey(cell);
  const forecast = Object.hasOwn(forecasts, key) ? forecasts[key] : null;
  return forecast !== null && typeof forecast === "object" && !Array.isArray(forecast)
    ? forecast
    : null;
}

export function exploreDrawChoice(state, selected, slot, offSlot = null) {
  const options = heroOptions(state, selected);
  const draws = Array.isArray(options?.draws) ? options.draws : [];
  const option =
    draws.find(
      (entry) =>
        entry !== null &&
        typeof entry === "object" &&
        entry.slot === slot &&
        (entry.off_slot ?? null) === (offSlot ?? null),
    ) ?? null;
  if (option === null || option.legal !== true) {
    return { intent: null, reason: option?.reason ?? "Erre most nem válthat." };
  }
  const intent = { type: "draw", actor: selected, slot };
  if (offSlot !== null && offSlot !== undefined) {
    intent.off_slot = offSlot;
  }
  return { intent, reason: null };
}

export function exploreWeaponHudModel(
  state,
  selected = state?.selected,
  sheet = null,
  { answerable = true } = {},
) {
  const options = heroOptions(state, selected);
  const hud = options?.weapon_hud;
  if (typeof hud !== "object" || hud === null || Array.isArray(hud)) {
    return null;
  }
  const actor =
    (Array.isArray(state?.fighters) ? state.fighters : []).find(
      (fighter) => fighter?.id === selected,
    ) ?? null;
  const viewSheet = sheet ?? actor?.character_sheet ?? null;
  if (viewSheet === null || typeof viewSheet !== "object") {
    return null;
  }
  return weaponHudModel(
    {
      weapons: Array.isArray(hud.weapons) ? hud.weapons : [],
      in_hand: Number.isInteger(hud.in_hand) ? hud.in_hand : null,
      off_hand: Number.isInteger(hud.off_hand) ? hud.off_hand : null,
      options: {
        draws: Array.isArray(options.draws) ? options.draws : [],
        stances: [],
        rage: null,
      },
    },
    viewSheet,
    { viewedIsActor: true, answerable },
  );
}
