import {
  damageCinematicKinds,
  finishingAttackIndex,
  strikeCinematicKinds,
} from "./dice-cinematic-model.js";
import { eventDuration } from "./anim-model.js";

export const ROLL_CARD_MS = 1500;
export const SLOW_MOTION_SCALE = 0.32;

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

function chargeMoveIndex(events, attackIndex) {
  const attack = events[attackIndex];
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

export function createTimeline() {
  const beforeBeats = new Map();
  const afterBeats = new Map();
  let offset = 0;

  function add(events, { isCombatEnd = false } = {}) {
    const list = events ?? [];
    const base = offset;
    const finishingIndex = finishingAttackIndex(list, { isCombatEnd });
    const attacks = new Map();
    for (let index = 0; index < list.length; index += 1) {
      const event = list[index];
      if (event.type !== "attack") {
        continue;
      }
      attacks.set(index, {
        isFinishing: index === finishingIndex,
        damageIndex: pairedDamageIndex(list, index),
      });
    }
    const damageOwner = new Map();
    for (const [attackIndex, entry] of attacks) {
      if (entry.damageIndex >= 0) {
        damageOwner.set(entry.damageIndex, attackIndex);
      }
    }
    for (let index = 0; index < list.length; index += 1) {
      const event = list[index];
      const globalIndex = base + index;
      if (event.type === "initiative") {
        pushBeat(beforeBeats, globalIndex, card(event, ROLL_CARD_MS));
        continue;
      }
      if (event.type === "attack") {
        const entry = attacks.get(index);
        const anchor = base + attackAnchorIndex(list, index);
        const damage = entry.damageIndex >= 0 ? list[entry.damageIndex] : null;
        pushBeat(beforeBeats, anchor, card(event, ROLL_CARD_MS));
        for (const kind of strikeCinematicKinds(event, entry.isFinishing)) {
          pushBeat(beforeBeats, anchor, { type: "cinematic", kind, attack: event, damage });
        }
        if (entry.isFinishing) {
          pushBeat(beforeBeats, globalIndex, { type: "timeScale", value: SLOW_MOTION_SCALE });
        }
        continue;
      }
      if (event.type === "damage") {
        const ownerIndex = damageOwner.get(index);
        const owner = ownerIndex === undefined ? null : attacks.get(ownerIndex);
        pushBeat(beforeBeats, globalIndex, card(event, 0));
        if (owner !== null && owner.isFinishing) {
          pushBeat(afterBeats, globalIndex, { type: "timeScale", value: 1 });
        }
        pushBeat(afterBeats, globalIndex, {
          type: "hold",
          ms: Math.max(0, ROLL_CARD_MS - eventDuration(event)),
        });
        if (owner !== null) {
          for (const kind of damageCinematicKinds(list[ownerIndex], event)) {
            pushBeat(afterBeats, globalIndex, {
              type: "cinematic",
              kind,
              attack: list[ownerIndex],
              damage: event,
            });
          }
        }
      }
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
