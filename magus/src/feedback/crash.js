export const CRASH_EVENT = "magus-crash";
const COOLDOWN_MS = 60000;
const MESSAGE_LIMIT = 300;
const NOT_A_CRASH = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /AbortError/,
  /NotAllowedError/,
  /Failed to fetch|NetworkError when attempting|Load failed/i,
  /(chrome|moz|safari-web)-extension:/i,
];

export function reportCrash(message, target = globalThis) {
  if (typeof target?.dispatchEvent !== "function" || typeof CustomEvent !== "function") {
    return;
  }
  target.dispatchEvent(new CustomEvent(CRASH_EVENT, { detail: String(message ?? "") }));
}

export function isCrash(text) {
  return text.trim() !== "" && !NOT_A_CRASH.some((pattern) => pattern.test(text));
}

export function createCrashOffer({ document: doc, now = () => Date.now(), isBusy, onReport }) {
  const seen = new Set();
  let banner = null;
  let lastShown = -Infinity;

  function close() {
    banner?.remove?.();
    banner = null;
  }

  function button(text, className, onClick) {
    const node = doc.createElement("button");
    node.type = "button";
    node.className = className;
    node.textContent = text;
    node.addEventListener("click", onClick);
    return node;
  }

  function offer(text) {
    const message = text.trim().split("\n")[0].slice(0, MESSAGE_LIMIT);
    if (banner !== null || isBusy() || seen.has(message) || now() - lastShown < COOLDOWN_MS) {
      return false;
    }
    seen.add(message);
    lastShown = now();
    const node = doc.createElement("div");
    node.className = "feedback-crash";
    node.setAttribute("role", "alert");
    const caption = doc.createElement("span");
    caption.textContent = "Váratlan hiba történt. Elküldöd a részleteit, hogy kijavíthassuk?";
    node.append(
      caption,
      button("Hiba jelentése", "btn btn-primary", () => {
        close();
        onReport(`Automatikusan észlelt hiba: ${message}`);
      }),
      button("Most nem", "btn", close),
    );
    const modals = doc.querySelectorAll?.("dialog:modal") ?? [];
    (modals[modals.length - 1] ?? doc.body).append(node);
    banner = node;
    return true;
  }

  return { offer, close, isOpen: () => banner !== null };
}
