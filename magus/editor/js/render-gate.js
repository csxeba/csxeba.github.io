export function createRenderGate({ render, timers = globalThis }) {
  let pending = false;
  let dragging = false;
  let composing = false;

  function attempt() {
    if (!pending || dragging || composing) return;
    pending = false;
    render();
  }

  const release = () => timers.setTimeout(attempt, 0);

  return {
    request() {
      pending = true;
      attempt();
    },
    cancel() {
      pending = false;
    },
    pointer(down) {
      dragging = down;
      if (!down) release();
    },
    compose(active) {
      composing = active;
      if (!active) release();
    }
  };
}
