export function popupsFor(event) {
  if (event === null || event === undefined) {
    return [];
  }
  const data = event.data ?? {};
  if (event.type === "damage" || event.type === "magic_damage" || event.type === "hazard_damage") {
    const fighter = event.target ?? event.actor;
    const popups = [];
    if (data.ep_loss > 0) {
      popups.push({ fighter, kind: "ep", value: data.ep_loss });
    }
    if (data.fp_loss > 0) {
      popups.push({ fighter, kind: "fp", value: data.fp_loss });
    }
    return popups;
  }
  if (event.type === "attack") {
    const popups = [];
    if (data.auto === "00") {
      popups.push({ fighter: event.target, kind: "double_zero", value: null });
    }
    return popups;
  }
  if (event.type === "aid" && Array.isArray(data.heals)) {
    const popups = [];
    for (const entry of data.heals) {
      if (
        entry !== null &&
        typeof entry === "object" &&
        typeof entry.fighter === "string" &&
        entry.fighter !== "" &&
        Number(entry.healed) > 0
      ) {
        popups.push({ fighter: entry.fighter, kind: "fp_gain", value: Number(entry.healed) });
      }
    }
    return popups;
  }
  if (event.type === "potion_drink") {
    const popups = [];
    if (data.ep_gained > 0) {
      popups.push({ fighter: event.actor, kind: "ep_gain", value: data.ep_gained });
    }
    if (data.fp_gained > 0) {
      popups.push({ fighter: event.actor, kind: "fp_gain", value: data.fp_gained });
    }
    if ((data.cured ?? []).length > 0) {
      popups.push({ fighter: event.actor, kind: "cured", value: null });
    }
    return popups;
  }
  return [];
}
