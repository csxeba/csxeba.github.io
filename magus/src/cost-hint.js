export function nextCostHint(cost) {
  return Number.isInteger(cost) && cost >= 0 ? `+: ${cost} Kp` : "";
}
