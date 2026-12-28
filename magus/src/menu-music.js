export const MENU_SCREENS = new Set([
  "title",
  "missions",
  "world-map",
  "party",
  "loadout",
  "creator",
]);

export function createMenuMusic({
  src = "assets/music/menu-theme.mp3",
  isMuted = () => false,
  volume = 0.28,
  createAudio = null,
} = {}) {
  let audio = null;
  let unlocked = false;
  let screen = "title";
  let playing = false;

  function ensureAudio() {
    if (audio !== null) {
      return audio;
    }
    if (createAudio) {
      audio = createAudio(src);
    } else if (typeof Audio === "function") {
      audio = new Audio(src);
    }
    if (audio) {
      audio.loop = true;
      audio.preload = "none";
      audio.volume = volume;
    }
    return audio;
  }

  function shouldPlay() {
    return unlocked && MENU_SCREENS.has(screen) && !isMuted();
  }

  function sync() {
    if (shouldPlay()) {
      const next = ensureAudio();
      if (!next) {
        playing = false;
        return;
      }
      next.muted = false;
      next.volume = volume;
      playing = true;
      try {
        const result = next.play();
        if (result && typeof result.then === "function") {
          result.then(
            () => {},
            () => {
              playing = false;
            },
          );
        }
      } catch {
        playing = false;
      }
      return;
    }
    playing = false;
    if (audio) {
      audio.pause();
    }
  }

  return {
    unlock() {
      unlocked = true;
      sync();
    },
    setScreen(nextScreen) {
      screen = nextScreen;
      sync();
    },
    syncMute() {
      sync();
    },
    isPlaying() {
      return playing;
    },
  };
}
