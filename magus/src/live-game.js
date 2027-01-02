import { webSocketUrl } from "./session.js";

const ATTACH_PARAM = "jatek";
const SPECTATOR_PARAM = "nezo";
const GAME_ID = /^[0-9a-f]{32}$/;

export function newGameId() {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function gameSocketUrl(id, { spectator = false } = {}) {
  const url = `${webSocketUrl()}?game=${id}`;
  return spectator ? `${url}&spectator=1` : url;
}

export function attachRequest(search) {
  const params = new URLSearchParams(search);
  const id = params.get(ATTACH_PARAM);
  if (id === null || !GAME_ID.test(id)) {
    return null;
  }
  return { id, spectator: params.get(SPECTATOR_PARAM) === "1" };
}

export function shouldInitServerFeatures(attach) {
  return attach === null || attach.spectator !== true;
}

export function attachUrl(id, { spectator = false } = {}) {
  const url = `?${ATTACH_PARAM}=${id}`;
  return spectator ? `${url}&${SPECTATOR_PARAM}=1` : url;
}

export function fightPlayerSide(fighters) {
  const sides = new Set(
    (Array.isArray(fighters) ? fighters : [])
      .map((fighter) => fighter?.side)
      .filter((side) => typeof side === "string" && side !== ""),
  );
  if (sides.has("hosok")) {
    return "hosok";
  }
  if (sides.has("a")) {
    return "a";
  }
  return [...sides][0] ?? "hosok";
}

export function fightOutcomeText(outcome, fighters) {
  const rounds = outcome?.rounds;
  if (outcome?.kind === "win") {
    const names = (Array.isArray(fighters) ? fighters : [])
      .filter((fighter) => fighter?.side === outcome.winner && fighter?.bystander !== true)
      .map((fighter) => fighter?.name ?? fighter?.id)
      .filter((name) => typeof name === "string" && name !== "");
    const label = names.length > 0 ? names.join(", ") : outcome.winner;
    return `${label} győzött (${rounds}. kör)`;
  }
  if (outcome?.kind === "draw") {
    return `döntetlen (${rounds}. kör)`;
  }
  if (outcome?.kind === "surrender") {
    return `Az ellenfél megadta magát! (${rounds}. kör)`;
  }
  if (outcome?.kind === "exited") {
    return `kilépés a harcból (${rounds}. kör)`;
  }
  if (outcome?.kind === "defeat") {
    return typeof outcome.reason === "string" && outcome.reason !== ""
      ? outcome.reason
      : `vereség (${rounds}. kör)`;
  }
  return `nem dőlt el (${rounds} kör alatt)`;
}

export function signalReady(documentRef = globalThis.document) {
  const mark = () => {
    const root = documentRef?.documentElement;
    if (root?.dataset !== undefined) {
      root.dataset.ready = "1";
    }
  };
  const raf = globalThis.requestAnimationFrame;
  if (typeof raf === "function") {
    raf(() => raf(mark));
    return;
  }
  setTimeout(mark, 0);
}

export function memoryStorage() {
  const data = new Map();
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
    removeItem(key) {
      data.delete(key);
    },
  };
}

export function attachTransport(transport, { spectator = false } = {}) {
  const queue = [];
  const messageHandlers = [];
  const closeHandlers = [];
  const errorHandlers = [];
  let released = false;
  let closed = false;
  let firstRaw = null;
  let firstWait = null;

  function dispatch(raw) {
    for (const handler of messageHandlers) {
      handler(raw);
    }
  }

  function settleFirst(error, value) {
    const waiter = firstWait;
    if (waiter === null) {
      return;
    }
    firstWait = null;
    if (waiter.timer !== null) {
      clearTimeout(waiter.timer);
    }
    if (error !== null) {
      waiter.reject(error);
    } else {
      waiter.resolve(value);
    }
  }

  transport.onMessage((raw) => {
    if (firstRaw === null) {
      firstRaw = raw;
      settleFirst(null, raw);
    }
    if (!released) {
      queue.push(raw);
      return;
    }
    dispatch(raw);
  });
  transport.onClose?.(() => {
    closed = true;
    settleFirst(new Error("closed"), null);
    for (const handler of closeHandlers.splice(0)) {
      handler();
    }
  });
  transport.onError?.(() => {
    closed = true;
    settleFirst(new Error("error"), null);
    for (const handler of errorHandlers.splice(0)) {
      handler();
    }
  });

  return {
    send(message) {
      if (spectator) {
        return;
      }
      transport.send(message);
    },
    onMessage(handler) {
      messageHandlers.push(handler);
    },
    onClose(handler) {
      if (closed) {
        handler();
        return;
      }
      closeHandlers.push(handler);
    },
    onError(handler) {
      if (closed) {
        handler();
        return;
      }
      errorHandlers.push(handler);
    },
    close() {
      transport.close?.();
    },
    isClosed() {
      return closed;
    },
    waitFirst(timeoutMs = 5000) {
      if (firstRaw !== null) {
        return Promise.resolve(firstRaw);
      }
      if (closed) {
        return Promise.reject(new Error("closed"));
      }
      return new Promise((resolve, reject) => {
        const timer =
          timeoutMs > 0
            ? setTimeout(() => settleFirst(new Error("timeout"), null), timeoutMs)
            : null;
        firstWait = { resolve, reject, timer };
      });
    },
    release() {
      if (released) {
        return;
      }
      released = true;
      for (const raw of queue.splice(0)) {
        dispatch(raw);
      }
    },
  };
}
