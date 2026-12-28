import { readSave } from "./save-store.js";

export function autosaveExists(storage) {
  const record = readSave(storage, "autosave");
  return record !== null && record.snapshot !== null && typeof record.snapshot === "object";
}
