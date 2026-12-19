import { isDowningEvent } from "./anim-model.js";
import { createInitiativeTracker } from "./initiative-model.js";

function initialAmmo(fighter) {
  const ammo = {};
  for (const weapon of fighter.weapons ?? []) {
    if (typeof weapon.count === "number") {
      ammo[weapon.id] = weapon.count;
    }
  }
  return ammo;
}

function disabledParts(fighter, kind) {
  return fighter.disabled.filter((entry) => entry.kind === kind).map((entry) => entry.part);
}

function copyPosition(position) {
  return Array.isArray(position) ? [...position] : null;
}

function copyMotion(motion) {
  if (motion === null) {
    return null;
  }
  return {
    from: copyPosition(motion.from),
    to: copyPosition(motion.to),
    path: motion.path.map((cell) => copyPosition(cell)),
  };
}

export function createPlayback(response) {
  const events = [...response.events];
  const specs = new Map();
  for (const fighter of response.fighters) {
    specs.set(
      fighter.id,
      new Map((fighter.weapons ?? []).map((weapon) => [weapon.id, weapon])),
    );
  }
  let index = -1;
  let pass = 1;
  let actor = null;
  let fighters = {};
  let log = [];
  const tracker = createInitiativeTracker();

  function reset() {
    fighters = {};
    for (const fighter of response.fighters) {
      fighters[fighter.id] = {
        fp: fighter.fp,
        ep: fighter.ep,
        maxFp: fighter.max_fp,
        maxEp: fighter.max_ep,
        disabled: disabledParts(fighter, "severed"),
        paralysed: disabledParts(fighter, "paralysed"),
        conscious: fighter.conscious ?? true,
        alive: fighter.alive ?? true,
        posture: fighter.posture ?? "standing",
        pos: copyPosition(fighter.position),
        facing: fighter.facing ?? null,
        inHand: fighter.in_hand ?? null,
        defending: null,
        ammo: initialAmmo(fighter),
        potions: { ...(fighter.potions ?? {}) },
        motion: null,
      };
    }
    log = [];
    pass = 1;
    actor = null;
    index = -1;
    tracker.reset();
  }

  function clearMotions() {
    for (const fighter of Object.values(fighters)) {
      fighter.motion = null;
    }
  }

  function consumeAmmo(event) {
    if (event.data.kind !== "ranged") {
      return;
    }
    const attacker = event.actor === null || event.actor === undefined ? undefined : fighters[event.actor];
    if (attacker === undefined || attacker.inHand === null) {
      return;
    }
    const weapon = specs.get(event.actor)?.get(attacker.inHand);
    if (weapon === undefined) {
      return;
    }
    const remaining = attacker.ammo[weapon.id];
    if (typeof remaining !== "number") {
      return;
    }
    const next = Math.max(0, remaining - 1);
    attacker.ammo[weapon.id] = next;
    if (next === 0) {
      attacker.inHand = null;
    }
  }

  function apply(event) {
    clearMotions();
    tracker.apply(event);
    if (event.type === "round_start") {
      pass = 1;
    } else if (event.type === "action") {
      pass = event.data.pass;
      const current = fighters[event.actor];
      if (current !== undefined && pass === 1) {
        current.defending = null;
      }
      actor = event.actor ?? null;
    } else if (event.type === "delay") {
      const current = fighters[event.actor];
      if (current !== undefined && event.data.pass === 1) {
        current.defending = null;
      }
      actor = event.actor ?? null;
    } else if (event.type === "defend") {
      const defender = fighters[event.actor];
      if (defender !== undefined) {
        defender.defending = event.data.mode;
      }
    } else if (event.type === "silent_kill") {
      const target =
        event.target === null || event.target === undefined ? undefined : fighters[event.target];
      if (target !== undefined) {
        target.alive = false;
        target.conscious = false;
        target.posture = "lying";
      }
    } else if (event.type === "move") {
      const mover = fighters[event.actor];
      if (mover !== undefined) {
        mover.pos = copyPosition(event.data.to);
        mover.facing = event.data.facing;
        mover.motion = {
          from: copyPosition(event.data.from),
          to: copyPosition(event.data.to),
          path: event.data.path.map((cell) => copyPosition(cell)),
        };
      }
    } else if (event.type === "turn") {
      const turner = fighters[event.actor];
      if (turner !== undefined) {
        turner.facing = event.data.to;
      }
    } else if (event.type === "weapon_draw") {
      const drawer = fighters[event.actor];
      if (drawer !== undefined) {
        drawer.inHand = event.data.weapon;
      }
    } else if (event.type === "attack") {
      consumeAmmo(event);
    }
    if (event.type === "damage") {
      const id = event.target ?? event.actor;
      const target = id === null || id === undefined ? undefined : fighters[id];
      if (target !== undefined) {
        target.fp = event.data.fp_after;
        target.ep = event.data.ep_after;
      }
    } else if (event.type === "potion_drink") {
      const drinker = fighters[event.actor];
      if (drinker !== undefined) {
        drinker.ep = event.data.ep_after;
        drinker.fp = event.data.fp_after;
        const cured = Array.isArray(event.data.cured) ? event.data.cured : [];
        drinker.paralysed = drinker.paralysed.filter((part) => !cured.includes(part));
        drinker.potions[event.data.tier] = event.data.remaining;
      }
    } else if (event.type === "state_change") {
      const id = event.actor ?? event.target;
      const target = id === null || id === undefined ? undefined : fighters[id];
      if (target !== undefined) {
        const state = event.data.state;
        if (state === "dead") {
          target.alive = false;
          target.conscious = false;
        } else if (isDowningEvent(event)) {
          target.conscious = false;
        }
        if (
          state === "severed" &&
          typeof event.data.part === "string" &&
          !target.disabled.includes(event.data.part)
        ) {
          target.disabled.push(event.data.part);
        }
        if (
          state === "paralysed" &&
          typeof event.data.part === "string" &&
          !target.paralysed.includes(event.data.part)
        ) {
          target.paralysed.push(event.data.part);
        }
      }
    }
    log.push(event.text ?? "");
  }

  function seek(target) {
    const bounded = Math.max(-1, Math.min(events.length - 1, target));
    reset();
    for (let step = 0; step <= bounded; step += 1) {
      apply(events[step]);
    }
    index = bounded;
  }

  function transitionTarget(event) {
    if (event?.type === "silent_kill" && typeof event.target === "string") {
      return event.target;
    }
    if (event?.type !== "state_change") {
      return null;
    }
    const id = event.actor ?? event.target;
    return typeof id === "string" ? id : null;
  }

  function pendingTransitions() {
    const ids = new Set();
    for (let step = index + 1; step < events.length; step += 1) {
      const id = transitionTarget(events[step]);
      if (id !== null) {
        ids.add(id);
      }
    }
    return ids;
  }

  function state() {
    const current = index >= 0 ? events[index] : events[0];
    const round = current === undefined ? 1 : current.round;
    const snapshot = {};
    for (const [id, fighter] of Object.entries(fighters)) {
      snapshot[id] = {
        ...fighter,
        disabled: [...fighter.disabled],
        paralysed: [...fighter.paralysed],
        pos: copyPosition(fighter.pos),
        ammo: { ...fighter.ammo },
        potions: { ...fighter.potions },
        motion: copyMotion(fighter.motion),
      };
    }
    return {
      index,
      round,
      pass,
      actor,
      fighters: snapshot,
      initiative: tracker.snapshot(fighters),
      log: [...log],
      lastEvent: index >= 0 ? events[index] : null,
      previousEvent: index > 0 ? events[index - 1] : null,
      nextEvent: index >= 0 && index < events.length - 1 ? events[index + 1] : null,
    };
  }

  function step() {
    if (index >= events.length - 1) {
      return false;
    }
    index += 1;
    apply(events[index]);
    return true;
  }

  function stepBack() {
    if (index < 0) {
      return false;
    }
    seek(index - 1);
    return true;
  }

  function done() {
    return index >= events.length - 1;
  }

  function append(newEvents) {
    events.push(...newEvents);
  }

  reset();

  return { state, step, stepBack, seek, done, append, pendingTransitions };
}
