import { DOWNING_STAGGER_MS, isDowningBeforeDeath, isMovementBridge } from "./anim-model.js";

export function createPacer({ playback, durationOf, bridge = true }) {
  let start = 0;
  let finished = false;
  let pending = true;
  let lastIndex = -1;
  let paused = null;

  function durationOfEvent(event, state, factor) {
    if (event === null || event === undefined) {
      return 0;
    }
    if (
      bridge &&
      event.type !== "move" &&
      isMovementBridge(event, state.previousEvent, state.nextEvent)
    ) {
      return 0;
    }
    if (isDowningBeforeDeath(event, state.nextEvent)) {
      return DOWNING_STAGGER_MS * factor;
    }
    return durationOf(event) * factor;
  }

  function reset(now) {
    const index = playback.state().index;
    pending = index < 0 || (finished && index === lastIndex);
    start = now;
    lastIndex = index;
    finished = false;
    paused = null;
  }

  function pause(now) {
    if (paused !== null || finished || pending || playback.state().index !== lastIndex) {
      return;
    }
    paused = { elapsed: now - start, index: lastIndex };
  }

  function resume(now) {
    if (paused !== null && playback.state().index === paused.index) {
      start = now - paused.elapsed;
      paused = null;
      return;
    }
    reset(now);
  }

  function clearPause() {
    paused = null;
  }

  function pausedTween(factor) {
    if (paused === null) {
      return null;
    }
    const state = playback.state();
    if (state.index !== paused.index || state.lastEvent === null) {
      return null;
    }
    const duration = durationOfEvent(state.lastEvent, state, factor);
    if (duration <= 0) {
      return 1;
    }
    return Math.max(0, Math.min(1, paused.elapsed / duration));
  }

  function isFinished() {
    return finished && playback.done();
  }

  function retime(now, oldFactor, newFactor) {
    if (oldFactor === newFactor || oldFactor <= 0 || newFactor <= 0) {
      return;
    }
    if (paused !== null) {
      paused.elapsed = (paused.elapsed * newFactor) / oldFactor;
      return;
    }
    if (pending || finished) {
      return;
    }
    start = now - ((now - start) * newFactor) / oldFactor;
  }

  function advance(now, factor) {
    if (finished) {
      if (playback.done()) {
        return 1;
      }
      finished = false;
      if (playback.step()) {
        lastIndex = playback.state().index;
      }
      start = now;
      pending = false;
    }
    if (pending) {
      pending = false;
      if (playback.step()) {
        lastIndex = playback.state().index;
      }
    }
    for (;;) {
      const state = playback.state();
      const event = state.lastEvent;
      const duration = durationOfEvent(event, state, factor);
      if (duration <= 0) {
        if (!playback.step()) {
          finished = true;
          return 1;
        }
        lastIndex = playback.state().index;
        continue;
      }
      const elapsed = now - start;
      if (elapsed >= duration) {
        start += duration;
        if (!playback.step()) {
          finished = true;
          return 1;
        }
        lastIndex = playback.state().index;
        continue;
      }
      return Math.max(0, Math.min(1, elapsed / duration));
    }
  }

  return { reset, advance, pause, resume, retime, clearPause, pausedTween, isFinished };
}
