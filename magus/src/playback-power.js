export function applyPoolEvent(fighter, event) {
  const data = event.data ?? {};
  if (event.type === "psi_shield") {
    if (Number.isInteger(data.points)) {
      fighter.powerPools.psi = data.points;
    }
    return;
  }
  const pool =
    typeof data.pool === "string" && data.pool !== ""
      ? data.pool
      : event.type === "meditate"
        ? "psi"
        : null;
  if (pool !== null && Number.isInteger(data.points_after)) {
    fighter.powerPools[pool] = data.points_after;
  }
}

export function applyGatherFire(fighter, event) {
  const data = event.data ?? {};
  if (Number.isInteger(data.psi_after)) {
    fighter.powerPools.psi = data.psi_after;
  }
  if (Number.isInteger(data.points_after)) {
    fighter.powerPools.mana = data.points_after;
  }
}
