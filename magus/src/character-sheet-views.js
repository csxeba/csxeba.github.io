import { powerIconPath, skillIconPath } from "./character-sheet-icons.js";
import { powerDurationText } from "./power-countdown-model.js";
import { SKILL_GRAPH_LORE } from "./character-sheet-lore.js";
import { createRuneRow } from "./runes-view.js";

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

function monogram(entry) {
  const source = String(entry?.name ?? entry?.id ?? "?").trim();
  return source === "" ? "?" : source.charAt(0).toLocaleUpperCase("hu-HU");
}

function dialogIsFallback() {
  return (
    typeof HTMLDialogElement === "undefined" ||
    !("closedBy" in HTMLDialogElement.prototype)
  );
}

function pointOutside(dialog, event) {
  if (
    event === null ||
    typeof event !== "object" ||
    typeof event.clientX !== "number" ||
    typeof event.clientY !== "number" ||
    typeof dialog.getBoundingClientRect !== "function"
  ) {
    return false;
  }
  const rect = dialog.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

function wireLightDismiss(dialog, close) {
  if (!dialogIsFallback()) {
    return;
  }
  let armed = false;
  dialog.addEventListener("pointerdown", (event) => {
    armed = pointOutside(dialog, event);
  });
  dialog.addEventListener("pointerup", (event) => {
    if (armed && pointOutside(dialog, event)) {
      close();
    }
    armed = false;
  });
}

function openDialog(dialog) {
  if (typeof dialog.showModal === "function") {
    dialog.showModal();
  } else {
    dialog.setAttribute("open", "");
  }
}

function closeDialog(dialog) {
  if (typeof dialog.close === "function") {
    dialog.close();
  } else if (typeof dialog.removeAttribute === "function") {
    dialog.removeAttribute("open");
  }
}

function dialogCloseButton(close) {
  const closeButton = node("button", "sheet-dialog-close", "Bezár");
  closeButton.setAttribute("type", "button");
  closeButton.addEventListener("click", () => {
    close();
  });
  return closeButton;
}

export function createToggletip({ id, ariaLabel, title, lines }) {
  const wrapper = node("span", "sheet-tip-wrap");
  const button = node("button", "sheet-info-trigger", "?");
  button.setAttribute("type", "button");
  button.setAttribute("popovertarget", id);
  button.setAttribute("popovertargetaction", "toggle");
  button.setAttribute("aria-label", ariaLabel ?? title ?? "Információ");
  const popover = node("div", "sheet-popover");
  popover.setAttribute("id", id);
  popover.setAttribute("popover", "auto");
  popover.setAttribute("role", "tooltip");
  popover.append(node("h4", "sheet-popover-title", title ?? ""));
  const entries = Array.isArray(lines) ? lines : [lines];
  for (const line of entries) {
    if (line !== null && line !== undefined && String(line) !== "") {
      popover.append(node("p", "sheet-popover-line", String(line)));
    }
  }
  if (typeof popover.togglePopover !== "function") {
    button.addEventListener("click", () => {
      popover.classList.toggle("is-open");
    });
  }
  wrapper.append(button, popover);
  return { wrapper, button, popover };
}

export function createPowersDialog({ title, subtitle, theme, known, active, pending }) {
  const dialog = node("dialog", "sheet-dialog sheet-powers-dialog");
  dialog.setAttribute("closedby", "any");
  dialog.setAttribute("aria-label", title ?? "Képességek");
  if (theme?.className) {
    dialog.classList.add(theme.className);
  }
  if (theme?.glowing === true) {
    dialog.classList.add("is-glowing");
  }
  function close() {
    closeDialog(dialog);
  }
  const header = node("header", "sheet-dialog-header");
  const heading = node("div", "sheet-dialog-heading");
  heading.append(node("h3", "sheet-dialog-title", title ?? ""));
  if (typeof subtitle === "string" && subtitle !== "") {
    heading.append(node("p", "sheet-dialog-subtitle", subtitle));
  }
  header.append(heading, dialogCloseButton(close));
  dialog.append(header);
  const knownList = Array.isArray(known) ? known : [];
  const knownById = new Map();
  for (const entry of knownList) {
    if (entry !== null && typeof entry === "object" && typeof entry.id === "string") {
      knownById.set(entry.id, entry);
    }
  }
  const activeList = Array.isArray(active) ? active : [];
  const chipRow = node("div", "sheet-power-chips");
  for (const entry of activeList) {
    const source = entry !== null && typeof entry === "object" ? entry : { name: String(entry) };
    const knownEntry = source.id ? knownById.get(source.id) : null;
    const name = source.name ?? knownEntry?.name ?? source.id ?? "";
    const chip = node(
      "span",
      "powers-active-chip sheet-power-chip",
      `${name}${powerDurationText(source)}`,
    );
    if (typeof source.detail === "string" && source.detail !== "") {
      chip.title = source.detail;
    }
    chipRow.append(chip);
  }
  if (pending !== null && pending !== undefined) {
    const source = typeof pending === "object" ? pending : { name: String(pending) };
    const knownEntry = source.id ? knownById.get(source.id) : null;
    const name = source.name ?? knownEntry?.name ?? source.id ?? "";
    const chip = node(
      "span",
      "powers-active-chip sheet-power-chip sheet-power-chip-pending sheet-powers-pending",
      String(name),
    );
    chipRow.append(chip);
  }
  if (chipRow.children.length > 0) {
    dialog.append(chipRow);
  }
  const content = node("div", "sheet-dialog-content");
  const grid = node("div", "sheet-power-cards-grid");
  for (const raw of knownList) {
    const entry = raw !== null && typeof raw === "object" ? raw : { name: String(raw) };
    const card = node("article", "sheet-power-card");
    if (typeof entry.id === "string") {
      card.setAttribute("data-power", entry.id);
    }
    const iconPath = typeof entry.id === "string" ? powerIconPath(entry.id) : null;
    if (iconPath !== null) {
      const icon = node("img", "sheet-power-card-icon");
      icon.src = iconPath;
      icon.alt = "";
      card.append(icon);
    } else {
      card.append(node("span", "sheet-power-card-icon-fallback", monogram(entry)));
    }
    const body = node("div", "sheet-power-card-body");
    const cardHead = node("div", "sheet-power-card-head");
    cardHead.append(node("h4", "sheet-power-card-name", entry.name ?? entry.id ?? ""));
    if (typeof entry.cost_label === "string" && entry.cost_label !== "") {
      const cost = node("span", "sheet-power-card-cost", entry.cost_label);
      if (/(^|[\s/·])E([\s/·]|$)/.test(entry.cost_label)) {
        cost.title = "E = a hatás erőssége";
      }
      cardHead.append(cost);
    }
    body.append(cardHead);
    const meta = node("div", "sheet-power-card-meta");
    if (typeof entry.action_label === "string" && entry.action_label !== "") {
      meta.append(
        node("span", "sheet-power-card-action", `Időigény: ${entry.action_label}`),
      );
    }
    if (typeof entry.duration_label === "string" && entry.duration_label !== "") {
      meta.append(
        node("span", "sheet-power-card-duration", `Időtartam: ${entry.duration_label}`),
      );
    }
    if (meta.children.length > 0) {
      body.append(meta);
    }
    const runeRow = createRuneRow(entry.runes, {
      element: entry.element,
      school: entry.school,
    });
    if (runeRow !== null) {
      body.append(runeRow);
    }
    if (typeof entry.description === "string" && entry.description !== "") {
      body.append(node("p", "sheet-power-card-desc", entry.description));
    }
    card.append(body);
    grid.append(card);
  }
  content.append(grid);
  dialog.append(content);
  wireLightDismiss(dialog, close);
  return {
    dialog,
    open() {
      openDialog(dialog);
    },
    close,
  };
}

export function createSkillGraphDialog(graphModel) {
  const model = graphModel !== null && typeof graphModel === "object" ? graphModel : {};
  const attributes = Array.isArray(model.attributes) ? model.attributes : [];
  const skills = Array.isArray(model.skills) ? model.skills : [];
  const dialog = node("dialog", "sheet-dialog sheet-graph-dialog");
  dialog.setAttribute("closedby", "any");
  dialog.setAttribute("aria-label", "Képzettség – Tulajdonság függőségi gráf");
  function close() {
    closeDialog(dialog);
  }
  const header = node("header", "sheet-dialog-header");
  const heading = node("div", "sheet-dialog-heading");
  heading.append(node("h3", "sheet-dialog-title", SKILL_GRAPH_LORE.title));
  header.append(heading, dialogCloseButton(close));
  dialog.append(header);
  const content = node("div", "sheet-dialog-content");
  const note = node("p", "sheet-graph-note", SKILL_GRAPH_LORE.summary);
  const highlight = node(
    "p",
    "sheet-graph-highlight",
    "4. fok elérésekor a fő tulajdonságok egyike +1-gyel növelhető.",
  );
  content.append(note, highlight);
  const board = node("div", "sheet-graph-board");
  const lines = node("div", "sheet-graph-lines");
  lines.setAttribute("aria-hidden", "true");
  board.append(lines);
  const attrNames = new Map();
  for (const attr of attributes) {
    attrNames.set(attr.id, attr.name ?? attr.id);
  }
  let selectedAttribute = null;
  const attrButtons = [];
  const skillCards = [];
  const attrChips = [];
  function updateGraph() {
    for (const entry of attrButtons) {
      const active = entry.id === selectedAttribute;
      entry.node.classList.toggle("is-selected", active);
      entry.node.setAttribute("aria-pressed", String(active));
    }
    for (const entry of skillCards) {
      const connected =
        selectedAttribute !== null && entry.attributes.includes(selectedAttribute);
      entry.node.classList.toggle("is-highlighted", connected);
      entry.node.classList.toggle("is-dimmed", selectedAttribute !== null && !connected);
    }
    for (const entry of attrChips) {
      entry.node.classList.toggle("is-selected", entry.id === selectedAttribute);
    }
  }
  function selectAttribute(id) {
    selectedAttribute = selectedAttribute === id ? null : id;
    updateGraph();
  }
  const attrsColumn = node("div", "sheet-graph-attrs");
  for (const attr of attributes) {
    const linked = Array.isArray(attr.skills) ? attr.skills.length : 0;
    const attrButton = node("button", "sheet-graph-attr");
    attrButton.setAttribute("type", "button");
    attrButton.setAttribute("data-graph-attr", attr.id);
    attrButton.append(
      node("span", "sheet-graph-attr-name", attr.name ?? attr.id),
      node("span", "sheet-graph-attr-value", String(attr.value ?? 0)),
      node("span", "sheet-graph-attr-count", `${linked} képzettség`),
    );
    attrButton.addEventListener("click", () => {
      selectAttribute(attr.id);
    });
    attrButtons.push({ id: attr.id, node: attrButton });
    attrsColumn.append(attrButton);
  }
  const skillsColumn = node("div", "sheet-graph-skills");
  for (const skill of skills) {
    const skillAttributes = Array.isArray(skill.attributes) ? skill.attributes : [];
    const card = node("article", "sheet-graph-skill");
    card.setAttribute("data-graph-skill", skill.id);
    if (skill.owned === true) {
      card.classList.add("is-owned");
    }
    const cardHead = node("div", "sheet-graph-skill-head");
    const iconPath = skillIconPath(skill.id);
    if (iconPath !== null) {
      const icon = node("img", "sheet-graph-skill-icon");
      icon.src = iconPath;
      icon.alt = "";
      cardHead.append(icon);
    } else {
      cardHead.append(node("span", "sheet-graph-skill-icon-fallback", monogram(skill)));
    }
    cardHead.append(node("span", "sheet-graph-skill-name", skill.name ?? skill.id));
    if (skill.owned === true && typeof skill.levelText === "string" && skill.levelText !== "") {
      cardHead.append(node("span", "sheet-graph-skill-level", skill.levelText));
    }
    card.append(cardHead);
    const skillAttrRow = node("div", "sheet-graph-skill-attrs");
    for (const attributeId of skillAttributes) {
      const chip = node(
        "button",
        "sheet-graph-attr-chip",
        attrNames.get(attributeId) ?? attributeId,
      );
      chip.setAttribute("type", "button");
      chip.setAttribute("data-graph-attr", attributeId);
      chip.addEventListener("click", () => {
        selectAttribute(attributeId);
      });
      attrChips.push({ id: attributeId, node: chip });
      skillAttrRow.append(chip);
    }
    if (skillAttrRow.children.length > 0) {
      card.append(skillAttrRow);
    }
    skillCards.push({ attributes: skillAttributes, node: card });
    skillsColumn.append(card);
  }
  board.append(attrsColumn, skillsColumn);
  content.append(board);
  dialog.append(content);
  updateGraph();
  wireLightDismiss(dialog, close);
  return {
    dialog,
    open() {
      openDialog(dialog);
    },
    close,
  };
}
