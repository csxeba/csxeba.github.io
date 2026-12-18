export function initiativeEntries(snapshot, override = null) {
  const data = snapshot ?? {};
  const entries = [];
  const ids = Array.isArray(data.order) ? data.order : [];
  if (ids.length === 0) {
    return entries;
  }
  const viewPass = Number.isInteger(override?.pass)
    ? override.pass
    : Number.isInteger(data.pass)
      ? data.pass
      : 1;
  const viewActor =
    typeof override?.actor === "string"
      ? override.actor
      : typeof data.currentActor === "string"
        ? data.currentActor
        : null;
  const delayedSet = new Set(Array.isArray(data.delayed) ? data.delayed : []);
  const facts = data.fighters ?? {};
  const currentIndex = viewActor === null ? -1 : ids.indexOf(viewActor);
  for (const [index, id] of ids.entries()) {
    const fact = facts[id] ?? {};
    let status = "upcoming";
    if (fact.incapacitated === true) {
      status = "done";
    } else if (id === viewActor) {
      status = "current";
    } else if (Array.isArray(fact.acted) && fact.acted.includes(viewPass)) {
      status = "done";
    } else if (
      viewPass === 2 &&
      ((fact.passOneCost ?? 0) >= 2 || (currentIndex >= 0 && index < currentIndex))
    ) {
      status = "done";
    }
    entries.push({ id, delayed: delayedSet.has(id), status });
  }
  return entries;
}

export function createInitiativeTracker() {
  let round = 1;
  let pass = 1;
  let order = [];
  let delayed = [];
  let actedByPass = new Map();
  let passOneCosts = new Map();
  let currentActor = null;

  function clearRound(nextRound) {
    round = Number.isInteger(nextRound) ? nextRound : round;
    pass = 1;
    delayed = [];
    actedByPass = new Map();
    passOneCosts = new Map();
    currentActor = null;
  }

  function reset() {
    round = 1;
    pass = 1;
    order = [];
    delayed = [];
    actedByPass = new Map();
    passOneCosts = new Map();
    currentActor = null;
  }

  function apply(event) {
    if (event === null || event === undefined) {
      return;
    }
    if (event.type === "round_start") {
      clearRound(event.round);
      order = [];
      return;
    }
    if (event.type === "initiative") {
      clearRound(event.round);
      order = [];
      const groups = Array.isArray(event.data?.groups) ? event.data.groups : [];
      for (const group of groups) {
        if (!Array.isArray(group)) {
          continue;
        }
        for (const id of group) {
          if (typeof id === "string" && !order.includes(id)) {
            order.push(id);
          }
        }
      }
      return;
    }
    if (event.type === "action") {
      if (Number.isInteger(event.round)) {
        round = event.round;
      }
      const actionPass = Number.isInteger(event.data?.pass) ? event.data.pass : pass;
      pass = actionPass;
      const actor = typeof event.actor === "string" ? event.actor : null;
      if (actor === null) {
        return;
      }
      if (!actedByPass.has(actionPass)) {
        actedByPass.set(actionPass, new Set());
      }
      actedByPass.get(actionPass).add(actor);
      if (actionPass === 1) {
        const cost = Number.isInteger(event.data?.cost) ? event.data.cost : 1;
        passOneCosts.set(actor, (passOneCosts.get(actor) ?? 0) + cost);
      }
      currentActor = actor;
      return;
    }
    if (event.type === "delay") {
      if (Number.isInteger(event.round)) {
        round = event.round;
      }
      const actor = typeof event.actor === "string" ? event.actor : null;
      if (actor !== null && !delayed.includes(actor)) {
        delayed.unshift(actor);
      }
      currentActor = null;
    }
  }

  function snapshot(fighters = {}, override = null) {
    const delayedIds = delayed.filter((id) => order.includes(id));
    const delayedSet = new Set(delayedIds);
    const ids = order.filter((id) => !delayedSet.has(id));
    for (const id of delayedIds) {
      ids.push(id);
    }
    const fighterFacts = {};
    for (const id of order) {
      const fighter = fighters?.[id];
      const acted = [];
      for (const [passNo, set] of actedByPass) {
        if (set.has(id)) {
          acted.push(passNo);
        }
      }
      acted.sort((left, right) => left - right);
      fighterFacts[id] = {
        incapacitated:
          fighter !== undefined && (fighter.alive === false || fighter.conscious === false),
        acted,
        passOneCost: passOneCosts.get(id) ?? 0,
      };
    }
    const data = {
      round,
      pass: Number.isInteger(override?.pass) ? override.pass : pass,
      currentActor,
      order: ids,
      delayed: delayedIds,
      fighters: fighterFacts,
    };
    data.entries = initiativeEntries(data, override);
    return data;
  }

  return { apply, reset, snapshot };
}
