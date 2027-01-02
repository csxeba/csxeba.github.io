import { intervenerBanner } from "./intervener-model.js";
import { eventDuration } from "./anim-model.js";

const HERO_SIDE = "hosok";
export const SIEGE_ALLY_SPEED = 0.4;
export const SIEGE_WAVE_SPEED = 0.5;
export const WAVE_BANNER_MS = 4200;

const GOAL_LABELS = {
  defeat_all: "Győzzétek le az összes ellenfelet",
  survive: "Tartsátok ki a megadott körig",
  reach: "Érjétek el a megjelölt mezőt",
  use: "Használjátok a megjelölt tárgyat",
};

export function goalLabel(goal) {
  if (typeof goal?.label === "string" && goal.label !== "") {
    return goal.label;
  }
  return GOAL_LABELS[goal?.kind] ?? "Teljesítsétek a küldetést";
}

function isOrdinaryFight(goals) {
  return (
    Array.isArray(goals) &&
    goals.length === 1 &&
    goals[0]?.kind === "defeat_all" &&
    goalLabel(goals[0]) === GOAL_LABELS.defeat_all
  );
}

function goalProgress(goal) {
  const progress = goal?.progress;
  if (progress === null || typeof progress !== "object") {
    return null;
  }
  if (!Number.isInteger(progress.done) || !Number.isInteger(progress.total) || progress.total < 1) {
    return null;
  }
  return {
    done: Math.max(0, Math.min(progress.total, progress.done)),
    total: progress.total,
  };
}

export function leverActionLabel(options, cell, goals) {
  const option = (options?.levers ?? []).find(
    (candidate) => candidate.pos[0] === cell[0] && candidate.pos[1] === cell[1],
  );
  if (option === undefined) {
    return "Kar meghúzása";
  }
  const goal = (Array.isArray(goals) ? goals : []).find(
    (entry) => entry?.kind === "use" && entry?.target === option.lever,
  );
  const progress = goalProgress(goal);
  if (progress === null) {
    return "Kar meghúzása";
  }
  return `Dolgozás rajta (${progress.done}/${progress.total})`;
}

export function goalRows(goals) {
  const rows = [];
  if (isOrdinaryFight(goals)) {
    return rows;
  }
  for (const goal of Array.isArray(goals) ? goals : []) {
    if (goal === null || typeof goal !== "object") {
      continue;
    }
    const progress = goalProgress(goal);
    const baseLabel = goalLabel(goal);
    const label =
      progress === null ? baseLabel : `${baseLabel} (${progress.done}/${progress.total})`;
    const roundsLeft = Number.isInteger(goal.rounds_left) ? Math.max(0, goal.rounds_left) : null;
    const detail =
      goal.kind === "survive" && roundsLeft !== null
        ? roundsLeft === 1
          ? "1 kör van hátra"
          : `${roundsLeft} kör van hátra`
        : null;
    rows.push({ kind: goal.kind ?? "", label, roundsLeft, detail });
  }
  return rows;
}

function validCells(cells) {
  if (!Array.isArray(cells)) {
    return [];
  }
  return cells
    .filter((cell) => Array.isArray(cell) && cell.length === 2)
    .map((cell) => [cell[0], cell[1]]);
}

export function goalCells(goals) {
  const cells = [];
  for (const goal of Array.isArray(goals) ? goals : []) {
    if (goal?.kind === "reach" || goal?.kind === "use") {
      cells.push(...validCells(goal.cells));
    }
  }
  return cells;
}

export function waveCells(waves) {
  const cells = [];
  for (const wave of Array.isArray(waves) ? waves : []) {
    cells.push(...validCells(wave?.cells));
  }
  return cells;
}

export function waveMembers(waves) {
  const members = [];
  for (const wave of Array.isArray(waves) ? waves : []) {
    if (Array.isArray(wave?.members)) {
      for (const member of wave.members) {
        if (typeof member === "string" && member !== "") {
          members.push(member);
        }
      }
    }
  }
  return members;
}

function memberIds(event) {
  const data = event?.data ?? {};
  if (Array.isArray(data.members)) {
    return data.members.filter((id) => typeof id === "string" && id !== "");
  }
  return [];
}

function memberNames(event, nameOf) {
  const names = [];
  for (const id of memberIds(event)) {
    const name = typeof nameOf === "function" ? nameOf(id) : null;
    if (typeof name === "string" && name !== "" && name !== id) {
      names.push(name);
    }
  }
  return names;
}

function joinNames(names) {
  if (names.length <= 1) {
    return names[0] ?? "";
  }
  return `${names.slice(0, -1).join(", ")} és ${names[names.length - 1]}`;
}

