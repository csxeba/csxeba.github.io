import { eventDuration, isCast } from "./anim-model.js";

export const ROLL_CARD_MS = 1500;

const BOUNDARY_TYPES = new Set([
  "action",
  "move",
  "round_start",
  "initiative",
  "delay",
  "combat_end",
  "potion_drink",
  "weapon_draw",
  "defend",
]);

const HIT_RESULTS = new Set(["hit", "overstrike"]);
const HELD_BEATS = new WeakSet();

function isAttackEvent(event) {
  return event.type === "attack" || event.type === "power_attack";
}

export function beatHoldsCamera(beat) {
  return HELD_BEATS.has(beat);
}

function pushBeat(beats, index, beat) {
  const list = beats.get(index);
  if (list === undefined) {
    beats.set(index, [beat]);
  } else {
    list.push(beat);
  }
}

function card(event, ms) {
  return { type: "card", event, ms, lifetimeMs: ROLL_CARD_MS };
}

function pairedDamageIndex(events, attackIndex) {
  const attack = events[attackIndex];
  if (attack.type === "power_attack") {
    return -1;
  }
  for (let index = attackIndex + 1; index < events.length; index += 1) {
    const event = events[index];
    if (event.type === "attack" && event.actor === attack.actor) {
      return -1;
    }
    if (event.type === "damage" && event.actor === attack.actor && event.target === attack.target) {
      return index;
    }
  }
  return -1;
}

function pairedLocationIndex(events, attackIndex, damageIndex) {
  if (damageIndex < 0) {
    return -1;
  }
  const attack = events[attackIndex];
  for (let index = attackIndex + 1; index < damageIndex; index += 1) {
    const event = events[index];
    if (event.type !== "hit_location" || event.actor !== attack.actor) {
      continue;
    }
    if (
      event.target === null ||
      event.target === undefined ||
      event.target === attack.target
    ) {
      return index;
    }
  }
  return -1;
}

function repeatFeintIndex(events, attackIndex) {
  const attack = events[attackIndex];
  if (attack.data?.feint !== true || !HIT_RESULTS.has(attack.data?.result)) {
    return -1;
  }
  for (let index = attackIndex + 1; index < events.length; index += 1) {
    const event = events[index];
    if (event.type === "attack") {
      return -1;
    }
    if (
      event.type === "repeat_feint" &&
      event.actor === attack.actor &&
      (event.target === null ||
        event.target === undefined ||
        event.target === attack.target)
    ) {
      return index;
    }
  }
  return -1;
}

function chargeMoveIndex(events, attackIndex) {
  const attack = events[attackIndex];
  if (attack.type === "power_attack") {
    return -1;
  }
  let moveIndex = -1;
  for (let index = attackIndex - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event.type === "move" && event.actor === attack.actor) {
      moveIndex = index;
      break;
    }
  }
  if (moveIndex < 0) {
    return -1;
  }
  for (let index = moveIndex + 1; index < attackIndex; index += 1) {
    const event = events[index];
    if (event.type === "attack" && event.actor === attack.actor) {
      return -1;
    }
  }
  return events[moveIndex].data?.charge === true ? moveIndex : -1;
}

function attackAnchorIndex(events, attackIndex) {
  const moveIndex = chargeMoveIndex(events, attackIndex);
  return moveIndex >= 0 ? moveIndex : attackIndex;
}

function anchorIdentityOf(event) {
  const data = event?.data;
  const target =
    data?.target !== null && data?.target !== undefined
      ? data.target
      : (event?.target ?? null);
  return { actor: event?.actor ?? null, target };
}

function sameAnchorIdentity(left, right) {
  return left.actor === right.actor && left.target === right.target;
}

function sequenceRanges(events, anchors) {
  const ranges = [];
  let start = -1;
  let identity = null;
  for (let index = 0; index < events.length; index += 1) {
    const event = events[index];
    if (start >= 0 && index > start && BOUNDARY_TYPES.has(event.type)) {
      ranges.push([start, index - 1]);
      start = -1;
      identity = null;
    }
    if (anchors.has(index)) {
      const nextIdentity = anchors.get(index);
      if (start >= 0 && !sameAnchorIdentity(identity, nextIdentity)) {
        ranges.push([start, index - 1]);
        start = -1;
        identity = null;
      }
      if (start < 0) {
        start = index;
        identity = nextIdentity;
      }
    }
  }
  if (start >= 0) {
    ranges.push([start, events.length - 1]);
  }
  return ranges;
}

