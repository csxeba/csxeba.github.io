import { createCombatLog } from "./combat-log-model.js";
import { namesFromFighters, weaponsFromFighters } from "./log-context.js";

function sceneNames(scene) {
  const names = new Map();
  if (scene === null || scene === undefined || typeof scene !== "object") {
    return names;
  }
  for (const group of [scene.doors, scene.objects]) {
    if (!Array.isArray(group)) {
      continue;
    }
    for (const entry of group) {
      if (typeof entry?.id === "string" && typeof entry.name === "string" && entry.name !== "") {
        names.set(entry.id, entry.name);
      }
    }
  }
  return names;
}

export function createMissionLog(fighters = [], hidden = null, scene = null) {
  const list = Array.isArray(fighters) ? fighters : [];
  return createCombatLog({
    names: namesFromFighters(list, sceneNames(scene)),
    weapons: weaponsFromFighters(list),
    fighters: list,
    hidden,
  });
}

export function syncMissionLog(model, fighters, hidden, scene = null) {
  if (model === null || model === undefined) {
    return;
  }
  const list = Array.isArray(fighters) ? fighters : [];
  model.setContext({
    names: namesFromFighters(list, sceneNames(scene)),
    weapons: weaponsFromFighters(list),
    fighters: list,
    ...(hidden !== undefined ? { hidden } : {}),
  });
}

export function revealCombatLog(model, playback, seen, { fighters = [], hidden = null } = {}) {
  if (model === null || playback === null || playback === undefined) {
    return seen;
  }
  const applied = playback.state().index;
  if (applied < seen) {
    return seen;
  }
  syncMissionLog(model, fighters, hidden);
  for (let index = seen; index <= applied; index += 1) {
    const event = playback.eventAt(index);
    if (event !== null) {
      model.appendEvent(event);
    }
  }
  return applied + 1;
}

export function appendExploreLogEvents(model, events, fighters = [], hidden = null, scene = null) {
  if (model === null || !Array.isArray(events) || events.length === 0) {
    return false;
  }
  syncMissionLog(model, fighters, hidden, scene);
  return model.appendEvents(events);
}
