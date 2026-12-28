export const MAP_LOCATION_ICON_IDS = new Set([
  "monastery",
  "mountain_pass",
  "ruins",
  "sanctuary",
  "lightning_tower",
  "storm_plateau",
  "waypoint",
]);

export const THEME_MAP_BACKGROUNDS = {
  forest: "assets/campaigns/maps/kampany-1-sarkany.webp",
  city: "assets/campaigns/maps/theme-city.webp",
  storm: "assets/campaigns/maps/kampany-3-vihar.webp",
};

export function mapBackgroundPath(state) {
  if (typeof state?.background === "string" && state.background.trim() !== "") {
    return state.background.trim();
  }
  return THEME_MAP_BACKGROUNDS[state?.theme] ?? THEME_MAP_BACKGROUNDS.forest;
}

export function locationIconPath(iconId) {
  if (typeof iconId === "string" && MAP_LOCATION_ICON_IDS.has(iconId)) {
    return `assets/icons/map/${iconId}.webp`;
  }
  return "assets/icons/map/waypoint.webp";
}
