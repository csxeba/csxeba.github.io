import { attachRequest } from "./live-game.js";
import { previewId } from "./preview-start.js";

export const LEGAL_ACK_KEY = "magus-legal-ack-v1";
const CODE_URL = "https://github.com/csxeba/magus-tactical";

function element(documentRef, tag, className, text) {
  const node = documentRef.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function removeNode(node) {
  if (typeof node.remove === "function") {
    node.remove();
    return;
  }
  const parent = node.parent;
  if (parent !== null && parent !== undefined && Array.isArray(parent.children)) {
    parent.children = parent.children.filter((child) => child !== node);
  }
  node.parent = null;
}

function linkElement(documentRef, className, text, href) {
  const link = element(documentRef, "a", className, text);
  link.setAttribute("href", href);
  link.setAttribute("target", "_blank");
  link.setAttribute("rel", "noopener noreferrer");
  return link;
}

function watchKeyboard(documentRef, onEscape) {
  const handler = (event) => {
    if (typeof event?.stopPropagation === "function") {
      event.stopPropagation();
    }
    if (event?.key === "Escape") {
      if (typeof event.preventDefault === "function") {
        event.preventDefault();
      }
      onEscape();
    }
  };
  documentRef?.addEventListener?.("keydown", handler);
  return () => {
    documentRef?.removeEventListener?.("keydown", handler);
  };
}

function restoreFocus(node) {
  if (node !== null && node !== undefined && typeof node.focus === "function") {
    node.focus();
  }
}

export function legalAcknowledged(storage) {
  try {
    return storage?.getItem?.(LEGAL_ACK_KEY) === "1";
  } catch {
    return false;
  }
}

export function acknowledgeLegal(storage) {
  try {
    storage?.setItem?.(LEGAL_ACK_KEY, "1");
  } catch {
    return;
  }
}

export function shouldAutoShowLegal({ storage = null, search = "" } = {}) {
  if (legalAcknowledged(storage)) {
    return false;
  }
  if (attachRequest(search) !== null) {
    return false;
  }
  if (previewId(search) !== null) {
    return false;
  }
  return true;
}

function buildDisclaimerContent(documentRef, panel, titleId) {
  const title = element(documentRef, "h2", "legal-title", "Fontos tudnivalók");
  title.setAttribute("id", titleId);
  panel.append(title);
  const body = element(documentRef, "div", "legal-body");
  body.append(element(documentRef, "p", null, "Ez egy ingyenes, nem kereskedelmi rajongói projekt."));
  const codeLine = element(documentRef, "p", null);
  const gpl = element(documentRef, "strong", null, "GNU GPLv3");
  codeLine.append(
    "A forráskód a ",
    gpl,
    " nyílt forráskódú licenc alatt érhető el: ",
    linkElement(documentRef, "legal-link", CODE_URL, CODE_URL),
    ".",
  );
  body.append(codeLine);
  const ipLine = element(documentRef, "p", null);
  const magus = element(documentRef, "strong", null, "M.A.G.U.S.");
  const ynev = element(documentRef, "strong", null, "Ynev");
  ipLine.append(
    "A ",
    magus,
    " és ",
    ynev,
    " szellemi tulajdon a jogtulajdonosokat illeti; ez a projekt nem hivatalos kiadvány.",
  );
  body.append(ipLine);
  const beta = element(documentRef, "section", "legal-beta");
  beta.append(element(documentRef, "h3", null, "Béta státusz és ismert korlátok"));
  const list = element(documentRef, "ul", null);
  for (const line of [
    "A játék béta állapotban van: a mentések és a tesztkampányok még változhatnak.",
    "Hibák és hiányosságok még előfordulhatnak; észrevételeidet a hibajelentő gombbal küldheted el.",
    "A tesztkampányok és a küldetések tartalma még nem végleges.",
  ]) {
    list.append(element(documentRef, "li", null, line));
  }
  beta.append(list);
  body.append(beta);
  panel.append(body);
}

export function createDisclaimerModal({
  container = null,
  documentRef = globalThis.document,
  storage = null,
  onClose = null,
  onCredits = null,
} = {}) {
  const previousFocus = documentRef?.activeElement ?? null;
  const overlay = element(documentRef, "div", "legal-overlay legal-overlay-disclaimer");
  const panel = element(documentRef, "section", "legal-panel legal-panel-disclaimer");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  const titleId = "legal-disclaimer-title";
  panel.setAttribute("aria-labelledby", titleId);
  const closeButton = element(documentRef, "button", "legal-close", "×");
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "Bezárás");
  closeButton.setAttribute("title", "Bezárás");
  panel.append(closeButton);
  buildDisclaimerContent(documentRef, panel, titleId);
  const actions = element(documentRef, "div", "legal-actions");
  const acknowledgeButton = element(documentRef, "button", "legal-primary legal-ack", "Elolvastam, tovább");
  acknowledgeButton.type = "button";
  const creditsButton = element(
    documentRef,
    "button",
    "legal-secondary legal-credits-open",
    "Készítők és licencek",
  );
  creditsButton.type = "button";
  actions.append(acknowledgeButton, creditsButton);
  panel.append(actions);
  overlay.append(panel);
  if (container !== null && typeof container.append === "function") {
    container.append(overlay);
  }
  let closed = false;
  let unwatch = () => {};
  function close() {
    if (closed) {
      return;
    }
    closed = true;
    unwatch();
    removeNode(overlay);
    restoreFocus(previousFocus);
    if (typeof onClose === "function") {
      onClose();
    }
  }
  unwatch = watchKeyboard(documentRef, close);
  closeButton.addEventListener("click", close);
  acknowledgeButton.addEventListener("click", () => {
    acknowledgeLegal(storage);
    close();
  });
  creditsButton.addEventListener("click", () => {
    close();
    if (typeof onCredits === "function") {
      onCredits();
    }
  });
  restoreFocus(acknowledgeButton);
  return { element: overlay, close, acknowledgeButton, closeButton, creditsButton };
}

