export function createPlayback(response) {
  const events = response.events;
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
      };
    }
    log = [];
    index = -1;
  }

  function apply(event) {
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
      snapshot[id] = { ...fighter, disabled: [...fighter.disabled], paralysed: [...fighter.paralysed] };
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
