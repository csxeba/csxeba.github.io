const BACKDROP_KEY = "magus-backdrop-enabled";
const listeners = new Set();

function storage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

let enabled = null;

export function backdropEnabled() {
  if (enabled === null) {
    const stored = storage()?.getItem(BACKDROP_KEY);
    enabled = stored !== "false";
  }
  return enabled;
}

export function setBackdropEnabled(value) {
  const next = value !== false;
  if (next === backdropEnabled()) {
    return;
  }
  enabled = next;
  try {
    storage()?.setItem(BACKDROP_KEY, next ? "true" : "false");
  } catch {
    return;
  }
  for (const listener of listeners) {
    listener(next);
  }
}

export function onBackdropChange(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let presentCount = 0;
let presenceListener = null;

export function watchBackdropPresence(listener) {
  presenceListener = listener;
  listener(presentCount > 0);
}

export function markBackdropPresent() {
  let active = true;
  presentCount += 1;
  presenceListener?.(true);
  return () => {
    if (!active) {
      return;
    }
    active = false;
    presentCount -= 1;
    presenceListener?.(presentCount > 0);
  };
}

export function resetBackdropSetting() {
  enabled = null;
  listeners.clear();
}
