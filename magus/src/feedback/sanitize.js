const REDACTED = "[kitakarva]";
const LOCAL_PATH = "[helyi útvonal]";
const EMAIL = "[email]";
const MAX_DEPTH = 32;
const DATA_IMAGE = /^data:image\/[a-z0-9.+-]+;base64,/i;

const PATTERNS = [
  [/\b(Authorization\s*:\s*)(?:(?:Bearer|Basic|Token)\s+)?[^\s,;"']+/gi, `$1${REDACTED}`],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, `Bearer ${REDACTED}`],
  [/\bgithub_pat_[A-Za-z0-9_]{10,}\b/g, REDACTED],
  [/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{10,}\b/g, REDACTED],
  [/\bsk-[A-Za-z0-9_-]{8,}\b/g, REDACTED],
  [/\bAIza[0-9A-Za-z_-]{10,}\b/g, REDACTED],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, REDACTED],
  [
    /(^|[?&;\s,(])((?:access_token|token|api_key|apikey|api-key|client_secret|password|passwd|secret|secret_key|key)=)[^\s"'<>&#;,)]+/gi,
    `$1$2${REDACTED}`,
  ],
  [/\b([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)([^/\s:@]+):([^/\s@]+)@/g, "$1[kitakarva]@"],
  [/\bfile:\/\/[^\s"'<>)\]]+/gi, LOCAL_PATH],
  [/(?:\/home\/|\/Users\/|\/root\/|\/data\/Prog\/)[^\s"'<>()[\]{};,]+/g, LOCAL_PATH],
  [/\b[A-Za-z]:\\Users\\[^\s"'<>|]+/gi, LOCAL_PATH],
  [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, EMAIL],
];

export function sanitizeString(value) {
  if (typeof value !== "string") {
    return value;
  }
  if (DATA_IMAGE.test(value)) {
    return value;
  }
  let text = value;
  for (const [pattern, replacement] of PATTERNS) {
    text = text.replace(pattern, replacement);
  }
  return text;
}

export function sanitizeUrl(value) {
  if (typeof value !== "string" || value === "") {
    return value;
  }
  try {
    const url = new URL(value);
    url.username = "";
    url.password = "";
    url.search = "";
    return sanitizeString(url.toString());
  } catch {
    return sanitizeString(value);
  }
}

export function sanitizeValue(value, seen = new Set(), depth = 0) {
  if (typeof value === "string") {
    return sanitizeString(value);
  }
  if (
    value === null ||
    value === undefined ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (typeof value === "function" || typeof value === "symbol") {
    return null;
  }
  if (value instanceof Error) {
    return sanitizeString(value.stack || value.message || String(value));
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  if (depth >= MAX_DEPTH) {
    return "[túl mély szerkezet]";
  }
  if (typeof value !== "object") {
    return sanitizeString(String(value));
  }
  if (seen.has(value)) {
    return "[ciklus]";
  }
  seen.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item) => sanitizeValue(item, seen, depth + 1));
    }
    const result = {};
    for (const [key, item] of Object.entries(value)) {
      result[sanitizeString(key)] = sanitizeValue(item, seen, depth + 1);
    }
    return result;
  } finally {
    seen.delete(value);
  }
}

export const sanitize = sanitizeValue;
export const scrubValue = sanitizeValue;
export default sanitizeValue;
