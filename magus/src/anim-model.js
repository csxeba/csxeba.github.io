import { INTERVENER_MS, stepsOutOfGate } from "./intervener-motion.js";

export const MOVE_STEP_MS = {
  walk: 450,
  sprint: 300,
};

export function moveStepMs(mode) {
  return Object.hasOwn(MOVE_STEP_MS, mode) ? MOVE_STEP_MS[mode] : MOVE_STEP_MS.walk;
}

export function pathHasDisplacement(path, from = null, to = null) {
  if (Array.isArray(path) && path.length > 1) {
    for (let index = 1; index < path.length; index += 1) {
      const previous = path[index - 1];
      const next = path[index];
      if (
        Array.isArray(previous) &&
        Array.isArray(next) &&
        (previous[0] !== next[0] || previous[1] !== next[1])
      ) {
        return true;
      }
    }
    return false;
  }
  if (Array.isArray(from) && Array.isArray(to)) {
    return from[0] !== to[0] || from[1] !== to[1];
  }
  return false;
}

export function isCast(event) {
  return event?.type === "power_use" && event.data?.phase === "cast";
}

export const PROP_FOR_EVENT = {
  potion_drink: "mug",
};

export const INTERACT_MS = 400;

const PICKUP_KINDS = new Set(["loot", "pickup", "item"]);

const USE_ITEM_KINDS = new Set([
  "drink",
  "food",
  "lever",
  "note",
  "objective",
  "prop",
  "secret_trigger",
  "trap_lever",
]);

const MOVEMENT_BRIDGE_TYPES = new Set([
  "action",
  "armor_wear",
  "attribute_check",
  "combat_end",
  "explore_blocked",
  "hit_location",
  "initiative",
  "round_start",
  "turn",
]);

const DOWNING_PARTS = new Set(["head", "weapon_arm"]);

export function isDowningEvent(event) {
  if (event?.type !== "state_change") {
    return false;
  }
  const data = event.data ?? {};
  return (
    data.state === "unconscious" ||
    ((data.state === "paralysed" || data.state === "severed") && DOWNING_PARTS.has(data.part))
  );
}

export const DOWNING_STAGGER_MS = 400;

function deathTargetOf(event) {
  if (event?.type === "silent_kill") {
    return event.target;
  }
  if (event?.type === "state_change" && event.data?.state === "dead") {
    return event.actor ?? event.target;
  }
  return null;
}

export function isDowningBeforeDeath(event, nextEvent) {
  const target = deathTargetOf(nextEvent);
  return isDowningEvent(event) && target !== null && target === (event.actor ?? event.target);
}

function clamped(tween) {
  return Math.max(0, Math.min(1, tween));
}

function loop(clip) {
  return { clip, mode: "loop", t: 0 };
}

const CHARGE_READY_T = 0.2;

function scrub(clip, tween) {
  return { clip, mode: "scrub", t: clamped(tween) };
}

function hold(clip) {
  return { clip, mode: "hold", t: 1 };
}

function stateChangeOf(event, fighterId, state) {
  return (
    event.type === "state_change" &&
    event.data.state === state &&
    (event.actor ?? event.target) === fighterId
  );
}

function downedBy(event, fighterId) {
  return isDowningEvent(event) && (event.actor ?? event.target) === fighterId;
}

function killedBy(event, fighterId) {
  if (event?.type === "silent_kill") {
    return event.target === fighterId;
  }
  return stateChangeOf(event, fighterId, "dead");
}

export function movementPose(grip, mode, crouched = false) {
  const stepMs = moveStepMs(mode);
  if (crouched) {
    return { clip: "Sneaking", mode: "loop", t: 0, stepMs };
  }
  if (grip === "bow") {
    return { clip: "Running_HoldingBow", mode: "loop", t: 0, stepMs };
  }
  return { clip: mode === "walk" ? "Walking_A" : "Running_A", mode: "loop", t: 0, stepMs };
}

export function interactClip(event) {
  const kind = event?.data?.kind;
  if (event?.type === "door_open" || event?.type === "door" || kind === "door") {
    return "Interact";
  }
  if (PICKUP_KINDS.has(kind)) {
    return "PickUp";
  }
  if (USE_ITEM_KINDS.has(kind)) {
    return "Use_Item";
  }
  return "Interact";
}