export function createLegalMenu({
  container = null,
  documentRef = globalThis.document,
  onDisclaimer = null,
  onCredits = null,
  onClose = null,
} = {}) {
  const previousFocus = documentRef?.activeElement ?? null;
  const overlay = element(documentRef, "div", "legal-overlay legal-overlay-menu");
  const panel = element(documentRef, "section", "legal-panel legal-panel-menu");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  const titleId = "legal-menu-title";
  panel.setAttribute("aria-labelledby", titleId);
  const closeButton = element(documentRef, "button", "legal-close", "×");
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "Bezárás");
  closeButton.setAttribute("title", "Bezárás");
  panel.append(closeButton);
  const title = element(documentRef, "h2", "legal-title", "Jogi információk");
  title.setAttribute("id", titleId);
  panel.append(title);
  panel.append(
    element(documentRef, "p", "legal-menu-text", "Nyilatkozat és a felhasznált készletek készítői."),
  );
  const actions = element(documentRef, "div", "legal-actions");
  const disclaimerButton = element(documentRef, "button", "legal-primary legal-menu-disclaimer", "Nyilatkozat");
  disclaimerButton.type = "button";
  const creditsButton = element(
    documentRef,
    "button",
    "legal-secondary legal-menu-credits",
    "Készítők és licencek",
  );
  creditsButton.type = "button";
  actions.append(disclaimerButton, creditsButton);
  panel.append(actions);
  overlay.append(panel);
  if (container !== null && typeof container.append === "function") {
    container.append(overlay);
  }
  let closed = false;
  let unwatch = () => {};
  function close() {
    if (closed) {
      return;
    }
    closed = true;
    unwatch();
    removeNode(overlay);
    restoreFocus(previousFocus);
    if (typeof onClose === "function") {
      onClose();
    }
  }
  unwatch = watchKeyboard(documentRef, close);
  closeButton.addEventListener("click", close);
  disclaimerButton.addEventListener("click", () => {
    close();
    if (typeof onDisclaimer === "function") {
      onDisclaimer();
    }
  });
  creditsButton.addEventListener("click", () => {
    close();
    if (typeof onCredits === "function") {
      onCredits();
    }
  });
  restoreFocus(disclaimerButton);
  return { element: overlay, close, disclaimerButton, creditsButton, closeButton };
}
