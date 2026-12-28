import { createChatView } from "./chat/view.js";

export const PANEL_STORAGE_KEY = "magus-play-panel-open";
const RECONNECT_MS = 2000;
const TOAST_MS = 4000;
const SCREEN_NAMES = {
  title: "Címképernyő",
  missions: "Küldetések",
  party: "Csapat",
  loadout: "Felszerelés",
  "world-map": "Kampánytérkép",
  creator: "Karakterkészítés",
  scene: "Jelenet",
  attaching: "Kapcsolódás",
};

function readStored(storage) {
  try {
    return storage?.getItem(PANEL_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeStored(storage, open) {
  try {
    storage?.setItem(PANEL_STORAGE_KEY, open ? "1" : "0");
  } catch {
    return;
  }
}

function toggleClass(node, name, force) {
  if (node === null || node === undefined) {
    return;
  }
  if (typeof node.classList?.toggle === "function") {
    node.classList.toggle(name, force);
    return;
  }
  if (typeof node.className !== "string") {
    return;
  }
  const tokens = new Set(node.className.split(/\s+/).filter(Boolean));
  if (force) {
    tokens.add(name);
  } else {
    tokens.delete(name);
  }
  node.className = [...tokens].join(" ");
}

function socketUrl(win) {
  const location = win?.location;
  if (!location || typeof location.host !== "string" || location.host === "") {
    return "";
  }
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${location.host}/api/play/ws`;
}

export function panelContext(snapshot) {
  const source = snapshot && typeof snapshot === "object" ? snapshot : {};
  const state =
    source.mission && typeof source.mission === "object" ? source.mission : null;
  const selected = state?.selected ?? state?.actor ?? source.selected ?? null;
  const hover = state?.hover ?? source.hover ?? null;
  const target =
    state?.hoverTarget ?? state?.target ?? source.target ?? null;
  const phase = state?.phase ?? state?.mission?.phase ?? source.phase ?? null;
  const game =
    typeof source.gameId === "string" && source.gameId !== ""
      ? source.gameId
      : typeof source.game === "string" && source.game !== ""
        ? source.game
        : null;
  const rawTitle = source.title ?? state?.mission?.title ?? state?.campaign?.title ?? null;
  const rawScene = source.scene ?? state?.sceneName ?? state?.scene ?? null;
  return {
    game,
    screen: typeof source.screen === "string" ? source.screen : null,
    phase: typeof phase === "string" ? phase : null,
    title: typeof rawTitle === "string" && rawTitle.trim() !== "" ? rawTitle : null,
    scene: typeof rawScene === "string" && rawScene.trim() !== "" ? rawScene : null,
    selected: typeof selected === "string" && selected !== "" ? selected : null,
    hover: Array.isArray(hover) && hover.length === 2 ? [hover[0], hover[1]] : null,
    target: typeof target === "string" && target !== "" ? target : null,
  };
}

export function createPlayPanel(options = {}) {
  const doc = options.document ?? globalThis.document;
  const win = options.window ?? doc?.defaultView ?? globalThis.window;
  const storage = options.storage ?? win?.localStorage ?? globalThis.localStorage;
  const WebSocketImpl =
    options.WebSocket ?? win?.WebSocket ?? globalThis.WebSocket;
  const fetchImpl =
    options.fetchImpl ??
    win?.fetch?.bind(win) ??
    globalThis.fetch?.bind(globalThis);
  const snapshot =
    typeof options.context === "function" ? options.context : () => ({});
  const openGame =
    typeof options.openGame === "function" ? options.openGame : () => {};
  const capture = typeof options.capture === "function" ? options.capture : null;
  const EventCtor = options.Event ?? win?.Event ?? globalThis.Event;

  const button = doc.createElement("button");
  button.type = "button";
  button.className = "play-panel-button";
  button.textContent = "Claude";
  button.setAttribute("aria-label", "Claude panel");
  button.setAttribute("aria-expanded", "false");
  doc.body.append(button);
  toggleClass(doc.body, "has-play-controls", true);

  const drawer = doc.createElement("aside");
  drawer.className = "play-drawer";
  drawer.setAttribute("aria-label", "Claude panel");
  drawer.hidden = true;
  doc.body.append(drawer);

  const toast = doc.createElement("div");
  toast.className = "play-panel-toast";
  toast.setAttribute("role", "status");
  toast.hidden = true;
  let toastTimer = null;

  function showToast(text, kind) {
    toast.textContent = text;
    toast.className = `play-panel-toast is-${kind ?? "info"}`;
    toast.hidden = false;
    if (toastTimer !== null && typeof win?.clearTimeout === "function") {
      win.clearTimeout(toastTimer);
    }
    const schedule = win?.setTimeout?.bind(win) ?? globalThis.setTimeout;
    if (typeof schedule === "function") {
      toastTimer = schedule(() => {
        toastTimer = null;
        toast.hidden = true;
      }, TOAST_MS);
    }
  }

  let open = readStored(storage);
  let socket = null;
  let onlineState = false;
  let lastContext = "";
  let reconnectTimer = null;
  let disposed = false;

  function context() {
    return panelContext(snapshot() ?? {});
  }

  function chip() {
    const current = context();
    const parts = [];
    if (current.title !== null) {
      parts.push(current.title);
    }
    if (current.scene !== null) {
      parts.push(current.scene);
    }
    if (parts.length > 0) {
      return parts.join(" · ");
    }
    if (current.screen !== null) {
      return `Képernyő: ${SCREEN_NAMES[current.screen] ?? current.screen}`;
    }
    return "";
  }

  function send(message) {
    if (socket === null || (!onlineState && socket.readyState !== 1)) {
      return false;
    }
    if (message?.type === "context") {
      lastContext = JSON.stringify(message.context ?? {});
    }
    socket.send(JSON.stringify(message));
    return true;
  }

  function sendContext(force) {
    const current = context();
    const encoded = JSON.stringify(current);
    if (!force && encoded === lastContext) {
      return;
    }
    if (socket !== null && (onlineState || socket.readyState === 1)) {
      lastContext = encoded;
      socket.send(JSON.stringify({ type: "context", context: current }));
    }
  }

  function refresh() {
    view.refreshChip?.();
    if (onlineState) {
      sendContext(false);
    }
  }

  async function handleCapture(id) {
    if (capture === null) {
      return;
    }
    try {
      const result = await capture();
      const blob = result.blob;
      const response = await fetchImpl(
        `/api/play/capture/${encodeURIComponent(id)}`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "image/png" },
          body: blob,
        },
      );
      if (!response.ok) {
        throw new Error("A képernyőkép feltöltése nem sikerült.");
      }
    } catch (error) {
      showToast(
        error instanceof Error && error.message !== ""
          ? error.message
          : "A képernyőkép nem készült el.",
        "err",
      );
    }
  }

  function handleMessage(raw) {
    let message = raw;
    if (typeof raw === "string") {
      try {
        message = JSON.parse(raw);
      } catch {
        return;
      }
    }
    if (message === null || typeof message !== "object") {
      return;
    }
    if (message.type === "chat" && message.event && typeof message.event === "object") {
      view.onMessage(message);
      return;
    }
    if (
      message.type === "open_game" &&
      typeof message.game === "string" &&
      message.game !== ""
    ) {
      openGame(message.game);
      return;
    }
    if (message.type === "capture" && typeof message.id === "string" && message.id !== "") {
      void handleCapture(message.id);
    }
  }

  function scheduleReconnect() {
    if (disposed) {
      return;
    }
    if (reconnectTimer !== null && typeof win?.clearTimeout === "function") {
      win.clearTimeout(reconnectTimer);
    }
    const schedule = win?.setTimeout?.bind(win) ?? globalThis.setTimeout;
    if (typeof schedule === "function") {
      reconnectTimer = schedule(() => {
        reconnectTimer = null;
        if (!disposed && !onlineState) {
          connect();
        }
      }, RECONNECT_MS);
    }
  }

  function connect() {
    if (disposed || typeof WebSocketImpl !== "function") {
      return;
    }
    const url = socketUrl(win);
    if (url === "") {
      return;
    }
    try {
      socket = new WebSocketImpl(url);
    } catch {
      socket = null;
      scheduleReconnect();
      return;
    }
    socket.onopen = () => {
      onlineState = true;
      lastContext = "";
      sendContext(true);
      view.refreshChip?.();
    };
    socket.onmessage = (event) => {
      handleMessage(event?.data ?? event);
    };
    socket.onclose = () => {
      onlineState = false;
      socket = null;
      scheduleReconnect();
    };
    socket.onerror = () => {
      onlineState = false;
    };
  }

  function dispatchResize() {
    if (
      typeof EventCtor === "function" &&
      typeof win?.dispatchEvent === "function"
    ) {
      win.dispatchEvent(new EventCtor("resize"));
    }
  }

  function applyLayout() {
    drawer.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    toggleClass(doc.body, "play-panel-open", open);
    toggleClass(doc.documentElement, "play-panel-open", open);
  }

  function setOpen(value, persist = true) {
    const next = Boolean(value);
    const changed = next !== open;
    open = next;
    applyLayout();
    if (persist) {
      writeStored(storage, open);
    }
    if (changed || open) {
      dispatchResize();
    }
  }

  const view = createChatView({
    send: (message) => {
      send(message);
    },
    online: () => onlineState || socket?.readyState === 1,
    toast: (text, kind) => showToast(text, kind),
    context,
    chip,
    endpoints: {
      conversations: "/api/play/conversations",
      connect: "/api/play/connect",
    },
    storagePrefix: "magus-play-claude",
    startCommand: "chat_reset",
    turnSummary: (item) =>
      typeof item.duration === "number" ? `${Math.round(item.duration)} mp` : "",
    placeholder: "Mit szeretnél? Enter küld, Shift+Enter új sor.",
    connectText:
      "Ezzel egy külső Claude Code is játszhat a játékban. A parancs titkos kulcsot tartalmaz, ne oszd meg.",
    offlineText: "Nincs kapcsolat a játékszerverrel.",
  });

  const closeButton = doc.createElement("button");
  closeButton.type = "button";
  closeButton.className = "play-drawer-close";
  closeButton.textContent = "×";
  closeButton.setAttribute("aria-label", "Claude panel bezárása");
  closeButton.addEventListener("click", () => setOpen(false));
  drawer.append(view.element, closeButton, toast);
  drawer.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") {
      event.stopPropagation?.();
    }
  });
  button.addEventListener("click", () => setOpen(!open));
  applyLayout();
  dispatchResize();
  connect();

  function dispose() {
    disposed = true;
    if (reconnectTimer !== null && typeof win?.clearTimeout === "function") {
      win.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (toastTimer !== null && typeof win?.clearTimeout === "function") {
      win.clearTimeout(toastTimer);
      toastTimer = null;
    }
    try {
      socket?.close?.();
    } catch {
      socket = null;
    }
    socket = null;
    onlineState = false;
    button.remove?.();
    drawer.remove?.();
    if (typeof doc.querySelector !== "function" || doc.querySelector(".feedback-button") === null) {
      toggleClass(doc.body, "has-play-controls", false);
    }
  }

  return {
    button,
    drawer,
    context,
    refresh,
    setOpen,
    isOpen: () => open,
    dispose,
  };
}
