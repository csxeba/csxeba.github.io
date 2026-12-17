export const LONG_PRESS_MS = 450;
export const MOVE_SLOP_PX = 10;
export const SYNTHETIC_CLICK_GUARD_MS = 600;

export function shouldIgnoreSyntheticClick(
  lastTouchTime,
  now,
  windowMs = SYNTHETIC_CLICK_GUARD_MS,
) {
  if (!Number.isFinite(lastTouchTime) || lastTouchTime <= 0) {
    return false;
  }
  if (!Number.isFinite(now) || !Number.isFinite(windowMs) || windowMs <= 0) {
    return false;
  }
  const elapsed = now - lastTouchTime;
  return elapsed >= 0 && elapsed < windowMs;
}

function measurePinch(pointers) {
  const [first, second] = pointers.values();
  return {
    midX: (first.x + second.x) / 2,
    midY: (first.y + second.y) / 2,
    dist: Math.hypot(second.x - first.x, second.y - first.y),
  };
}

export function createTouchInputState({
  longPressMs = LONG_PRESS_MS,
  moveSlopPx = MOVE_SLOP_PX,
} = {}) {
  void longPressMs;
  const slop = Number.isFinite(moveSlopPx) && moveSlopPx >= 0 ? moveSlopPx : MOVE_SLOP_PX;
  const pointers = new Map();
  let mode = "idle";
  let prevPinch = null;

  function settleRemainingPointers() {
    if (pointers.size === 1) {
      if (mode === "pinching") {
        mode = "suppressed";
      }
      prevPinch = null;
      return;
    }
    if (mode === "pinching") {
      prevPinch = measurePinch(pointers);
    }
  }

  function pointerDown(id, x, y) {
    const hadId = pointers.has(id);
    pointers.set(id, { startX: x, startY: y, x, y });
    if (pointers.size === 1 && !hadId && mode === "idle") {
      mode = "holding";
      prevPinch = null;
      return { type: "hold-start", x, y };
    }
    if (pointers.size === 2 && !hadId) {
      mode = "pinching";
      prevPinch = measurePinch(pointers);
      return { type: "pinch-start" };
    }
    return { type: "none" };
  }

  function pointerMove(id, x, y) {
    const pointer = pointers.get(id);
    if (!pointer) {
      return { type: "none" };
    }
    const prevX = pointer.x;
    const prevY = pointer.y;
    pointer.x = x;
    pointer.y = y;

    if (mode === "holding") {
      if (Math.hypot(x - pointer.startX, y - pointer.startY) <= slop) {
        return { type: "none" };
      }
      mode = "panning";
      return {
        type: "pan",
        dx: x - prevX,
        dy: y - prevY,
        cancelHold: true,
      };
    }

    if (mode === "panning") {
      return {
        type: "pan",
        dx: x - prevX,
        dy: y - prevY,
        cancelHold: false,
      };
    }

    if (mode === "pinching") {
      if (pointers.size < 2 || !prevPinch) {
        return { type: "none" };
      }
      const nextPinch = measurePinch(pointers);
      const dx = nextPinch.midX - prevPinch.midX;
      const dy = nextPinch.midY - prevPinch.midY;
      const scale = prevPinch.dist > 0 && nextPinch.dist > 0 ? nextPinch.dist / prevPinch.dist : 1;
      prevPinch = nextPinch;
      return { type: "pinch", scale, dx, dy };
    }

    return { type: "none" };
  }

  function fireLongPress() {
    if (mode !== "holding" || pointers.size !== 1) {
      return { type: "none" };
    }
    const [pointer] = pointers.values();
    mode = "suppressed";
    return { type: "long-press", x: pointer.x, y: pointer.y };
  }

  function pointerUp(id, x, y) {
    const pointer = pointers.get(id);
    if (!pointer) {
      return { type: "none" };
    }
    pointers.delete(id);
    if (pointers.size > 0) {
      settleRemainingPointers();
      return { type: "none" };
    }
    const prevMode = mode;
    mode = "idle";
    prevPinch = null;
    if (prevMode === "holding") {
      const upX = Number.isFinite(x) ? x : pointer.x;
      const upY = Number.isFinite(y) ? y : pointer.y;
      if (Math.hypot(upX - pointer.startX, upY - pointer.startY) > slop) {
        return { type: "hold-cancel" };
      }
      return { type: "tap", x: upX, y: upY };
    }
    return { type: "none" };
  }

  function pointerCancel(id) {
    if (!pointers.has(id)) {
      return { type: "none" };
    }
    pointers.delete(id);
    if (pointers.size > 0) {
      settleRemainingPointers();
      return { type: "none" };
    }
    const wasHolding = mode === "holding";
    mode = "idle";
    prevPinch = null;
    return wasHolding ? { type: "hold-cancel" } : { type: "none" };
  }

  function reset() {
    pointers.clear();
    mode = "idle";
    prevPinch = null;
  }

  function activeCount() {
    return pointers.size;
  }

  return {
    pointerDown,
    pointerMove,
    pointerUp,
    pointerCancel,
    fireLongPress,
    reset,
    activeCount,
  };
}
