import { CRASH_EVENT, isCrash } from "./crash.js";

export const ERROR_LIMIT = 50;
const IGNORED_ERRORS = [/static\.json/i];

function formatValue(value) {
  if (typeof value === "string") {
    return value;
  }
  if (value instanceof Error) {
    return value.stack || value.message || String(value);
  }
  if (value && typeof value === "object") {
    if (typeof value.message === "string" && typeof value.stack === "string") {
      return value.stack;
    }
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

export function createErrorCollector(target = globalThis, logger = target?.console) {
  const errors = [];
  let crashHandler = null;
  let waitingCrash = null;
  function crash(text) {
    add(text);
    if (!isCrash(text)) {
      return;
    }
    if (crashHandler === null) {
      waitingCrash ??= text;
      return;
    }
    crashHandler(text);
  }
  function onCrash(handler) {
    crashHandler = handler;
    if (waitingCrash !== null) {
      const text = waitingCrash;
      waitingCrash = null;
      handler(text);
    }
  }
  function add(entry) {
    const text = formatValue(entry).trim();
    if (text === "" || IGNORED_ERRORS.some((pattern) => pattern.test(text))) {
      return;
    }
    errors.push(text.slice(0, 500));
    while (errors.length > ERROR_LIMIT) {
      errors.shift();
    }
  }
  const original = logger?.error;
  if (logger && typeof original === "function") {
    const wrapped = (...args) => {
      try {
        add(args.map(formatValue).join(" "));
      } catch {
        return;
      }
      return original.apply(logger, args);
    };
    try {
      logger.error = wrapped;
    } catch {
      return { add, onCrash, list: () => [...errors], dispose: () => {} };
    }
  }
  const onError = (event) => {
    const message =
      (typeof event?.message === "string" && event.message) ||
      event?.error?.message ||
      formatValue(event?.error ?? "");
    const where =
      typeof event?.filename === "string" && event.filename !== ""
        ? ` (${event.filename}:${event.lineno ?? 0})`
        : "";
    const stack =
      typeof event?.error?.stack === "string" && event.error.stack !== message
        ? `\n${event.error.stack}`
        : "";
    crash(`${message}${where}${stack}`);
  };
  const onRejection = (event) => {
    const reason = event?.reason;
    const name = typeof reason?.name === "string" ? reason.name : "";
    const text = formatValue(reason ?? "");
    crash(`Elutasított ígéret: ${text.includes(name) ? text : `${name}: ${text}`}`);
  };
  const onReported = (event) => {
    crash(formatValue(event?.detail ?? ""));
  };
  if (typeof target?.addEventListener === "function") {
    target.addEventListener("error", onError);
    target.addEventListener("unhandledrejection", onRejection);
    target.addEventListener(CRASH_EVENT, onReported);
  }
  return {
    add,
    onCrash,
    list: () => [...errors],
    dispose() {
      if (logger && typeof original === "function") {
        try {
          logger.error = original;
        } catch {
          return;
        }
      }
      target?.removeEventListener?.("error", onError);
      target?.removeEventListener?.("unhandledrejection", onRejection);
      target?.removeEventListener?.(CRASH_EVENT, onReported);
    },
  };
}

export function installErrorCollector(target = globalThis) {
  return createErrorCollector(target, target?.console);
}
