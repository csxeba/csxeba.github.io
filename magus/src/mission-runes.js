import {
  activeRuneEntries,
  applyRuneEvents,
  createRuneState,
  expireRunes,
  restoreRuneState,
} from "./runes-model.js";

export function createMissionRunes(clockNow) {
  let state = createRuneState();
  let followed = -1;

  function reset() {
    state = createRuneState();
    followed = -1;
  }

  function restore(fighters) {
    const restored = restoreRuneState(fighters);
    if (Object.keys(restored.casts).length > 0) {
      state = restored;
    }
  }

  function enter(fighters, sceneChanged) {
    if (sceneChanged) {
      reset();
    }
    restore(fighters);
  }

  function enterCombat(fighters) {
    reset();
    restore(fighters);
  }

  function apply(events) {
    state = applyRuneEvents(state, events, clockNow());
  }

  function follow(playback, index) {
    if (index < followed) {
      reset();
    }
    while (followed < index) {
      followed += 1;
      apply([playback.eventAt(followed)]);
    }
    return activeRuneEntries(state, clockNow());
  }

  function exploring() {
    state = expireRunes(state, clockNow());
    return activeRuneEntries(state, clockNow());
  }

  return { reset, enter, enterCombat, apply, follow, exploring };
}
