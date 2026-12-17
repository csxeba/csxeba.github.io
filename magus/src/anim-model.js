const MOVE_STEP_MS = {
  walk: 450,
  sprint: 300,
};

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

export function movementPose(grip, mode) {
  if (grip === "bow") {
    return loop("Running_HoldingBow");
  }
  return loop(mode === "walk" ? "Walking_A" : "Running_A");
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

function actorPose(event, grip, tween) {
  if (event.type === "move") {
    return movementPose(grip, event.data.mode);
  }
  if (event.type === "interact" || event.type === "door_open" || event.type === "door") {
    return scrub(interactClip(event), tween);
  }
  if (event.type === "attack") {
    if (event.data.kind === "melee") {
      return scrub(grip === "2h" ? "Melee_2H_Attack_Chop" : "Melee_1H_Attack_Chop", tween);
    }
    return scrub(grip === "bow" ? "Ranged_Bow_Release" : "Throw", tween);
  }
  if (event.type === "defend") {
    return loop(grip === "bow" ? "Ranged_Bow_Idle" : "Melee_Blocking");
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
  return null;
}

export function eventDuration(event) {
  switch (event.type) {
    case "move": {
      const step = MOVE_STEP_MS[event.data.mode] ?? MOVE_STEP_MS.walk;
      return Math.max(300, (event.data.path.length - 1) * step);
    }
    case "turn":
      return 250;
    case "attack":
      return event.data.kind === "ranged" ? 1000 : 800;
    case "damage":
      return 450;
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
    case "defend":
      return 600;
    case "silent_kill":
      return 1100;
    case "action":
      return 0;
    case "combat_end":
      return 500;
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
  previousEvent = null,
  nextEvent = null,
}) {
  if (!fighter.alive) {
    if (killedBy(event, fighterId)) {
      return scrub("Death_A", tween);
    }
    return hold("Death_A");
  }
  if (!fighter.conscious) {
    if (downedBy(event, fighterId) && isDowningBeforeDeath(event, nextEvent)) {
      return loop(grip === "bow" ? "Ranged_Bow_Idle" : "Idle_A");
    }
    if (downedBy(event, fighterId)) {
      return scrub("Lie_Down", tween);
    }
    return loop("Lie_Idle");
  }
  if (fighter.posture === "lying") {
    return loop("Lie_Idle");
  }
  if (fighter.posture === "sitting") {
    return loop("Sit_Chair_Idle");
  }
  if (typeof fighter.moving === "string" && fighter.moving.length > 0) {
    return movementPose(grip, fighter.moving);
  }
  if (event?.actor === fighterId) {
    const pose = actorPose(event, grip, tween);
    if (pose !== null) {
      return pose;
    }
  }
  if (
    previousEvent?.actor === fighterId &&
    isMovementBridge(event, previousEvent, nextEvent)
  ) {
    return movementPose(grip, previousEvent.data.mode);
  }
  if (event.type === "damage" && (event.target ?? event.actor) === fighterId) {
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
  return loop(grip === "bow" ? "Ranged_Bow_Idle" : "Idle_A");
}
