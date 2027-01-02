import { sanitizeUrl, sanitizeValue } from "./sanitize.js";

export const FORMAT_VERSION = "1.0";
export const BUNDLE_FORMAT_VERSION = FORMAT_VERSION;
const NICK_LIMIT = 64;
const MODES = new Set(["static", "server", "editor"]);

function pad(value) {
  return String(value).padStart(2, "0");
}

function asDate(value) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? new Date() : value;
  }
  if (value === undefined || value === null) {
    return new Date();
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function textOrDev(value) {
  if (typeof value === "string" && value.trim() !== "") {
    return value.trim();
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  return "dev";
}

export function normalizeBuild(build, source = "game") {
  const raw = build && typeof build === "object" ? build : {};
  const nested = raw.build && typeof raw.build === "object" ? raw.build : {};
  const fallbackMode = source === "editor" ? "editor" : "server";
  const rawMode = raw.mode ?? nested.mode ?? fallbackMode;
  return {
    version: textOrDev(raw.version ?? nested.version),
    commit: textOrDev(raw.commit ?? nested.commit),
    mode: MODES.has(rawMode) ? rawMode : fallbackMode,
  };
}

export function normalizeNick(nick) {
  if (typeof nick !== "string") {
    return null;
  }
  const trimmed = nick.trim().slice(0, NICK_LIMIT);
  if (trimmed === "") {
    return null;
  }
  return sanitizeValue(trimmed);
}

export function bundleFilename(now = new Date()) {
  const date = asDate(now);
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hour = pad(date.getHours());
  const minute = pad(date.getMinutes());
  const second = pad(date.getSeconds());
  return `magus-hibajelentes-${year}${month}${day}-${hour}${minute}${second}.json`;
}

export function sanitizeClientInfo(client) {
  const source = client && typeof client === "object" ? client : {};
  const scrubbed = sanitizeValue(source);
  if (scrubbed && typeof scrubbed === "object" && typeof source.url === "string") {
    scrubbed.url = sanitizeUrl(source.url);
  }
  return scrubbed;
}

const DATA_URL = /^data:image\/[a-z0-9.+-]+;base64,/i;

function sanitizeStringPreserveData(value) {
  return DATA_URL.test(value) ? value : sanitizeValue(value);
}

export function buildBundle(input = {}) {
  const source = input.source === "editor" ? "editor" : "game";
  const date = asDate(input.now);
  const screenshot =
    typeof input.screenshot === "string" && input.screenshot !== ""
      ? input.screenshot
      : null;
  const bundle = {
    formatVersion: FORMAT_VERSION,
    source,
    createdAt: date.toISOString(),
    description: typeof input.description === "string" ? input.description.trim() : "",
    nick: normalizeNick(input.nick),
    build: normalizeBuild(input.build, source),
    client: sanitizeClientInfo(input.client),
    journal: input.journal === undefined ? null : input.journal,
    snapshot: input.snapshot === undefined ? null : input.snapshot,
    state: input.state === undefined ? null : input.state,
    screenshot: screenshot === null ? null : sanitizeStringPreserveData(screenshot),
  };
  return sanitizeValue(bundle);
}

export function serializeBundle(bundle) {
  return `${JSON.stringify(bundle, null, 2)}\n`;
}

export function downloadBundle(bundle, options = {}) {
  const doc = options.document ?? globalThis.document;
  const win = options.window ?? doc?.defaultView ?? globalThis.window;
  const URLApi = options.URL ?? win?.URL ?? globalThis.URL;
  const BlobCtor = options.Blob ?? globalThis.Blob;
  const filename = options.filename ?? bundleFilename(options.now);
  const text = serializeBundle(bundle);
  const blob = new BlobCtor([text], { type: "application/json" });
  let url = "";
  if (typeof URLApi?.createObjectURL === "function") {
    url = URLApi.createObjectURL(blob);
  } else {
    url = `data:application/json;charset=utf-8,${encodeURIComponent(text)}`;
  }
  const anchor = doc.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  if (typeof anchor.setAttribute === "function") {
    anchor.setAttribute("download", filename);
    anchor.setAttribute("rel", "noopener");
  }
  if (anchor.style !== undefined && anchor.style !== null) {
    anchor.style.display = "none";
  }
  doc.body?.append?.(anchor);
  if (typeof anchor.click === "function") {
    anchor.click();
  }
  anchor.remove?.();
  if (typeof URLApi?.revokeObjectURL === "function" && typeof win?.setTimeout === "function") {
    win.setTimeout(() => URLApi.revokeObjectURL(url), 0);
  } else if (typeof URLApi?.revokeObjectURL === "function") {
    URLApi.revokeObjectURL(url);
  }
  return { filename, blob, url, text };
}

export const buildBugReportBundle = buildBundle;
export const buildReport = buildBundle;
export const createBundle = buildBundle;
export const createBundleFilename = bundleFilename;
export const downloadReport = downloadBundle;
export const downloadBugReport = downloadBundle;
