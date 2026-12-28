import {
  SAVE_SLOTS,
  deleteSave,
  readSave,
  readUploadedSaveFile,
  saveEntries,
  writeSave,
} from "./save-store.js";

const SLOT_LABELS = {
  autosave: "Automatikus mentés",
  "manual-1": "Mentés 1",
  "manual-2": "Mentés 2",
  "manual-3": "Mentés 3",
};

const MANUAL_SLOTS = ["manual-1", "manual-2", "manual-3"];
const READ_ERROR = "A mentés nem olvasható.";
const UPLOAD_ERROR = "A mentésfájl nem érvényes JSON.";
const SAVE_ERROR = "A mentés nem sikerült.";

export function slotLabel(slot) {
  return SLOT_LABELS[slot] ?? slot;
}

function padTwo(value) {
  return String(value).padStart(2, "0");
}

export function formatSavedAt(value) {
  if (typeof value !== "string" || value === "") {
    return value;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return `${date.getFullYear()}. ${padTwo(date.getMonth() + 1)}. ${padTwo(date.getDate())}. ${padTwo(date.getHours())}:${padTwo(date.getMinutes())}`;
}

function createNode(tag, className, text) {
  const node = globalThis.document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function createButton(className, text, onClick) {
  const node = createNode("button", className, text);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

function appendMeta(parent, entry) {
  const meta = createNode("div", "save-panel-meta");
  meta.append(createNode("span", "save-panel-time", formatSavedAt(entry.savedAt)));
  meta.append(createNode("span", "save-panel-mission", entry.missionTitle));
  meta.append(createNode("span", "save-panel-hero", entry.heroName));
  meta.append(
    createNode("span", "save-panel-level", `${entry.level ?? 0}. szint`),
  );
  meta.append(createNode("span", "save-panel-tp", `${entry.tp ?? 0} TP`));
  parent.append(meta);
}

export function createSavePanel({
  container = null,
  storage = globalThis.localStorage,
  onLoad = () => {},
  onSave = () => {},
  onDelete = () => {},
  onDownload = () => {},
  onUpload = () => {},
  onOpen = () => {},
  onClose = () => {},
} = {}) {
  const root = createNode("section", "save-panel mission-overlay");
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Mentések");
  root.hidden = true;

  const header = createNode("header", "save-panel-header");
  const title = createNode("h2", "save-panel-title", "Betöltés");
  const closeButton = createButton("save-panel-close", "Bezár", () => {
    close();
  });
  header.append(title, closeButton);

  const error = createNode("p", "save-panel-error", "");
  error.hidden = true;

  const list = createNode("div", "save-panel-list");

  const uploadLabel = createNode("label", "save-panel-upload");
  uploadLabel.append(createNode("span", "save-panel-upload-label", "Mentésfájl betöltése"));
  const uploadInput = createNode("input", "save-panel-upload-input");
  uploadInput.setAttribute("type", "file");
  uploadInput.setAttribute("accept", ".json,application/json");
  uploadInput.setAttribute("aria-label", "Mentésfájl betöltése");
  uploadInput.value = "";
  uploadInput.addEventListener("change", handleUpload);
  uploadLabel.append(uploadInput);

  root.append(header, error, list, uploadLabel);
  if (container) {
    container.append(root);
  }

  const state = {
    open: false,
    mode: "load",
    snapshotProvider: null,
  };

  function showError(text) {
    const message = typeof text === "string" ? text : "";
    error.textContent = message;
    error.hidden = message.length === 0;
  }

  function handleUpload(event) {
    const input = event?.target ?? uploadInput;
    const file = input?.files?.[0] ?? null;
    if (input && "value" in input) {
      input.value = "";
    }
    if (!file) {
      return Promise.resolve();
    }
    return readUploadedSaveFile(file)
      .then((snapshot) => {
        showError("");
        onUpload(snapshot);
      })
      .catch((uploadError) => {
        showError(uploadError?.message || UPLOAD_ERROR);
      });
  }

  function handleSave(slot) {
    if (state.snapshotProvider !== null) {
      try {
        writeSave(storage, slot, state.snapshotProvider());
        showError("");
        render();
      } catch (saveError) {
        showError(saveError?.message || SAVE_ERROR);
      }
      return;
    }
    onSave(slot);
  }

  function handleLoad(slot) {
    const record = readSave(storage, slot);
    if (record === null) {
      showError(READ_ERROR);
      return;
    }
    onLoad(record.snapshot, { slot, savedAt: record.savedAt });
  }

  function handleDownload(slot) {
    const record = readSave(storage, slot);
    if (record === null) {
      showError(READ_ERROR);
      return;
    }
    try {
      onDownload(record.snapshot, { slot, savedAt: record.savedAt });
    } catch (downloadError) {
      showError(downloadError?.message || READ_ERROR);
    }
  }

  function handleDelete(slot) {
    deleteSave(storage, slot);
    render();
    onDelete(slot);
  }

  function loadRow(entry) {
    const row = createNode("div", "save-panel-row");
    row.setAttribute("data-slot", entry.slot);
    row.append(createNode("span", "save-panel-slot", slotLabel(entry.slot)));
    appendMeta(row, entry);
    const actions = createNode("div", "save-panel-actions");
    actions.append(
      createButton("save-panel-load", "Betöltés", () => handleLoad(entry.slot)),
      createButton("save-panel-download", "Letöltés", () => handleDownload(entry.slot)),
      createButton("save-panel-delete", "Törlés", () => handleDelete(entry.slot)),
    );
    row.append(actions);
    return row;
  }

  function saveRow(slot, entry) {
    const row = createNode("div", "save-panel-row");
    row.setAttribute("data-slot", slot);
    row.append(createNode("span", "save-panel-slot", slotLabel(slot)));
    if (entry) {
      appendMeta(row, entry);
    }
    const actions = createNode("div", "save-panel-actions");
    actions.append(createButton("save-panel-save", "Mentés", () => handleSave(slot)));
    row.append(actions);
    return row;
  }

  function render() {
    const { entries, errors } = saveEntries(storage);
    title.textContent = state.mode === "save" ? "Mentés" : "Betöltés";
    list.replaceChildren();
    if (state.mode === "save") {
      const bySlot = new Map(entries.map((entry) => [entry.slot, entry]));
      for (const slot of MANUAL_SLOTS) {
        list.append(saveRow(slot, bySlot.get(slot) ?? null));
      }
      return;
    }
    if (errors.length > 0) {
      showError(errors[0].error);
    }
    if (entries.length === 0) {
      list.append(createNode("p", "save-panel-empty", "Nincs mentett állás."));
      return;
    }
    for (const entry of entries) {
      list.append(loadRow(entry));
    }
  }

  function handleKeydown(event) {
    if (event?.key !== "Escape" || !state.open) {
      return;
    }
    event.preventDefault?.();
    close();
  }

  function open({ mode = "load", snapshotProvider = null } = {}) {
    const wasOpen = state.open;
    state.mode = mode === "save" ? "save" : "load";
    state.snapshotProvider =
      typeof snapshotProvider === "function" ? snapshotProvider : null;
    state.open = true;
    root.hidden = false;
    showError("");
    render();
    if (!wasOpen) {
      onOpen();
    }
  }

  function close() {
    const wasOpen = state.open;
    state.open = false;
    root.hidden = true;
    if (wasOpen) {
      onClose();
    }
  }

  function refresh() {
    render();
  }

  function isOpen() {
    return state.open;
  }

  root.addEventListener("keydown", handleKeydown);
  if (typeof globalThis.document?.addEventListener === "function") {
    globalThis.document.addEventListener("keydown", handleKeydown);
  }

  return { element: root, open, close, refresh, isOpen, showError };
}

export { SAVE_SLOTS };
