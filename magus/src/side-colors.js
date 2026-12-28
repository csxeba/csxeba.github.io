export const SIDE_COLORS = {
  friend: "#3d7bd8",
  foe: "#c8423a",
  neutral: "#d9b24c",
};

export function sideKind(playerSide, side) {
  if (side === "npc") {
    return "neutral";
  }
  return side === playerSide ? "friend" : "foe";
}

export function sideColor(playerSide, side) {
  return SIDE_COLORS[sideKind(playerSide, side)];
}
