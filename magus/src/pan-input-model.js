export const PAN_KEY_VECTORS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export function isPanKey(key) {
  return Object.hasOwn(PAN_KEY_VECTORS, key);
}

export function shouldPreventHeldPanRepeat(event, isHeld) {
  return event?.repeat === true && isPanKey(event.key) && isHeld(event.key) === true;
}

export function createPanInputState() {
  const keys = new Set();
  let button = null;
  let buttonVector = null;

  function vector() {
    let x = 0;
    let y = 0;
    for (const key of keys) {
      const entry = PAN_KEY_VECTORS[key];
      if (entry !== undefined) {
        x += entry[0];
        y += entry[1];
      }
    }
    if (buttonVector !== null) {
      x += buttonVector[0];
      y += buttonVector[1];
    }
    return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) };
  }

  function active() {
    return keys.size > 0 || button !== null;
  }

  return {
    vector,
    keyHeld(key) {
      return keys.has(key);
    },
    pressKey(key) {
      if (!isPanKey(key) || keys.has(key)) {
        return false;
      }
      keys.add(key);
      return true;
    },
    releaseKey(key) {
      return keys.delete(key);
    },
    pressButton(buttonId, x, y) {
      button = buttonId;
      buttonVector = [x, y];
    },
    releaseButton(buttonId) {
      if (button !== buttonId) {
        return false;
      }
      button = null;
      buttonVector = null;
      return true;
    },
    active,
    clear() {
      if (!active()) {
        return false;
      }
      keys.clear();
      button = null;
      buttonVector = null;
      return true;
    },
  };
}
