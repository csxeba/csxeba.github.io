export const SAVE_SLOTS = ["manual-1", "manual-2", "manual-3", "autosave"];

export const CREATOR_DRAFT_SLOT = "creator-draft";

export const STORAGE_PREFIX = "magus-save:v1:";

const STORAGE_ERROR = "A böngészős mentés nem érhető el.";
const JSON_ERROR = "A mentésfájl nem érvényes JSON.";

function slotKey(slot) {
  return `${STORAGE_PREFIX}${slot}`;
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function entryFromRecord(slot, record) {
  if (!isObject(record) || !isObject(record.snapshot) || !isObject(record.snapshot.summary)) {
    return null;
  }
  const snapshot = record.snapshot;
  const summary = snapshot.summary;
  return {
    slot,
    savedAt: typeof record.savedAt === "string" ? record.savedAt : "",
    missionId: summary.mission ?? snapshot.missionId ?? "",
    missionTitle: summary.title ?? snapshot.title ?? "",
    heroName: summary.hero_name ?? "",
    level: summary.level ?? null,
    tp: summary.tp ?? null,
    nextThreshold: summary.next ?? null,
  };
}

export function saveEntries(storage) {
  const entries = [];
  const errors = [];
  for (const slot of SAVE_SLOTS) {
    let raw = null;
    try {
      raw = storage?.getItem?.(slotKey(slot)) ?? null;
    } catch {
      errors.push({ slot, error: STORAGE_ERROR });
      continue;
    }
    if (typeof raw !== "string") {
      continue;
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      errors.push({ slot, error: JSON_ERROR });
      continue;
    }
    const entry = entryFromRecord(slot, parsed);
    if (entry === null) {
      errors.push({ slot, error: JSON_ERROR });
      continue;
    }
    entries.push(entry);
  }
  return { entries, errors };
}

function snapshotCampaignId(snapshot) {
  if (!isObject(snapshot)) {
    return "";
  }
  if (typeof snapshot.campaignId === "string" && snapshot.campaignId !== "") {
    return snapshot.campaignId;
  }
  if (isObject(snapshot.world) && typeof snapshot.world.campaign_id === "string") {
    return snapshot.world.campaign_id;
  }
  return "";
}

export function latestCampaignSave(storage, campaignId) {
  if (typeof campaignId !== "string" || campaignId === "") {
    return null;
  }
  let latest = null;
  for (const slot of SAVE_SLOTS) {
    const record = readSave(storage, slot);
    if (record === null || snapshotCampaignId(record.snapshot) !== campaignId) {
      continue;
    }
    if (latest === null) {
      latest = { slot, savedAt: record.savedAt, snapshot: record.snapshot };
      continue;
    }
    const currentTime = Date.parse(record.savedAt);
    const latestTime = Date.parse(latest.savedAt);
    const isNewer =
      Number.isFinite(currentTime) && Number.isFinite(latestTime)
        ? currentTime >= latestTime
        : String(record.savedAt) >= String(latest.savedAt);
    if (isNewer) {
      latest = { slot, savedAt: record.savedAt, snapshot: record.snapshot };
    }
  }
  return latest;
}

function snapshotMissionId(snapshot) {
  if (!isObject(snapshot)) {
    return "";
  }
  if (typeof snapshot.missionId === "string" && snapshot.missionId !== "") {
    return snapshot.missionId;
  }
  if (isObject(snapshot.summary) && typeof snapshot.summary.mission === "string") {
    return snapshot.summary.mission;
  }
  return "";
}

export function latestMissionSave(storage, missionId) {
  if (typeof missionId !== "string" || missionId === "") {
    return null;
  }
  let latest = null;
  for (const slot of SAVE_SLOTS) {
    const record = readSave(storage, slot);
    if (record === null || snapshotMissionId(record.snapshot) !== missionId) {
      continue;
    }
    if (latest === null) {
      latest = { slot, savedAt: record.savedAt, snapshot: record.snapshot };
      continue;
    }
    const currentTime = Date.parse(record.savedAt);
    const latestTime = Date.parse(latest.savedAt);
    const isNewer =
      Number.isFinite(currentTime) && Number.isFinite(latestTime)
        ? currentTime >= latestTime
        : String(record.savedAt) >= String(latest.savedAt);
    if (isNewer) {
      latest = { slot, savedAt: record.savedAt, snapshot: record.snapshot };
    }
  }
  return latest;
}

export function readSave(storage, slot) {
  let raw;
  try {
    raw = storage?.getItem?.(slotKey(slot));
  } catch {
    return null;
  }
  if (typeof raw !== "string") {
    return null;
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObject(parsed) || !isObject(parsed.snapshot)) {
    return null;
  }
  return {
    savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : "",
    snapshot: parsed.snapshot,
  };
}

export function writeSave(storage, slot, snapshot, { savedAt = new Date().toISOString() } = {}) {
  if (!storage || typeof storage.setItem !== "function") {
    throw new Error(STORAGE_ERROR);
  }
  try {
    storage.setItem(slotKey(slot), JSON.stringify({ savedAt, snapshot }));
  } catch {
    throw new Error(STORAGE_ERROR);
  }
}

export function deleteSave(storage, slot) {
  try {
    storage?.removeItem?.(slotKey(slot));
  } catch {
    return;
  }
}

export function readCreatorDraft(storage) {
  let raw;
  try {
    raw = storage?.getItem?.(slotKey(CREATOR_DRAFT_SLOT));
  } catch {
    return null;
  }
  if (typeof raw !== "string") {
    return null;
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  return isObject(parsed) ? parsed : null;
}

export function writeCreatorDraft(storage, draft) {
  if (!storage || typeof storage.setItem !== "function") {
    return;
  }
  try {
    storage.setItem(slotKey(CREATOR_DRAFT_SLOT), JSON.stringify(draft));
  } catch {
    return;
  }
}

export function deleteCreatorDraft(storage) {
  deleteSave(storage, CREATOR_DRAFT_SLOT);
}

export function latestSave(storage) {
  const { entries } = saveEntries(storage);
  let latest = null;
  for (const entry of entries) {
    if (latest === null) {
      latest = entry;
      continue;
    }
    const currentTime = Date.parse(entry.savedAt);
    const latestTime = Date.parse(latest.savedAt);
    const isNewer =
      Number.isFinite(currentTime) && Number.isFinite(latestTime)
        ? currentTime >= latestTime
        : String(entry.savedAt) >= String(latest.savedAt);
    if (isNewer) {
      latest = entry;
    }
  }
  return latest;
}

function dateStamp(savedAt) {
  if (typeof savedAt !== "string" || savedAt.length === 0) {
    return "";
  }
  const match = savedAt.match(/(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (match) {
    return `${match[1]}${match[2]}${match[3]}-${match[4] ?? "00"}${match[5] ?? "00"}${match[6] ?? "00"}`;
  }
  const digits = savedAt.replace(/\D/g, "");
  return digits;
}

export function saveFilename(snapshot, savedAt = "") {
  const raw = typeof snapshot?.missionId === "string" ? snapshot.missionId : "";
  const slug =
    raw
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "mentes";
  const stamp = dateStamp(savedAt);
  return stamp ? `magus-save-${slug}-${stamp}.json` : `magus-save-${slug}.json`;
}

export function serializeSaveFile(snapshot) {
  return JSON.stringify(snapshot, null, 2);
}

export function parseSaveFile(text) {
  if (typeof text !== "string") {
    throw new Error(JSON_ERROR);
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(JSON_ERROR);
  }
  if (!isObject(parsed)) {
    throw new Error(JSON_ERROR);
  }
  return parsed;
}

export function downloadSaveFile(
  snapshot,
  { doc = globalThis.document, url = globalThis.URL, savedAt = "" } = {},
) {
  if (!doc || !url || typeof globalThis.Blob !== "function") {
    throw new Error(STORAGE_ERROR);
  }
  const blob = new Blob([serializeSaveFile(snapshot)], { type: "application/json" });
  const href = url.createObjectURL(blob);
  const anchor = doc.createElement("a");
  const filename = saveFilename(snapshot, savedAt);
  anchor.href = href;
  anchor.download = filename;
  anchor.click();
  url.revokeObjectURL?.(href);
  return filename;
}

export async function readUploadedSaveFile(file) {
  if (!file || typeof file.text !== "function") {
    throw new Error(JSON_ERROR);
  }
  const text = await file.text();
  return parseSaveFile(text);
}
