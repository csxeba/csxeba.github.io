const SHARED_PREFIX_LENGTH = 8;
const NAME_HEAD_LENGTH = 6;
const NAME_TAIL_LENGTH = 6;

function shortenSharedName(name) {
  const tailLength = Math.min(NAME_TAIL_LENGTH, name.length - SHARED_PREFIX_LENGTH);
  return `${name.slice(0, NAME_HEAD_LENGTH)}…${name.slice(-tailLength)}`;
}

export function initiativeDisplayNames(names) {
  const list = Array.isArray(names)
    ? names.map((name) => (typeof name === "string" ? name : ""))
    : [];
  const counts = new Map();
  for (const name of list) {
    if (name.length > SHARED_PREFIX_LENGTH) {
      const prefix = name.slice(0, SHARED_PREFIX_LENGTH);
      counts.set(prefix, (counts.get(prefix) ?? 0) + 1);
    }
  }
  return list.map((name) => {
    if (name.length <= SHARED_PREFIX_LENGTH) {
      return name;
    }
    const prefix = name.slice(0, SHARED_PREFIX_LENGTH);
    return (counts.get(prefix) ?? 0) > 1 ? shortenSharedName(name) : name;
  });
}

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
  const totals = data.totals ?? {};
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
    entries.push({
      id,
      delayed: delayedSet.has(id),
      status,
      total: Number.isFinite(totals[id]) ? totals[id] : null,
    });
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
  let totals = {};

  function clearRound(nextRound) {
    round = Number.isInteger(nextRound) ? nextRound : round;
    pass = 1;
    delayed = [];
    actedByPass = new Map();
    passOneCosts = new Map();
    currentActor = null;
    totals = {};
  }

  function reset() {
    round = 1;
    pass = 1;
    order = [];
    delayed = [];
    actedByPass = new Map();
    passOneCosts = new Map();
    currentActor = null;
    totals = {};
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
      const rolls =
        event.data !== null &&
        event.data !== undefined &&
        event.data.rolls !== null &&
        typeof event.data.rolls === "object"
          ? event.data.rolls
          : {};
      for (const [id, entry] of Object.entries(rolls)) {
        if (entry !== null && typeof entry === "object" && Number.isFinite(entry.total)) {
          totals[id] = entry.total;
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
      totals: { ...totals },
    };
    data.entries = initiativeEntries(data, override);
    return data;
  }

  return { apply, reset, snapshot };
}