export function waveEventBanner(event, { nameOf = null, playerSide = null } = {}) {
  if (event?.type === "aid_warning" || event?.type === "aid") {
    const data = event.data ?? {};
    const allied = playerSide !== null && data.side === playerSide;
    return {
      kind: event.type === "aid_warning" ? "warning" : "arrival",
      tone: allied ? "ally" : "enemy",
      title: event.type === "aid_warning" ? "Közelgő segítség" : "Segítség érkezett",
      text:
        typeof data.message === "string" && data.message !== ""
          ? data.message
          : event.type === "aid_warning"
            ? "Közelgő segítség."
            : "Segítség érkezik.",
      cells: [],
      durationMs: WAVE_BANNER_MS,
    };
  }
  if (event?.type !== "wave_warning" && event?.type !== "wave_arrival") {
    return intervenerBanner(event);
  }
  const data = event.data ?? {};
  const label = typeof data.label === "string" && data.label !== "" ? data.label : null;
  const names = memberNames(event, nameOf);
  const cells = validCells(data.cells);
  if (event.type === "wave_warning") {
    const named = names.length > 0 ? `Közelednek: ${joinNames(names)}.` : null;
    return {
      kind: "warning",
      title: "Hullám közeledik",
      text: label ?? named ?? "Hullám közeledik.",
      cells,
      durationMs: WAVE_BANNER_MS,
    };
  }
  const allied = playerSide !== null && data.side === playerSide;
  const named =
    names.length > 0
      ? `${joinNames(names)} ${names.length === 1 ? "megérkezett" : "megérkeztek"}.`
      : null;
  return {
    kind: "arrival",
    tone: allied ? "ally" : "enemy",
    title: allied ? "Szövetséges erősítés" : "Új hullám érkezett",
    text: named ?? label ?? (allied ? "Az erősítés megérkezett." : "Az ellenfél megérkezett."),
    cells,
    durationMs: WAVE_BANNER_MS,
  };
}

export function absentFighterIds(state) {
  return Object.entries(state?.fighters ?? {})
    .filter(([, fighter]) => fighter.absent === true)
    .map(([id]) => id);
}

export function pendingWaves(announced, playback, index) {
  const waves = new Map();
  for (const wave of Array.isArray(announced) ? announced : []) {
    waves.set(wave.id, wave);
  }
  for (let at = 0; at <= index; at += 1) {
    const event = playback?.eventAt?.(at);
    if (event?.type === "wave_warning") {
      waves.set(event.data.wave, { ...event.data, id: event.data.wave });
    } else if (event?.type === "wave_arrival") {
      waves.delete(event.data.wave);
    }
  }
  return [...waves.values()];
}

export function goalsAtRound(goals, round) {
  return (Array.isArray(goals) ? goals : []).map((goal) =>
    goal?.kind === "survive" && Number.isInteger(goal.rounds) && Number.isInteger(round)
      ? { ...goal, rounds_left: Math.max(0, goal.rounds - round + 1) }
      : goal,
  );
}

export function createSiegeSpeed() {
  const allyIds = new Set();
  const waveMemberIds = new Set();
  const heroIds = new Set();

  function addFighters(fighters) {
    for (const fighter of Array.isArray(fighters) ? fighters : []) {
      if (fighter?.intervener === true) {
        continue;
      }
      if (fighter?.ally === true && typeof fighter.id === "string") {
        allyIds.add(fighter.id);
      } else if (typeof fighter?.id === "string" && fighter.side === HERO_SIDE) {
        heroIds.add(fighter.id);
      }
    }
  }

  function addWaves(waves) {
    for (const id of waveMembers(waves)) {
      waveMemberIds.add(id);
    }
  }

  function addEvents(events) {
    for (const event of Array.isArray(events) ? events : []) {
      if (event?.type === "wave_arrival") {
        for (const id of memberIds(event)) {
          waveMemberIds.add(id);
        }
      }
    }
  }

  function setFighters(fighters, waves = []) {
    addFighters(fighters);
    addWaves(waves);
  }

  function multiplier(event) {
    const actor = typeof event?.actor === "string" ? event.actor : null;
    if (actor === null) {
      return 1;
    }
    if (allyIds.has(actor)) {
      return SIEGE_ALLY_SPEED;
    }
    if (waveMemberIds.has(actor)) {
      return SIEGE_WAVE_SPEED;
    }
    return 1;
  }

  function durationOf(event) {
    const base = eventDuration(event);
    return base * multiplier(event);
  }

  function isBackground(descriptor, wear = null) {
    const { actorId = null, targetId = null } = descriptor ?? {};
    if (typeof wear?.actor === "string") {
      return allyIds.size > 0 && !heroIds.has(wear.actor);
    }
    const pair = [actorId, targetId];
    return (
      actorId !== null &&
      targetId !== null &&
      pair.some((id) => allyIds.has(id)) &&
      !pair.some((id) => heroIds.has(id))
    );
  }

  function plannedDuration(events) {
    let total = 0;
    for (const event of Array.isArray(events) ? events : []) {
      total += durationOf(event);
    }
    return total;
  }

  return {
    setFighters,
    addFighters,
    addWaves,
    addEvents,
    multiplier,
    durationOf,
    isBackground,
    plannedDuration,
  };
}