export function createTimeline() {
  const beforeBeats = new Map();
  const afterBeats = new Map();
  let offset = 0;

  function add(events) {
    const list = events ?? [];
    const base = offset;
    const attacks = new Map();
    const anchors = new Map();
    for (let index = 0; index < list.length; index += 1) {
      const event = list[index];
      if (isCast(event)) {
        anchors.set(index, anchorIdentityOf(event));
      }
      if (!isAttackEvent(event)) {
        continue;
      }
      const damageIndex = pairedDamageIndex(list, index);
      const anchor = attackAnchorIndex(list, index);
      anchors.set(anchor, anchorIdentityOf(event));
      attacks.set(index, {
        anchor,
        damageIndex,
        locationIndex: pairedLocationIndex(list, index, damageIndex),
        feintIndex: repeatFeintIndex(list, index),
      });
    }
    const ranges = sequenceRanges(list, anchors);
    const heldIndices = new Set();
    for (const [start, end] of ranges) {
      for (let index = start; index <= end; index += 1) {
        heldIndices.add(index);
      }
    }
    function pushCinematic(localIndex, fields) {
      const beat = { type: "cinematic", ...fields };
      if (heldIndices.has(localIndex)) {
        HELD_BEATS.add(beat);
      }
      pushBeat(beforeBeats, base + localIndex, beat);
    }
    let pendingStateIndex = -1;
    let pendingStateChanges = [];
    function flushStateChanges() {
      if (pendingStateChanges.length === 0) {
        return;
      }
      pushCinematic(pendingStateIndex, {
        kind: "state_change",
        changes: pendingStateChanges,
      });
      pendingStateIndex = -1;
      pendingStateChanges = [];
    }
    for (let index = 0; index < list.length; index += 1) {
      const event = list[index];
      const globalIndex = base + index;
      if (event.type === "initiative") {
        flushStateChanges();
        pushBeat(beforeBeats, globalIndex, card(event, 0));
        pushCinematic(index, { kind: "initiative", initiative: event });
        continue;
      }
      if (isAttackEvent(event)) {
        flushStateChanges();
        const entry = attacks.get(index);
        const damage = entry.damageIndex >= 0 ? list[entry.damageIndex] : null;
        const location = entry.locationIndex >= 0 ? list[entry.locationIndex] : null;
        const feint = entry.feintIndex >= 0 ? list[entry.feintIndex] : null;
        pushCinematic(entry.anchor, { kind: "attack", attack: event, damage });
        if (damage !== null) {
          pushCinematic(entry.anchor, {
            kind: "damage",
            attack: event,
            damage,
            location,
          });
        } else if (feint !== null) {
          pushCinematic(entry.anchor, { kind: "feint_bonus", attack: event, feint });
        }
        pushBeat(beforeBeats, base + entry.anchor, card(event, ROLL_CARD_MS));
        continue;
      }
      if (event.type === "damage") {
        pushBeat(beforeBeats, globalIndex, card(event, 0));
        pushBeat(afterBeats, globalIndex, {
          type: "hold",
          ms: Math.max(0, ROLL_CARD_MS - eventDuration(event)),
        });
        continue;
      }
      if (event.type === "hit_location" || event.type === "repeat_feint") {
        continue;
      }
      if (event.type === "status") {
        flushStateChanges();
        pushCinematic(index, { kind: "status", status: event });
        continue;
      }
      if (event.type === "armor_wear") {
        flushStateChanges();
        pushCinematic(index, { kind: "armor_wear", wear: event });
        continue;
      }
      if (event.type === "state_change") {
        if (pendingStateIndex < 0) {
          pendingStateIndex = index;
        }
        pendingStateChanges.push(event);
        continue;
      }
      if (event.type === "attribute_check") {
        flushStateChanges();
        pushCinematic(index, { kind: "endurance_check", check: event });
        continue;
      }
      if (event.type === "power_use") {
        if (event.data?.phase === "upkeep") {
          continue;
        }
        flushStateChanges();
        pushCinematic(index, { kind: "power", power: event });
        continue;
      }
      if (event.type === "power_resist") {
        flushStateChanges();
        pushCinematic(index, { kind: "power_resist", resist: event });
      }
    }
    flushStateChanges();
    for (const [, end] of ranges) {
      pushBeat(afterBeats, base + end, { type: "camera_release" });
    }
    offset = base + list.length;
  }

  function before(index) {
    return beforeBeats.get(index) ?? [];
  }

  function after(index) {
    return afterBeats.get(index) ?? [];
  }

  function clear() {
    beforeBeats.clear();
    afterBeats.clear();
    offset = 0;
  }

  return { add, before, after, clear };
}