export function isMovementBridge(event, previousEvent, nextEvent) {
  if (event === null || event === undefined || event.type === "move") {
    return false;
  }
  if (previousEvent?.type !== "move" || nextEvent?.type !== "move") {
    return false;
  }
  if (previousEvent.actor !== nextEvent.actor) {
    return false;
  }
  if (event.actor !== null && event.actor !== undefined && event.actor !== nextEvent.actor) {
    return false;
  }
  return MOVEMENT_BRIDGE_TYPES.has(event.type);
}

function meleeClip(grip, attack) {
  if (grip === "2h") {
    return attack === "stab" ? "Melee_2H_Attack_Stab" : "Melee_2H_Attack_Chop";
  }
  if (attack === "stab") {
    return "Melee_1H_Attack_Stab";
  }
  if (attack === "slice") {
    return "Melee_1H_Attack_Slice_Diagonal";
  }
  return "Melee_1H_Attack_Chop";
}

function castClipFor(shape) {
  if (shape === "bolt" || shape === "chain") {
    return "Cast_Bolt";
  }
  if (shape === "touch") {
    return "Cast_Touch";
  }
  if (shape === "burst" || shape === "line" || shape === "zone") {
    return "Cast_Area";
  }
  return "Cast_Self";
}

function actorPose(event, grip, attack, tween) {
  if (event.type === "charge_start") {
    return scrub(grip === "bow" ? "Ranged_Bow_Draw" : meleeClip(grip, attack), CHARGE_READY_T);
  }
  if (event.type === "interact" || event.type === "door_open" || event.type === "door") {
    return scrub(interactClip(event), tween);
  }
  if (event.type === "lockpick" || event.type === "pickpocket") {
    return scrub("Interact", tween);
  }
  if (event.type === "force_open") {
    return scrub(meleeClip(grip, attack), tween);
  }
  if (event.type === "attack") {
    if (event.data.kind === "melee") {
      if (event.data.hand === "off") {
        return scrub("Melee_Dualwield_Attack_Slice", tween);
      }
      if (event.data.hand === "main") {
        return scrub("Melee_Dualwield_Attack_Chop", tween);
      }
      if (grip === "dual") {
        return scrub("Melee_Dualwield_Attack_Slice", tween);
      }
      return scrub(meleeClip(grip, attack), tween);
    }
    return scrub(grip === "bow" ? "Ranged_Bow_Release" : "Throw", tween);
  }
  if (event.type === "defend") {
    return loop(grip === "bow" ? "Ranged_Bow_Idle" : "Melee_Blocking");
  }
  if (event.type === "aim") {
    if (event.data.rounds === 0) {
      return null;
    }
    return loop(grip === "bow" ? "Ranged_Bow_Aiming_Idle" : "Melee_Blocking");
  }
  if (event.type === "silent_kill") {
    return scrub(grip === "2h" ? "Melee_2H_Attack_Stab" : "Melee_1H_Attack_Stab", tween);
  }
  if (event.type === "potion_drink") {
    return scrub("Use_Item", tween);
  }
  if (event.type === "weapon_draw") {
    return scrub("Interact", tween);
  }
  if (event.type === "cast_start" || event.type === "gather_fire") {
    return loop("Cast_Charge");
  }
  if (isCast(event)) {
    return scrub(castClipFor(event.data?.shape), tween);
  }
  if (event.type === "intervener_warning") {
    return loop("Cast_Charge");
  }
  if (event.type === "intervener_gate" || event.type === "intervener_word") {
    return scrub("Cast_Area", tween);
  }
  if (event.type === "intervener_leave") {
    return scrub("Cast_Self", tween);
  }
  if (event.type === "meditate") {
    return loop("Meditate");
  }
  if (event.type === "pray") {
    return loop("Pray");
  }
  return null;
}

