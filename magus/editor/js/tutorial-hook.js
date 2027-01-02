const listeners = new Set();

export const tutorialHook = {
  handler: () => {},
  set(handler) {
    this.handler = typeof handler === 'function' ? handler : () => {};
  },
  start(context) {
    return this.handler(context);
  },
  notify(name, detail = null) {
    for (const listener of [...listeners]) listener(name, detail);
  },
  onEvent(listener) {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    return () => listeners.delete(listener);
  }
};
