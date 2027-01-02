import { buildClientInfo } from "./client.js";
import { blobToDataUrl } from "./capture.js";
import {
  buildBundle,
  bundleFilename,
  downloadBundle,
  normalizeBuild,
  sanitizeClientInfo,
} from "./bundle.js";
import { createCrashOffer } from "./crash.js";
import { fitBundle } from "./fit.js";
import { sanitizeValue } from "./sanitize.js";

const TEXT_LIMIT = 20000;
const NICK_LIMIT = 64;
const TOAST_MS = 6000;
const DEFAULT_ENDPOINT = "/api/play/feedback";
const SCREENSHOT_DROPPED =
  "A képernyőkép nem fért bele a 2 MiB-os korlátba, ezért elhagytuk.";

function make(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className !== undefined && className !== "") {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function setHidden(node, hidden) {
  node.hidden = hidden;
  if (hidden) {
    node.setAttribute?.("hidden", "");
  } else {
    node.removeAttribute?.("hidden");
  }
}

function clearNode(node) {
  if (typeof node.replaceChildren === "function") {
    node.replaceChildren();
    return;
  }
  if (Array.isArray(node.children)) {
    node.children.length = 0;
  }
  node.textContent = "";
}

function isApiError(payload) {
  return payload !== null && typeof payload === "object";
}

function resolveValue(provider, ...args) {
  const value = typeof provider === "function" ? provider(...args) : provider;
  return value && typeof value.then === "function" ? value : Promise.resolve(value);
}

function summarizeSnapshot(data) {
  return {
    gameId: typeof data.gameId === "string" ? data.gameId : null,
    screen: data.screen ?? null,
    title: typeof data.title === "string" ? data.title : null,
    scene: typeof data.scene === "string" ? data.scene : null,
    openPanels: Array.isArray(data.openPanels)
      ? data.openPanels.filter((entry) => typeof entry === "string")
      : [],
  };
}

function presence(value) {
  return value === null || value === undefined ? "nincs" : "van";
}

function previewSummary({ source, build, client, journal, state, hasScreenshot }) {
  const errors = Array.isArray(client?.errors) ? client.errors.length : 0;
  return [
    `Forrás: ${source}`,
    `Build: ${build.version} (${build.commit}) · ${build.mode}`,
    `Hibák: ${errors}`,
    `Napló: ${presence(journal)}`,
    `Állapot: ${presence(state)}`,
    `Képernyőkép: ${hasScreenshot ? "van" : "nincs"}`,
  ].join("\n");
}

function issueUrl(payload) {
  if (!isApiError(payload)) {
    return null;
  }
  for (const key of ["url", "issue_url", "issueUrl", "html_url"]) {
    const value = payload[key];
    if (typeof value === "string" && value.trim() !== "") {
      return value.trim();
    }
  }
  return null;
}

export function createFeedback(options = {}) {
  const doc = options.document ?? globalThis.document;
  const win = options.window ?? doc?.defaultView ?? globalThis.window;
  const fetchImpl =
    options.fetchImpl ??
    win?.fetch?.bind(win) ??
    globalThis.fetch?.bind(globalThis);
  const capture =
    typeof options.capture === "function" ? options.capture : async () => null;
  const snapshot =
    typeof options.snapshot === "function" ? options.snapshot : () => ({});
  const errors =
    typeof options.errors === "function" ? options.errors : () => [];
  const setModalOpen =
    typeof options.setModalOpen === "function" ? options.setModalOpen : () => {};
  const URLApi = options.URL ?? win?.URL ?? globalThis.URL;
  const source = options.source === "editor" ? "editor" : "game";
  const downloader =
    typeof options.download === "function" ? options.download : downloadBundle;
  const externalTrigger = options.trigger ?? null;
  const createButton = externalTrigger === null && options.installButton !== false;
  const nowProvider = options.now;
  let visible = false;
  let busy = false;
  let dialog = null;
  let thumbnailUrl = null;
  let toastTimer = null;
  let modalKeydown = null;
  let triggerHandler = null;

  const button =
    externalTrigger ?? make(doc, "button", "feedback-button", "Hiba jelentése");
  if (externalTrigger === null) {
    button.type = "button";
    button.setAttribute("aria-label", "Hiba jelentése (F8)");
    setHidden(button, true);
    doc.body.append(button);
  } else if (button.getAttribute?.("aria-label") === null) {
    button.setAttribute("aria-label", "Hiba jelentése (F8)");
  }
  if (createButton && source !== "editor") {
    doc.body?.classList?.toggle("has-play-controls", true);
  }

  const toast = make(doc, "div", "feedback-toast");
  toast.setAttribute("role", "status");
  toast.setAttribute("aria-live", "polite");
  setHidden(toast, true);
  doc.body.append(toast);

  function showToast(text, url = null) {
    clearNode(toast);
    toast.textContent = text;
    if (url !== null) {
      const link = make(doc, "a", "feedback-toast-link", url);
      link.setAttribute("href", url);
      link.setAttribute("target", "_blank");
      link.setAttribute("rel", "noopener noreferrer");
      toast.append(link);
    }
    setHidden(toast, false);
    if (toastTimer !== null && typeof win?.clearTimeout === "function") {
      win.clearTimeout(toastTimer);
    }
    if (typeof win?.setTimeout === "function") {
      toastTimer = win.setTimeout(() => {
        toastTimer = null;
        setHidden(toast, true);
      }, TOAST_MS);
    }
  }

  function releaseThumbnail() {
    if (thumbnailUrl !== null && typeof URLApi?.revokeObjectURL === "function") {
      URLApi.revokeObjectURL(thumbnailUrl);
    }
    thumbnailUrl = null;
  }

  function closeDialog() {
    if (dialog === null) {
      return;
    }
    const current = dialog;
    dialog = null;
    if (modalKeydown !== null) {
      win?.removeEventListener?.("keydown", modalKeydown, true);
      modalKeydown = null;
    }
    current.close?.();
    current.remove?.();
    releaseThumbnail();
    setModalOpen(false);
  }

  function resolveProxyUrl() {
    let value = options.bugReportUrl;
    if (typeof value === "function") {
      value = value();
    }
    if (typeof value !== "string" || value.trim() === "") {
      value = win?.MAGUS_BUG_REPORT_URL;
    }
    return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
  }

  function resolveEndpoint() {
    let value = options.endpoint;
    if (typeof value === "function") {
      value = value();
    }
    if (typeof value === "string" && value.trim() !== "") {
      return value.trim();
    }
    const playtest =
      typeof options.playtest === "function" ? options.playtest() : options.playtest;
    if (playtest === true || options.feedback === true) {
      return DEFAULT_ENDPOINT;
    }
    return null;
  }

  function currentNow() {
    const value = typeof nowProvider === "function" ? nowProvider() : nowProvider;
    return value ?? new Date();
  }

  function fitOptions() {
    return {
      document: doc,
      Image: options.Image ?? win?.Image,
      encode: options.encodeScreenshot,
    };
  }

  function showDialog({
    blob,
    captureMode,
    failure,
    clientInfo,
    gameId,
    build,
    journal,
    snapshotValue,
    stateValue,
    description = "",
  }) {
    const proxyUrl = resolveProxyUrl();
    const endpoint = resolveEndpoint();
    const canSubmit = proxyUrl !== null || endpoint !== null;
    const panel = make(doc, "dialog", "mission-card feedback-dialog");
    panel.setAttribute("aria-label", "Hiba jelentése");
    const title = make(doc, "h2", "mission-card-title", "Hiba jelentése");
    const shotRow = make(doc, "div", "feedback-shot");
    let checkbox = null;
    if (blob !== null && blob !== undefined) {
      if (typeof URLApi?.createObjectURL === "function") {
        thumbnailUrl = URLApi.createObjectURL(blob);
        const preview = make(doc, "img", "feedback-thumbnail");
        preview.setAttribute("src", thumbnailUrl);
        preview.setAttribute("alt", "Képernyőkép előnézete");
        shotRow.append(preview);
      }
      const label = make(doc, "label", "feedback-shot-toggle");
      checkbox = make(doc, "input");
      checkbox.type = "checkbox";
      checkbox.checked = true;
      const caption = make(doc, "span", "", "Képernyőkép csatolása");
      label.append(checkbox, caption);
      shotRow.append(label);
    } else {
      const note = make(doc, "p", "feedback-shot-error");
      note.textContent =
        failure instanceof Error && failure.message
          ? `A képernyőkép nem készült el: ${failure.message}`
          : "A képernyőkép nem készült el.";
      shotRow.append(note);
    }
    const textarea = make(doc, "textarea", "feedback-text");
    textarea.value = description;
    textarea.setAttribute("rows", "7");
    textarea.setAttribute("maxlength", String(TEXT_LIMIT));
    textarea.setAttribute("required", "");
    textarea.setAttribute("aria-label", "Hiba leírása");
    textarea.setAttribute("placeholder", "Mi történt? Hogyan idézhető elő?");
    const nickRow = make(doc, "label", "feedback-field");
    const nickCaption = make(doc, "span", "", "Becenév (opcionális, pl. kalandozok.hu)");
    const nickInput = make(doc, "input", "feedback-nick");
    nickInput.type = "text";
    nickInput.setAttribute("maxlength", String(NICK_LIMIT));
    nickInput.setAttribute("placeholder", "kalandozok.hu");
    nickInput.setAttribute("aria-label", "Becenév");
    nickRow.append(nickCaption, nickInput);
    const privacy = make(
      doc,
      "p",
      "feedback-privacy",
      proxyUrl !== null
        ? "A leírás és a játék állapota nyilvánosan megjelenik a GitHubon. Ne írj bele személyes adatot; a tokeneket és a helyi elérési utakat a program eltávolítja."
        : "A csomag automatikusan eltávolítja a tokeneket és a helyi elérési utakat.",
    );
    const hint = make(
      doc,
      "p",
      "feedback-hint",
      "A letöltött fájl csatolható GitHubon vagy a kalandozok.hu-n.",
    );
    setHidden(hint, canSubmit);
    const details = make(doc, "details", "feedback-preview");
    const summary = make(doc, "summary", "", "Csatolt adatok előnézete");
    const previewText = previewSummary({
      source,
      build,
      client: clientInfo,
      journal,
      state: stateValue,
      hasScreenshot: blob !== null && blob !== undefined,
    });
    const previewBody = make(doc, "pre", "feedback-preview-body", previewText);
    details.append(summary, previewBody);
    const error = make(doc, "p", "feedback-error");
    error.setAttribute("role", "alert");
    setHidden(error, true);
    const actions = make(doc, "div", "feedback-actions");
    const primaryLabel = canSubmit ? "Beküldés" : "Hibajelentés letöltése (.json)";
    const saveButton = make(doc, "button", "btn btn-primary feedback-save", primaryLabel);
    saveButton.type = "button";
    const downloadButton = make(
      doc,
      "button",
      "btn feedback-download",
      "Csomag letöltése",
    );
    downloadButton.type = "button";
    setHidden(downloadButton, !canSubmit);
    const withoutGameButton = make(
      doc,
      "button",
      "btn feedback-save-without-game",
      "Beküldés játékállapot nélkül",
    );
    withoutGameButton.type = "button";
    setHidden(withoutGameButton, true);
    const cancelButton = make(doc, "button", "btn feedback-cancel", "Mégse");
    cancelButton.type = "button";
    actions.append(saveButton, downloadButton, withoutGameButton, cancelButton);
    panel.append(
      title,
      shotRow,
      textarea,
      nickRow,
      privacy,
      details,
      hint,
      error,
      actions,
    );
    doc.body.append(panel);
    dialog = panel;
    let saving = false;

    function setError(message) {
      error.textContent = message;
      setHidden(error, message === "");
    }

    function showWithoutGame() {
      setHidden(withoutGameButton, false);
      withoutGameButton.disabled = false;
    }

    function restoreButtons() {
      saveButton.disabled = false;
      downloadButton.disabled = false;
      cancelButton.disabled = false;
      withoutGameButton.disabled = false;
      saveButton.textContent = primaryLabel;
      downloadButton.textContent = "Csomag letöltése";
    }

    function setBusy(busyLabel) {
      saveButton.disabled = true;
      downloadButton.disabled = true;
      cancelButton.disabled = true;
      withoutGameButton.disabled = true;
      saveButton.textContent = busyLabel;
    }

    async function collectBundle({ description, nick, withoutGame, includeScreenshot }) {
      let screenshot = null;
      let resolvedCapture = "failed";
      if (blob !== null && blob !== undefined) {
        if (includeScreenshot && checkbox !== null && checkbox.checked === true) {
          screenshot = await blobToDataUrl(blob);
          resolvedCapture = captureMode === "canvas" ? "canvas" : "full";
        } else {
          resolvedCapture = "none";
        }
      }
      const bundle = buildBundle({
        source,
        description,
        nick,
        build,
        client: clientInfo,
        journal,
        snapshot: snapshotValue,
        state: withoutGame ? null : stateValue,
        screenshot,
        now: currentNow(),
      });
      return { bundle: sanitizeValue(bundle), screenshot, resolvedCapture };
    }

    async function download({ description, nick, includeScreenshot }) {
      const { bundle } = await collectBundle({
        description,
        nick,
        withoutGame: false,
        includeScreenshot,
      });
      const fitted = await fitBundle(bundle, fitOptions());
      const result = downloader(fitted.bundle, {
        document: doc,
        window: win,
        URL: URLApi,
        now: currentNow(),
        filename: bundleFilename(currentNow()),
      });
      const filename =
        result && typeof result.filename === "string"
          ? result.filename
          : bundleFilename(currentNow());
      closeDialog();
      const note = fitted.dropped ? ` ${SCREENSHOT_DROPPED}` : "";
      showToast(`A hibajelentés letöltve: ${filename}${note}`);
    }

    async function submitToProxy(bundle, dropped) {
      const response = await fetchImpl(proxyUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bundle),
      });
      let payload = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      if (!response.ok) {
        const reason =
          isApiError(payload) && typeof payload.error === "string" && payload.error !== ""
            ? payload.error
            : `A beküldés nem sikerült (${response.status}).`;
        throw new Error(reason);
      }
      const url = issueUrl(payload);
      closeDialog();
      const text = dropped
        ? `A hibajelentés elküldve. ${SCREENSHOT_DROPPED}`
        : "A hibajelentés elküldve.";
      showToast(text, url);
    }

    async function submitToEndpoint({ description, nick, withoutGame, screenshot, resolvedCapture }) {
      const payload = {
        game: withoutGame ? null : gameId,
        text: sanitizeValue(description),
        screenshot,
        capture: resolvedCapture,
        client: clientInfo,
      };
      if (nick !== "") {
        payload.nick = nick;
      }
      const response = await fetchImpl(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      let data = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }
      if (!response.ok) {
        if (!withoutGame && isApiError(data) && data.unknown_game === true) {
          showWithoutGame();
        }
        const reason =
          isApiError(data) && typeof data.error === "string" && data.error !== ""
            ? data.error
            : `A beküldés nem sikerült (${response.status}).`;
        throw new Error(reason);
      }
      const folder = isApiError(data) && typeof data.folder === "string" ? data.folder : "";
      closeDialog();
      showToast(
        folder !== "" ? `A visszajelzés elmentve: ${folder}` : "A visszajelzés elmentve.",
      );
    }

    async function save({ withoutGame = false, downloadOnly = false } = {}) {
      if (saving) {
        return;
      }
      const description = textarea.value.trim();
      if (description === "") {
        setError("A hiba leírása nem lehet üres.");
        return;
      }
      const nick = String(nickInput.value ?? "").trim().slice(0, NICK_LIMIT);
      const includeScreenshot =
        blob !== null && blob !== undefined && checkbox !== null && checkbox.checked === true;
      saving = true;
      setBusy(downloadOnly || !canSubmit ? "Letöltés…" : "Beküldés…");
      setError("");
      if (!withoutGame) {
        setHidden(withoutGameButton, true);
      }
      try {
        if (downloadOnly || !canSubmit) {
          await download({ description, nick, includeScreenshot });
          return;
        }
        const { bundle, screenshot, resolvedCapture } = await collectBundle({
          description,
          nick,
          withoutGame,
          includeScreenshot,
        });
        if (proxyUrl !== null) {
          const fitted = await fitBundle(bundle, fitOptions());
          await submitToProxy(fitted.bundle, fitted.dropped);
          return;
        }
        await submitToEndpoint({
          description,
          nick,
          withoutGame,
          screenshot,
          resolvedCapture,
        });
      } catch (caught) {
        setError(
          caught instanceof Error && caught.message !== ""
            ? caught.message
            : "A beküldés nem sikerült.",
        );
        restoreButtons();
        saving = false;
      }
    }

    modalKeydown = (event) => {
      if (dialog === null) {
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault?.();
        event.stopPropagation?.();
        closeDialog();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault?.();
        event.stopPropagation?.();
        void save();
      }
    };
    win?.addEventListener?.("keydown", modalKeydown, true);
    panel.addEventListener("cancel", (event) => {
      event.preventDefault?.();
      event.stopPropagation?.();
      closeDialog();
    });
    saveButton.addEventListener("click", () => {
      void save();
    });
    downloadButton.addEventListener("click", () => {
      void save({ downloadOnly: true });
    });
    withoutGameButton.addEventListener("click", () => {
      void save({ withoutGame: true });
    });
    cancelButton.addEventListener("click", () => {
      closeDialog();
    });
    if (typeof panel.showModal === "function") {
      panel.showModal();
    } else {
      panel.setAttribute("open", "");
    }
    textarea.focus?.();
  }

  async function open({ description = "" } = {}) {
    if (!visible || busy || dialog !== null) {
      return;
    }
    crashOffer.close();
    busy = true;
    let blob = null;
    let captureMode = "failed";
    let failure = null;
    try {
      const result = await capture();
      if (result && typeof result === "object" && result.blob) {
        blob = result.blob;
        captureMode =
          result.capture === "canvas" || result.capture === "full" ? result.capture : "full";
      }
    } catch (caught) {
      failure = caught;
    }
    busy = false;
    if (dialog !== null) {
      return;
    }
    const current = snapshot();
    const data = current && typeof current === "object" ? current : {};
    const clientInfo = sanitizeClientInfo(
      buildClientInfo(data, {
        errors: errors(),
        window: win,
        location: win?.location,
        userAgent: win?.navigator?.userAgent,
      }),
    );
    const gameId =
      typeof data.gameId === "string" && data.gameId !== "" ? data.gameId : null;
    let build = normalizeBuild({}, source);
    try {
      build = normalizeBuild(await resolveValue(options.build, data), source);
    } catch {
      build = normalizeBuild({}, source);
    }
    let journal = null;
    try {
      journal = sanitizeValue(await resolveValue(options.journal, data));
    } catch {
      journal = null;
    }
    let stateValue = data.mission ?? null;
    if (options.state !== undefined) {
      try {
        stateValue = sanitizeValue(await resolveValue(options.state, data));
      } catch {
        stateValue = null;
      }
    } else {
      stateValue = sanitizeValue(stateValue);
    }
    const snapshotValue = sanitizeValue(summarizeSnapshot(data));
    setModalOpen(true);
    showDialog({
      blob,
      captureMode,
      failure,
      clientInfo,
      gameId,
      build,
      journal,
      snapshotValue,
      stateValue,
      description,
    });
  }

  const crashOffer = createCrashOffer({
    document: doc,
    isBusy: () => !visible || busy || dialog !== null,
    onReport: (text) => {
      void open({ description: sanitizeValue(text) });
    },
  });

  function onKeydown(event) {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    if (event.key === "F8") {
      if (!visible || dialog !== null) {
        return;
      }
      event.preventDefault?.();
      void open();
    }
  }

  triggerHandler = () => {
    void open();
  };
  button.addEventListener("click", triggerHandler);
  win?.addEventListener?.("keydown", onKeydown, true);

  function setVisible(value) {
    visible = Boolean(value);
    setHidden(button, !visible);
  }

  function dispose() {
    closeDialog();
    crashOffer.close();
    win?.removeEventListener?.("keydown", onKeydown, true);
    button.removeEventListener?.("click", triggerHandler);
    if (createButton) {
      button.remove?.();
    }
    toast.remove?.();
    if (
      createButton &&
      source !== "editor" &&
      (typeof doc.querySelector !== "function" || doc.querySelector(".play-panel-button") === null)
    ) {
      doc.body?.classList?.toggle("has-play-controls", false);
    }
    if (toastTimer !== null && typeof win?.clearTimeout === "function") {
      win.clearTimeout(toastTimer);
      toastTimer = null;
    }
  }

  if (options.visible === true) {
    setVisible(true);
  }

  return {
    button,
    toast,
    open,
    offerCrashReport: crashOffer.offer,
    close: closeDialog,
    isOpen: () => dialog !== null,
    setVisible,
    dispose,
  };
}

export const createBugReporter = createFeedback;