export function eventDuration(event) {
  switch (event.type) {
    case "move": {
      const step = moveStepMs(event.data.mode);
      return Math.max(300, (event.data.path.length - 1) * step);
    }
    case "turn":
      return 250;
    case "attack":
      return event.data.kind === "ranged" ? 1000 : 800;
    case "power_attack":
      return event.data.kind === "ranged" ? 1000 : 800;
    case "damage":
      return 450;
    case "shield_bash":
      return 450;
    case "status":
      return 700;
    case "state_change":
      if (event.data.state === "dead" || isDowningEvent(event)) {
        return 1100;
      }
      return event.data.part === null || event.data.part === undefined ? 0 : 400;
    case "potion_drink":
      return 1000;
    case "weapon_draw":
      return 500;
    case "interact":
    case "door_open":
    case "door":
      return INTERACT_MS;
    case "trap_fall":
      return 700;
    case "defend":
      return 600;
    case "aim":
      return 600;
    case "silent_kill":
      return 1100;
    case "lockpick":
      return 400;
    case "force_open":
      return 500;
    case "pickpocket":
      return 400;
    case "power_use":
      return isCast(event) ? 1200 : 0;
    case "meditate":
    case "pray":
      return 1200;
    case "gather_fire":
      return 900;
    case "psi_shield":
      return 500;
    case "cast_start":
    case "cast_broken":
      return 600;
    case "charge_start":
      return 700;
    case "magic_damage":
    case "hazard_damage":
      return 450;
    case "hazard_start":
    case "hazard_end":
      return 600;
    case "guard_alert":
    case "skill_check":
      return 0;
    case "action":
      return 0;
    case "combat_end":
      return 500;
    case "intervener_warning":
    case "intervener_gate":
    case "intervener_word":
    case "intervener_leave":
      return INTERVENER_MS[event.type];
    default:
      return 0;
  }
}

export function poseFor({
  fighterId,
  fighter,
  event,
  tween,
  grip,
  attack = "chop",
  previousEvent = null,
  nextEvent = null,
}) {
  if (!fighter.alive) {
    if (fighter.wasDown) {
      return loop("Lie_Idle");
    }
    if (killedBy(event, fighterId)) {
      return scrub("Death_A", tween);
    }
    return hold("Death_A");
  }
  if (!fighter.conscious) {
    if (downedBy(event, fighterId) && isDowningBeforeDeath(event, nextEvent)) {
      if (fighter.wasDown) {
        return loop("Lie_Idle");
      }
      return loop(grip === "bow" ? "Ranged_Bow_Idle" : "Idle_A");
    }
    if (downedBy(event, fighterId) && !fighter.wasDown) {
      return scrub("Lie_Down", tween);
    }
    return loop("Lie_Idle");
  }
  if (fighter.posture === "lying") {
    return loop("Lie_Idle");
  }
  if (typeof fighter.moving === "string" && fighter.moving.length > 0) {
    const motionPath = Array.isArray(fighter.motion?.path) ? fighter.motion.path : null;
    if (
      motionPath === null ||
      (tween < 1 && pathHasDisplacement(motionPath, fighter.motion?.from, fighter.motion?.to))
    ) {
      return movementPose(
        grip,
        fighter.moving,
        fighter.crouchWalk === true && fighter.moving === "walk",
      );
    }
  }
  if (fighter.posture === "sitting" || fighter.posture === "bound") {
    return loop("Sit_Chair_Idle");
  }
  if (event?.type === "move" && event.actor === fighterId) {
    const motion = fighter.motion;
    if (Array.isArray(motion?.path)) {
      if (tween < 1 && pathHasDisplacement(motion.path, motion.from, motion.to)) {
        return movementPose(grip, event.data.mode);
      }
    } else if (motion === undefined) {
      const data = event.data ?? {};
      if (tween < 1 && pathHasDisplacement(data.path, data.from, data.to)) {
        return movementPose(grip, data.mode);
      }
    }
  } else if (event?.actor === fighterId) {
    const pose = actorPose(event, grip, attack, tween);
    if (pose !== null) {
      return pose;
    }
  }
  if (
    ((event.type === "damage" ||
      event.type === "magic_damage" ||
      event.type === "hazard_damage" ||
      event.type === "status") &&
      (event.target ?? event.actor) === fighterId) ||
    (event.type === "shield_bash" &&
      event.target === fighterId &&
      event.data?.success === true)
  ) {
    return scrub("Hit_A", tween);
  }
  if (
    event.type === "attack" &&
    event.data.kind === "melee" &&
    event.data.result === "miss" &&
    event.target === fighterId
  ) {
    return scrub("Melee_Block", tween);
  }
  if (
    fighter.defending !== null &&
    fighter.defending !== undefined &&
    grip !== "bow"
  ) {
    return loop("Melee_Blocking");
  }
  if (stepsOutOfGate(event, fighterId, tween)) {
    return movementPose(grip, "walk");
  }
  if (fighter.intervener === true && fighter.announced?.length > 0) {
    return loop("Cast_Charge");
  }
  if (fighter.powerPending !== null && fighter.powerPending !== undefined) {
    return loop("Cast_Charge");
  }
  if (grip === "2h") {
    return loop("Melee_2H_Idle");
  }
  return loop(grip === "bow" ? "Ranged_Bow_Idle" : "Idle_A");
}
