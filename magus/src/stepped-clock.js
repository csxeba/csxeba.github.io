const STEPPED_TWEEN_MS = 220;

export function createSteppedClock(clockNow) {
  let stepped = false;
  let from = null;
  let target = null;
  let startedAt = null;

  function reset() {
    stepped = false;
    from = null;
    target = null;
    startedAt = null;
  }

  function receive(message) {
    stepped = message?.stepped_clock === true;
    if (!stepped) {
      from = null;
      target = null;
      startedAt = null;
    }
  }

  function now(latestState) {
    if (!stepped || latestState === null || latestState === undefined) {
      return null;
    }
    const end = Number.isFinite(latestState.now_ms) ? latestState.now_ms : 0;
    if (from === null || target === null || startedAt === null) {
      return end;
    }
    const progress = Math.min(
      1,
      Math.max(0, (clockNow() - startedAt) / STEPPED_TWEEN_MS),
    );
    return Math.min(end, from + (target - from) * progress);
  }

  function sync(latestState, previousDisplay, previousSceneId, wasCombat) {
    if (!stepped) {
      return;
    }
    const end = Number.isFinite(latestState?.now_ms) ? latestState.now_ms : 0;
    const sceneChanged = (latestState?.scene?.id ?? null) !== previousSceneId;
    if (previousDisplay === null || wasCombat || sceneChanged || end < previousDisplay) {
      from = end;
      target = end;
      startedAt = clockNow();
      return;
    }
    if (target !== end) {
      from = previousDisplay;
      target = end;
      startedAt = clockNow();
    }
  }

  return { reset, receive, now, sync };
}
