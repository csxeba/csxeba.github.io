export function createVoicePlayer({
  isMuted = () => false,
  createAudio = (url) => new Audio(url),
  gapMs = 250,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
} = {}) {
  let generation = 0;
  let current = null;
  let cleanupCurrent = null;
  let pendingTimer = null;
  let playing = false;

  function detachCurrent() {
    if (cleanupCurrent !== null) {
      cleanupCurrent();
      cleanupCurrent = null;
    }
    if (current !== null) {
      const audio = current;
      current = null;
      try {
        audio.pause();
      } catch {
        return;
      }
    }
  }

  function clearPendingTimer() {
    if (pendingTimer !== null) {
      clearTimer(pendingTimer);
      pendingTimer = null;
    }
  }

  function stop() {
    generation += 1;
    clearPendingTimer();
    detachCurrent();
    playing = false;
  }

  function play(urls) {
    stop();
    if (isMuted() || !Array.isArray(urls)) {
      return;
    }
    const queue = urls.filter((url) => typeof url === "string");
    if (queue.length === 0) {
      return;
    }
    const token = generation;
    let index = 0;
    playing = true;

    function advance() {
      if (token !== generation) {
        return;
      }
      clearPendingTimer();
      detachCurrent();
      if (index >= queue.length) {
        playing = false;
        return;
      }
      const audio = createAudio(queue[index]);
      index += 1;
      current = audio;
      audio.preload = "auto";
      audio.volume = 1;
      let settled = false;
      const cleanup = () => {
        audio.removeEventListener("ended", onEnded);
        audio.removeEventListener("error", onError);
      };
      const finishClip = (delay) => {
        if (token !== generation || settled) {
          return;
        }
        settled = true;
        cleanup();
        cleanupCurrent = null;
        if (current === audio) {
          current = null;
        }
        if (delay > 0) {
          pendingTimer = setTimer(() => {
            pendingTimer = null;
            if (token !== generation) {
              return;
            }
            advance();
          }, delay);
        } else {
          advance();
        }
      };
      const onEnded = () => finishClip(gapMs);
      const onError = () => finishClip(0);
      cleanupCurrent = cleanup;
      audio.addEventListener("ended", onEnded);
      audio.addEventListener("error", onError);
      let started;
      try {
        started = audio.play();
      } catch {
        finishClip(0);
        return;
      }
      if (started !== undefined && typeof started.then === "function") {
        started.then(undefined, () => {
          finishClip(0);
        });
      }
    }

    advance();
  }

  function isPlaying() {
    return playing;
  }

  return { play, stop, isPlaying };
}
