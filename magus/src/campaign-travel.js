import { createLoadoutPanel } from "./loadout-panel.js";

export function campaignLocation(state, locationId) {
  const locations = Array.isArray(state?.locations) ? state.locations : [];
  return locations.find((location) => location?.id === locationId) ?? null;
}

export function campaignLocationRoster(state) {
  const roster = Array.isArray(state?.roster) ? state.roster : [];
  return roster.map((hero) => ({ ...hero, appearance: hero.sheet?.appearance ?? null }));
}

export function campaignLoadoutPanel({
  location,
  party,
  roster,
  onBack = () => {},
  onStart = () => {},
  weaponIcon = () => null,
  portraitIcon = () => null,
}) {
  return createLoadoutPanel({
    rules: location?.loadout ?? null,
    party,
    heroes: roster,
    onBack,
    onStart,
    weaponIcon,
    portraitIcon,
  });
}
