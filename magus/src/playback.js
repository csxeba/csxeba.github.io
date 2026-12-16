function initialAmmo(fighter) {
  const ammo = {};
  for (const weapon of fighter.weapons ?? []) {
    if (typeof weapon.count === "number") {
      ammo[weapon.id] = weapon.count;
    }
  }
  return ammo;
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
  const events = response.events;
  const specs = new Map();
  for (const fighter of response.fighters) {
    specs.set(
      fighter.id,
      new Map((fighter.weapons ?? []).map((weapon) => [weapon.id, weapon])),
    );
  }
  let index = -1;
  let fighters = {};
  let log = [];

  function reset() {
    fighters = {};
    for (const fighter of response.fighters) {
      fighters[fighter.id] = {
        fp: fighter.max_fp,
        ep: fighter.max_ep,
        maxFp: fighter.max_fp,
        maxEp: fighter.max_ep,
        conscious: true,
        alive: true,
        disabled: [],
        paralysed: [],
        pos: copyPosition(fighter.position),
        facing: fighter.facing ?? null,
        inHand: fighter.in_hand ?? null,
        ammo: initialAmmo(fighter),
        motion: null,
      };
    }
    log = [];
    index = -1;
  }

  function clearMotions() {
    for (const fighter of Object.values(fighters)) {
      fighter.motion = null;
    }
  }

  function consumeAmmo(event) {
    const attacker = event.actor === null || event.actor === undefined ? undefined : fighters[event.actor];
    if (attacker === undefined || attacker.inHand === null) {
      return;
    }
    const weapon = specs.get(event.actor)?.get(attacker.inHand);
    if (weapon?.kind === "thrown" && event.data.kind === "ranged") {
      const remaining = attacker.ammo[weapon.id];
      if (typeof remaining === "number") {
        attacker.ammo[weapon.id] = Math.max(0, remaining - 1);
      }
    }
  }

  function apply(event) {
    clearMotions();
    if (event.type === "move") {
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
    } else if (event.type === "state_change") {
      const id = event.actor ?? event.target;
      const target = id === null || id === undefined ? undefined : fighters[id];
      if (target !== undefined) {
        const state = event.data.state;
        if (state === "dead") {
          target.alive = false;
          target.conscious = false;
        } else if (state === "unconscious") {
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

  function upcomingAttacks(round) {
    const upcoming = [];
    for (let position = index + 1; position < events.length; position += 1) {
      const event = events[position];
      if (event.round !== round) {
        break;
      }
      if (event.type === "attack") {
        upcoming.push({ segment: event.segment, actor: event.actor });
      }
    }
    return upcoming;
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
        motion: copyMotion(fighter.motion),
      };
    }
    return {
      index,
      round,
      segment: current === undefined ? 0 : current.segment,
      fighters: snapshot,
      log: [...log],
      lastEvent: index >= 0 ? events[index] : null,
      upcoming: upcomingAttacks(round),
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

  reset();

  return { state, step, stepBack, seek, done };
}
