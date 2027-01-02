export const SOUND_CUES = Object.freeze([
  "dice",
  "sword",
  "crit",
  "whoosh",
  "bow",
  "hit",
  "heavy_hit",
  "armor_block",
  "step",
  "draw",
  "potion",
  "door",
  "lever",
  "coins",
  "interact",
  "alert",
  "down",
  "victory",
  "defeat",
  "draw_end",
  "ui_click",
  "power",
]);

export function soundForEvent(event) {
  if (!event || typeof event !== "object") {
    return null;
  }
  const type = event.type;
  const data = event.data && typeof event.data === "object" ? event.data : {};

  switch (type) {
    case "initiative":
      return "dice";
    case "attack":
      if (data.kind === "ranged") {
        return "bow";
      }
      if (data.result === "overstrike" || data.auto === "00") {
        return "crit";
      }
      if (data.result === "miss" || data.auto === "01") {
        return "whoosh";
      }
      return "sword";
    case "damage":
      if (data.pool === "none") {
        return "armor_block";
      }
      if ((data.ep_loss ?? 0) > 0) {
        return "heavy_hit";
      }
      return "hit";
    case "move":
      return "step";
    case "weapon_draw":
      return "draw";
    case "potion_drink":
      return "potion";
    case "door_open":
      return "door";
    case "interact":
      if (data.kind === "lever" || data.kind === "trap_lever") {
        return "lever";
      }
      if (data.kind === "coins" || data.kind === "loot") {
        return "coins";
      }
      return "interact";
    case "surprise":
      return "alert";
    case "armor_wear":
      return "armor_block";
    case "attribute_check":
      return "dice";
    case "skill_check":
      return "dice";
      return null;
    case "lockpick":
      return "lever";
    case "force_open":
      return "heavy_hit";
    case "pickpocket":
      return "coins";
    case "guard_alert":
      return "alert";
    case "rage":
      return "alert";
    case "power_use":
      if (data.phase === "upkeep") {
        return null;
      }
      return "power";
    case "cast_start":
    case "cast_broken":
    case "meditate":
    case "pray":
    case "psi_shield":
      return "power";
    case "power_resist":
      return "dice";
    case "magic_damage":
    case "hazard_damage":
      if ((data.ep_loss ?? 0) > 0) {
        return "heavy_hit";
      }
      return "hit";
    case "state_change":
      if (data.state === "dead" || data.state === "unconscious") {
        return "down";
      }
      return null;
    case "combat_end":
      if (data.kind === "win") {
        return "victory";
      }
      if (data.kind === "draw") {
        return "draw_end";
      }
      return "defeat";
    default:
      return null;
  }
}

export function soundsForEvents(events) {
  if (!Array.isArray(events)) {
    return [];
  }
  const cues = [];
  let lastCue = null;
  for (const event of events) {
    const cue = soundForEvent(event);
    if (!cue || cue === lastCue) {
      continue;
    }
    cues.push(cue);
    lastCue = cue;
    if (cues.length >= 3) {
      break;
    }
  }
  return cues;
}
