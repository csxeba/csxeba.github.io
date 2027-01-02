import { activePowerEntry } from "./power-countdown-model.js";

export function initialAmmo(fighter) {
  const ammo = {};
  for (const weapon of fighter.weapons ?? []) {
    if (typeof weapon.count === "number") {
      ammo[weapon.id] = weapon.count;
    }
  }
  return ammo;
}

export function copyDisabled(list) {
  if (!Array.isArray(list)) {
    return [];
  }
  const result = [];
  for (const entry of list) {
    if (
      entry !== null &&
      typeof entry === "object" &&
      typeof entry.part === "string" &&
      typeof entry.kind === "string"
    ) {
      result.push({ part: entry.part, kind: entry.kind });
    }
  }
  return result;
}

export function copyPosition(position) {
  return Array.isArray(position) ? [...position] : null;
}

export function copyMotion(motion) {
  if (motion === null) {
    return null;
  }
  return {
    from: copyPosition(motion.from),
    to: copyPosition(motion.to),
    path: motion.path.map((cell) => copyPosition(cell)),
  };
}

export function powerPoolsFrom(powers) {
  const pools = {};
  if (!Array.isArray(powers?.pools)) {
    return pools;
  }
  for (const pool of powers.pools) {
    if (pool !== null && typeof pool === "object" && typeof pool.id === "string") {
      pools[pool.id] = Number.isFinite(pool.current) ? pool.current : 0;
    }
  }
  return pools;
}

export function cloneActiveList(active) {
  if (!Array.isArray(active)) {
    return [];
  }
  return active
    .filter((entry) => entry !== null && typeof entry === "object")
    .map((entry) => ({ ...entry }));
}

export function applyPowerPools(fighter, event) {
  const data = event.data ?? {};
  if (data.pools !== null && typeof data.pools === "object" && !Array.isArray(data.pools)) {
    for (const [pool, value] of Object.entries(data.pools)) {
      if (Number.isInteger(value)) {
        fighter.powerPools[pool] = value;
      }
    }
  }
  if (
    typeof data.pool === "string" &&
    data.pool !== "" &&
    Number.isInteger(data.points_after)
  ) {
    fighter.powerPools[data.pool] = data.points_after;
  }
}

export function applyPowerActive(fighter, event, caster) {
  const data = event.data ?? {};
  const id = typeof data.power === "string" && data.power !== "" ? data.power : null;
  if (id === null) {
    return;
  }
  if (data.active === true) {
    const index = fighter.powerActive.findIndex((item) => item?.id === id);
    const existing = index >= 0 ? fighter.powerActive[index] : null;
    const entry = activePowerEntry(id, data, existing);
    if (typeof caster === "string" && caster !== "") {
      entry.caster = caster;
    }
    if (typeof data.detail === "string") {
      entry.detail = data.detail;
    }
    if (index >= 0) {
      fighter.powerActive[index] = { ...existing, ...entry };
    } else {
      fighter.powerActive = [...fighter.powerActive, entry];
    }
    if (fighter.powerPending !== null && fighter.powerPending.id === id) {
      fighter.powerPending = null;
    }
  } else if (data.active === false) {
    fighter.powerActive = fighter.powerActive.filter((item) => item?.id !== id);
  }
}

export function applyMagicDamage(target, data) {
  if (Number.isInteger(data.fp_after)) {
    target.fp = data.fp_after;
  } else if (Number.isFinite(data.fp_loss)) {
    target.fp = Math.max(0, target.fp - data.fp_loss);
  }
  if (Number.isInteger(data.ep_after)) {
    target.ep = data.ep_after;
  } else if (Number.isFinite(data.ep_loss)) {
    target.ep = Math.max(0, target.ep - data.ep_loss);
  }
}

export function applyHealing(target, data) {
  if (Number.isInteger(data.fp_after)) {
    target.fp = data.fp_after;
  }
  if (Number.isInteger(data.ep_after)) {
    target.ep = data.ep_after;
  }
}

export function applyLive(fighters, live) {
  const byId = new Map(live.map((entry) => [entry.id, entry]));
  for (const [id, fighter] of Object.entries(fighters)) {
    const entry = byId.get(id);
    if (entry === undefined) {
      fighter.unseen = !fighter.bystander && fighter.alive && fighter.conscious;
      continue;
    }
    fighter.unseen = false;
    fighter.pos = copyPosition(entry.position);
    fighter.facing = entry.facing;
    fighter.posture = entry.posture;
    fighter.alive = entry.alive;
    fighter.conscious = entry.conscious;
    fighter.fp = entry.fp;
    fighter.ep = entry.ep;
    fighter.disabled = copyDisabled(entry.disabled);
    if (Array.isArray(entry.status_effects)) {
      fighter.status_effects = [...entry.status_effects];
    }
    if (entry.potions !== undefined) {
      fighter.potions = { ...entry.potions };
    }
    if (entry.pools !== undefined) {
      fighter.powerPools = { ...entry.pools };
    }
    if (Array.isArray(entry.active_powers)) {
      const known = new Map(fighter.powerActive.map((item) => [item?.id, item]));
      fighter.powerActive = entry.active_powers.map((item) => ({
        ...known.get(item.id),
        ...item,
      }));
    }
    if (typeof entry.uncontrolled === "boolean") fighter.uncontrolled = entry.uncontrolled;
  }
}

export function hazardEntry(data) {
  if (data === null || typeof data !== "object" || typeof data.id !== "string") {
    return null;
  }
  return {
    id: data.id,
    cells: Array.isArray(data.cells)
      ? data.cells
          .filter((cell) => Array.isArray(cell) && cell.length === 2)
          .map((cell) => [cell[0], cell[1]])
      : [],
    rounds_left: Number.isInteger(data.rounds_left) ? data.rounds_left : 0,
    element: typeof data.element === "string" ? data.element : "none",
  };
}
