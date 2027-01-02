export const CREDITS_URL = new URL("../assets/credits.json", import.meta.url).href;
export const CREDIT_SECTIONS = [
  { title: "3D modellek", categories: ["3d"] },
  { title: "Figurák", categories: ["figures"] },
  { title: "Vértek", categories: ["armors"] },
  { title: "Képek és ikonok", categories: ["images", "icons"] },
  { title: "Zene és hang", categories: ["music", "voice"] },
  { title: "Betűtípusok", categories: ["fonts"] },
  { title: "Könyvtárak", categories: ["libraries"] },
];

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

function safeHref(value) {
  if (typeof value !== "string") {
    return null;
  }
  return /^https?:\/\//i.test(value) ? value : null;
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

export function creditSections(entries) {
  const list = Array.isArray(entries)
    ? entries.filter((entry) => entry !== null && typeof entry === "object")
    : [];
  const known = new Set(CREDIT_SECTIONS.flatMap((section) => section.categories));
  const sections = CREDIT_SECTIONS.map((section) => ({
    title: section.title,
    entries: list.filter((entry) => section.categories.includes(entry.category)),
  })).filter((section) => section.entries.length > 0);
  const other = list.filter((entry) => !known.has(entry.category));
  if (other.length > 0) {
    sections.push({ title: "Egyéb", entries: other });
  }
  return sections;
}

export async function loadCredits(fetchImpl = globalThis.fetch, url = CREDITS_URL) {
  if (typeof fetchImpl !== "function") {
    throw new Error("A készítők listája nem tölthető be.");
  }
  const response = await fetchImpl(url, { cache: "no-store" });
  if (response === null || response === undefined || !response.ok) {
    const status = response?.status;
    throw new Error(
      status === undefined
        ? "A készítők listája nem tölthető be."
        : `A készítők listája nem tölthető be (${status}).`,
    );
  }
  const data = await response.json();
  if (data === null || typeof data !== "object" || !Array.isArray(data.entries)) {
    throw new Error("A készítők listája érvénytelen.");
  }
  return data.entries;
}

function creditEntryElement(documentRef, entry) {
  const article = element(documentRef, "article", "credit-entry");
  const name = typeof entry.name === "string" && entry.name !== "" ? entry.name : String(entry.id ?? "");
  article.append(element(documentRef, "h4", "credit-name", name));
  const meta = element(documentRef, "p", "credit-meta");
  const author = typeof entry.author === "string" ? entry.author : "";
  const license = typeof entry.license === "string" ? entry.license : "";
  meta.append(
    element(documentRef, "span", "credit-author", `Szerző: ${author}`),
    " ",
    element(documentRef, "span", "credit-license", license),
  );
  article.append(meta);
  const href = safeHref(entry.url);
  if (href !== null) {
    const link = element(documentRef, "a", "credit-url", entry.url);
    link.setAttribute("href", href);
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noopener noreferrer");
    article.append(link);
  }
  if (typeof entry.notes === "string" && entry.notes !== "") {
    article.append(element(documentRef, "p", "credit-notes", entry.notes));
  }
  return article;
}

export function renderCredits(parent, entries, documentRef = globalThis.document) {
  for (const section of creditSections(entries)) {
    const block = element(documentRef, "section", "credit-section");
    block.append(element(documentRef, "h3", "credit-section-title", section.title));
    for (const entry of section.entries) {
      block.append(creditEntryElement(documentRef, entry));
    }
    parent.append(block);
  }
  return parent;
}

export function createCreditsModal({
  container = null,
  documentRef = globalThis.document,
  fetchImpl = globalThis.fetch,
  url = CREDITS_URL,
  onClose = null,
} = {}) {
  const previousFocus = documentRef?.activeElement ?? null;
  const overlay = element(documentRef, "div", "legal-overlay legal-overlay-credits");
  const panel = element(documentRef, "section", "legal-panel legal-panel-wide legal-panel-credits");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  const titleId = "legal-credits-title";
  panel.setAttribute("aria-labelledby", titleId);
  const closeButton = element(documentRef, "button", "legal-close", "×");
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", "Bezárás");
  closeButton.setAttribute("title", "Bezárás");
  panel.append(closeButton);
  const title = element(documentRef, "h2", "legal-title", "Készítők és licencek");
  title.setAttribute("id", titleId);
  panel.append(title);
  const body = element(documentRef, "div", "legal-body legal-credits-body");
  body.append(element(documentRef, "p", "legal-loading", "Készítők betöltése…"));
  panel.append(body);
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
    if (typeof previousFocus?.focus === "function") {
      previousFocus.focus();
    }
    if (typeof onClose === "function") {
      onClose();
    }
  }
  unwatch = watchKeyboard(documentRef, close);
  closeButton.addEventListener("click", close);
  const ready = loadCredits(fetchImpl, url).then(
    (entries) => {
      if (closed) {
        return;
      }
      body.replaceChildren();
      renderCredits(body, entries, documentRef);
    },
    (error) => {
      if (closed) {
        return;
      }
      const message =
        error instanceof Error && error.message !== ""
          ? error.message
          : "A készítők listája nem tölthető be.";
      body.replaceChildren(element(documentRef, "p", "legal-error", message));
    },
  );
  if (typeof closeButton.focus === "function") {
    closeButton.focus();
  }
  return { element: overlay, close, closeButton, body, ready };
}
