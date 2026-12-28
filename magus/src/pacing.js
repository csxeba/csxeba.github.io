import {
  DOWNING_STAGGER_MS,
  isDowningBeforeDeath,
  isDowningEvent,
  isMovementBridge,
} from "./anim-model.js";

function isThenable(value) {
  return value !== null && value !== undefined && typeof value.then === "function";
}

export function createPacer({
  playback,
  durationOf,
  bridge = true,
  beats = null,
  onBeat = () => null,
}) {
  let start = 0;
  let finished = false;
  let pending = true;
  let lastIndex = -1;
  let paused = null;

  let phase = "before";
  let phaseIndex = 0;
  let queue = [];
  let queueLoaded = false;
  let active = null;
  let token = 0;
  let allowReplay = false;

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
    const targetId =
      event.type === "silent_kill"
        ? event.target
        : event.type === "state_change"
          ? (event.actor ?? event.target)
          : null;
    const target = typeof targetId === "string" ? state.fighters?.[targetId] : undefined;
    const downing =
      event.type === "silent_kill" ||
      (event.type === "state_change" &&
        (event.data.state === "dead" || isDowningEvent(event)));
    if (downing && target?.wasDown === true) {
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
    token += 1;
    active = null;
    queue = [];
    queueLoaded = false;
    if (pending) {
      phase = "before";
      phaseIndex = index + 1;
      allowReplay = index >= 0;
    } else {
      phase = "event";
      allowReplay = false;
    }
  }

  function resetBefore(now) {
    const index = playback.state().index;
    pending = true;
    finished = false;
    start = now;
    lastIndex = index;
    paused = null;
    token += 1;
    active = null;
    queue = [];
    queueLoaded = false;
    phase = "before";
    phaseIndex = index + 1;
    allowReplay = false;
  }

  function pause(now) {
    if (paused !== null || finished || pending || playback.state().index !== lastIndex) {
      return;
    }
    if (active !== null) {
      if (active.waiting) {
        paused = { kind: "cinematic", index: lastIndex };
        return;
      }
      paused = {
        kind: "beat",
        index: lastIndex,
        beat: active.beat,
        elapsed: now - start,
      };
      return;
    }
    paused = { kind: "event", index: lastIndex, elapsed: now - start };
  }

  function resume(now) {
    if (paused !== null && playback.state().index === paused.index) {
      if (paused.kind !== "cinematic") {
        start = now - paused.elapsed;
      }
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
    if (paused.kind === "cinematic") {
      return 1;
    }
    if (paused.kind === "beat") {
      return 1;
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
      if (paused.kind !== "cinematic") {
        paused.elapsed = (paused.elapsed * newFactor) / oldFactor;
      }
      return;
    }
    if (pending || finished) {
      return;
    }
    if (active !== null && active.waiting) {
      return;
    }
    start = now - ((now - start) * newFactor) / oldFactor;
  }

  function startBeat(beat, factor, now) {
    const result = onBeat(beat, factor);
    if (beat.type === "cinematic") {
      if (isThenable(result)) {
        const entry = { waiting: true, settled: false, token };
        active = entry;
        const tag = token;
        result.then(
          () => {
            if (tag === token && active === entry) {
              entry.settled = true;
            }
          },
          () => {
            if (tag === token && active === entry) {
              entry.settled = true;
            }
          },
        );
        return;
      }
      start = now;
      active = null;
      return;
    }
    if (beat.type === "card" || beat.type === "hold") {
      if ((beat.ms ?? 0) * factor <= 0) {
        active = null;
        return;
      }
      active = { waiting: false, beat };
      return;
    }
    active = null;
  }

  function advance(now, factor) {
    if (paused !== null && paused.kind !== "event") {
      return 1;
    }
    if (finished) {
      if (playback.done()) {
        return 1;
      }
      finished = false;
      start = now;
      pending = false;
      phase = "before";
      phaseIndex = playback.state().index + 1;
      queue = [];
      queueLoaded = false;
      active = null;
      allowReplay = false;
    }
    if (pending) {
      pending = false;
    }
    for (;;) {
      if (phase === "before" || phase === "after") {
        if (active === null) {
          if (!queueLoaded) {
            queueLoaded = true;
            if (phase === "before") {
              queue =
                beats !== null && !playback.done()
                  ? [...(beats.before(phaseIndex) ?? [])]
                  : [];
            } else {
              queue = beats !== null ? [...(beats.after(phaseIndex) ?? [])] : [];
            }
          }
          if (queue.length === 0) {
            if (phase === "before") {
              if (playback.step()) {
                lastIndex = playback.state().index;
                phase = "event";
                queueLoaded = false;
                allowReplay = false;
                continue;
              }
              if (allowReplay) {
                allowReplay = false;
                phase = "event";
                queueLoaded = false;
                continue;
              }
              finished = true;
              return 1;
            }
            phase = "before";
            phaseIndex = lastIndex + 1;
            queue = [];
            queueLoaded = false;
            active = null;
            allowReplay = false;
            continue;
          }
          const beat = queue.shift();
          startBeat(beat, factor, now);
          continue;
        }
        if (active.waiting) {
          if (!active.settled || paused !== null) {
            return 1;
          }
          active = null;
          start = now;
          continue;
        }
        const duration = (active.beat.ms ?? 0) * factor;
        if (duration <= 0) {
          active = null;
          continue;
        }
        const elapsed = now - start;
        if (elapsed >= duration) {
          start += duration;
          active = null;
          continue;
        }
        return 1;
      }
      const state = playback.state();
      const event = state.lastEvent;
      const duration = durationOfEvent(event, state, factor);
      if (duration <= 0) {
        phase = "after";
        phaseIndex = lastIndex;
        queue = [];
        queueLoaded = false;
        active = null;
        continue;
      }
      const elapsed = now - start;
      if (elapsed < duration) {
        return Math.max(0, Math.min(1, elapsed / duration));
      }
      start += duration;
      phase = "after";
      phaseIndex = lastIndex;
      queue = [];
      queueLoaded = false;
      active = null;
    }
  }

  return { reset, resetBefore, advance, pause, resume, retime, clearPause, pausedTween, isFinished };
}
