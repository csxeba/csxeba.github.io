import { powerIconPath } from "./character-sheet-icons.js";
import { powerDurationText } from "./power-countdown-model.js";
import { createRuneRow } from "./runes-view.js";

let powerPanelInstanceSeq = 0;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function card(className) {
  return element("section", `mission-card ${className}`);
}

function title(text) {
  return element("h2", "mission-card-title", text);
}

function costText(row, intensity) {
  const label = Array.isArray(row.cost_labels) ? row.cost_labels[intensity - 1] : undefined;
  if (typeof label === "string" && label !== "") {
    return label;
  }
  return typeof row.cost_label === "string" ? row.cost_label : "";
}

function actionText(row, intensity) {
  const actions = Array.isArray(row.actions) ? row.actions[intensity - 1] : undefined;
  if (!Number.isInteger(actions)) {
    return "";
  }
  const loss = Array.isArray(row.initiative_loss)
    ? row.initiative_loss[intensity - 1]
    : undefined;
  const lost = typeof loss === "string" && loss !== "none";
  if (actions === 0) {
    return lost ? "kezdeményezésvesztés" : "szabad";
  }
  if (actions === 1) {
    return lost ? "1 cselekedet + kezdeményezésvesztés" : "1 cselekedet";
  }
  return `${actions} cselekedet`;
}

function delayedText(row, intensity) {
  const resolution = Array.isArray(row.resolution) ? row.resolution[intensity - 1] : undefined;
  if (resolution === "pass_end") {
    return "a menet végén hat";
  }
  if (resolution === "round_end") {
    return "a kör végén hat";
  }
  return "";
}

const EFFECTIVE_TITLE = "Ennyivel hat a szinted és a befektetett pont alapján.";
const E_TITLE = "E = a hatás erőssége";

function setCostLabel(node, text) {
  node.textContent = text;
  node.title = /(^|[\s/·])E([\s/·]|$)/.test(text) ? E_TITLE : "";
}

function effectiveText(value) {
  return `Tényleges erősség: ${value}`;
}

function powerMonogram(row) {
  const source = String(row?.name ?? row?.id ?? "?").trim();
  return source === "" ? "?" : source.charAt(0).toLocaleUpperCase("hu-HU");
}

function supportsInterestFor() {
  return (
    typeof HTMLButtonElement !== "undefined" &&
    "interestForElement" in HTMLButtonElement.prototype
  );
}

function supportsAnchorPositioning() {
  return (
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("position-area: block-end")
  );
}

function setAnchorProperty(node, cssProp, jsProp, value) {
  if (typeof node.style?.setProperty === "function") {
    node.style.setProperty(cssProp, value);
  } else if (node.style) {
    node.style[jsProp] = value;
  }
}

function isInsideNode(container, target) {
  if (target === null || target === undefined) {
    return false;
  }
  if (target === container) {
    return true;
  }
  return typeof container.contains === "function" && container.contains(target);
}

function positionTooltipFallback(trigger, tooltip) {
  if (
    typeof trigger.getBoundingClientRect !== "function" ||
    typeof tooltip.getBoundingClientRect !== "function" ||
    typeof window === "undefined"
  ) {
    return;
  }
  const margin = 8;
  const gap = 8;
  const triggerRect = trigger.getBoundingClientRect();
  const tipRect = tooltip.getBoundingClientRect();
  const viewportWidth = Number.isFinite(window.innerWidth) ? window.innerWidth : 0;
  const viewportHeight = Number.isFinite(window.innerHeight) ? window.innerHeight : 0;
  if (viewportWidth <= 0 || viewportHeight <= 0) {
    return;
  }
  let left = triggerRect.right + gap;
  if (left + tipRect.width + margin > viewportWidth) {
    left = triggerRect.left - tipRect.width - gap;
  }
  left = Math.max(margin, Math.min(left, viewportWidth - tipRect.width - margin));
  let top = triggerRect.top;
  top = Math.max(margin, Math.min(top, viewportHeight - tipRect.height - margin));
  tooltip.style.transform = "none";
  tooltip.style.left = `${Math.round(left)}px`;
  tooltip.style.top = `${Math.round(top)}px`;
}

export function createPowerPanel(
  model,
  {
    onClose = () => {},
    onUse = () => {},
    onMeditate = () => {},
    onPray = () => {},
    onGatherFire = () => {},
    onToggleFavorite = () => {},
  } = {},
) {
  const panelId = ++powerPanelInstanceSeq;
  let tooltipSeq = 0;
  let openTooltip = null;
  const tooltips = [];
  const pendingTimers = new Set();
  const section = card("powers-panel");
  section.setAttribute("role", "dialog");
  section.setAttribute("aria-label", "Képességek");
  let current = model;

  function clearPendingTimers() {
    for (const timer of pendingTimers) {
      clearTimeout(timer);
    }
    pendingTimers.clear();
  }

  function closeOtherTooltips(except) {
    for (const entry of tooltips) {
      if (entry !== except) {
        entry.close();
      }
    }
  }

  function cleanupTooltips() {
    clearPendingTimers();
    for (const entry of tooltips) {
      entry.close();
    }
    tooltips.length = 0;
    openTooltip = null;
  }

  section.addEventListener("keydown", (event) => {
    if (event?.key === "Escape" && openTooltip !== null) {
      openTooltip.close();
    }
  });

  function renderHeader() {
    const header = element("header", "powers-header");
    header.append(title("Képességek"));
    const schools = Array.isArray(current?.schools) ? current.schools : [];
    for (const school of schools) {
      if (school === null || typeof school !== "object") {
        continue;
      }
      const name = typeof school.name === "string" ? school.name : String(school.id ?? "");
      const degree = Number.isInteger(school.degree) && school.degree > 0
        ? `${school.degree}. fok`
        : "";
      const label = degree === "" ? name : `${name} · ${degree}`;
      if (label !== "") {
        header.append(element("span", "powers-school", label));
      }
    }
    const close = element("button", "powers-close", "Bezár");
    close.type = "button";
    close.addEventListener("click", () => onClose());
    header.append(close);
    section.append(header);
  }

  function renderPools() {
    const pools = Array.isArray(current?.pools) ? current.pools : [];
    for (const pool of pools) {
      if (pool === null || typeof pool !== "object") {
        continue;
      }
      const value = Number.isFinite(pool.current) ? pool.current : 0;
      const max = Number.isFinite(pool.max) ? pool.max : 0;
      const label = typeof pool.label === "string" ? pool.label : String(pool.id ?? "");
      const bar = element("div", "powers-pool");
      bar.setAttribute("role", "progressbar");
      bar.setAttribute("aria-label", `${label} pontok`);
      bar.setAttribute("aria-valuemin", "0");
      bar.setAttribute("aria-valuemax", String(max));
      bar.setAttribute("aria-valuenow", String(value));
      const track = element("div", "powers-pool-track");
      const fill = element("div", "powers-pool-fill");
      const ratio = max <= 0 ? 0 : Math.max(0, Math.min(1, value / max));
      fill.style.width = `${ratio * 100}%`;
      track.append(fill);
      bar.append(track, element("span", "powers-pool-value", `${value} / ${max} ${label}`));
      section.append(bar);
    }
  }

  function activeName(entry) {
    if (typeof entry?.name === "string" && entry.name !== "") {
      return entry.name;
    }
    const id = typeof entry?.id === "string" ? entry.id : "";
    const row = (current?.rows ?? []).find((candidate) => candidate.id === id);
    if (row !== undefined && typeof row.name === "string" && row.name !== "") {
      return row.name;
    }
    return id;
  }

  function renderActive() {
    const active = Array.isArray(current?.active) ? current.active : [];
    const pending =
      current?.pending !== null &&
      current?.pending !== undefined &&
      typeof current.pending === "object"
        ? current.pending
        : null;
    if (active.length === 0 && pending === null) {
      return;
    }
    const row = element("div", "powers-active");
    for (const entry of active) {
      if (entry === null || typeof entry !== "object") {
        continue;
      }
      const chip = element("span", "powers-active-chip");
      const name = activeName(entry);
      chip.textContent = `${name}${powerDurationText(entry)}`;
      if (typeof entry.detail === "string" && entry.detail !== "") {
        chip.title = entry.detail;
      }
      row.append(chip);
    }
    if (pending !== null) {
      const chip = element("span", "powers-active-chip powers-pending-chip", activeName(pending));
      row.append(chip);
    }
    if (row.children.length > 0) {
      section.append(row);
    }
  }

  function renderRow(row) {
    const max = Number.isInteger(row.max_intensity) && row.max_intensity > 0
      ? row.max_intensity
      : 1;
    let selected = Number.isInteger(row.default_intensity)
      ? Math.min(Math.max(1, row.default_intensity), max)
      : 1;
    const displayName = row.name ?? row.id ?? "";
    const item = element("div", "powers-row");
    item.setAttribute("data-power", row.id);
    if (row.enabled !== true) {
      item.classList.add("is-disabled");
    }

    const tipIndex = ++tooltipSeq;
    const tooltipId = `power-tip-${panelId}-${tipIndex}`;
    const anchorName = `--power-tip-${panelId}-${tipIndex}`;

    const trigger = element("button", "powers-row-icon-trigger");
    trigger.type = "button";
    trigger.setAttribute("interestfor", tooltipId);
    trigger.setAttribute("popovertarget", tooltipId);
    trigger.setAttribute("popovertargetaction", "show");
    trigger.setAttribute("aria-label", `${displayName} részletei`);
    trigger.setAttribute("aria-expanded", "false");
    setAnchorProperty(trigger, "anchor-name", "anchorName", anchorName);

    const iconPath = powerIconPath(row.id);
    if (iconPath !== null) {
      const icon = element("img", "powers-row-icon");
      icon.src = iconPath;
      icon.alt = "";
      trigger.append(icon);
    } else {
      const fallback = element("span", "powers-row-icon-fallback", powerMonogram(row));
      fallback.setAttribute("aria-hidden", "true");
      trigger.append(fallback);
    }

    const tooltip = element("div", "powers-row-tooltip");
    tooltip.id = tooltipId;
    tooltip.setAttribute("id", tooltipId);
    tooltip.setAttribute("popover", "hint");
    tooltip.setAttribute("role", "tooltip");
    setAnchorProperty(tooltip, "position-anchor", "positionAnchor", anchorName);

    tooltip.append(element("div", "powers-tooltip-title", displayName));

    const meta = element("div", "powers-row-meta");
    const actionNode = element("span", "powers-row-action-cost", actionText(row, selected));
    const delayedNode = element("span", "powers-row-delayed", delayedText(row, selected));
    const effectiveNode = element("span", "powers-row-effective", "");
    effectiveNode.title = EFFECTIVE_TITLE;
    if (Array.isArray(row.effective_e) && Number.isInteger(row.effective_e[selected - 1])) {
      effectiveNode.textContent = effectiveText(row.effective_e[selected - 1]);
    } else {
      effectiveNode.hidden = true;
    }
    meta.append(actionNode, delayedNode, effectiveNode);
    const poolEntry = Array.isArray(current?.pools)
      ? current.pools.find((entry) => entry !== null && entry?.id === row.pool) ?? null
      : null;
    const poolLabel =
      poolEntry !== null && typeof poolEntry.label === "string" && poolEntry.label !== ""
        ? poolEntry.label
        : row.pool;
    if (Number.isInteger(row.upkeep) && row.upkeep > 0) {
      meta.append(
        element(
          "span",
          "powers-row-upkeep",
          `Fenntartás: ${row.upkeep} ${poolLabel}/kör`,
        ),
      );
    }
    if (Number.isInteger(row.rest_rounds) && row.rest_rounds > 0) {
      meta.append(
        element("span", "powers-row-rest", `Pihenés: ${row.rest_rounds} kör`),
      );
    }
    tooltip.append(meta);
    if (typeof row.description === "string" && row.description !== "") {
      tooltip.append(element("p", "powers-row-description", row.description));
    }
    const previewEntries = Array.isArray(row.preview_list) ? row.preview_list : [];
    if (previewEntries.length > 0) {
      tooltip.append(
        element(
          "p",
          "powers-row-preview",
          `Érintettek: ${previewEntries.join(", ")}`,
        ),
      );
    }
    if (row.enabled !== true && typeof row.reason === "string" && row.reason !== "") {
      tooltip.append(element("p", "powers-row-reason", row.reason));
    }

    let closeTimer = null;
    function cancelClose() {
      if (closeTimer !== null) {
        clearTimeout(closeTimer);
        pendingTimers.delete(closeTimer);
        closeTimer = null;
      }
    }
    function isTooltipOpen() {
      return (
        (typeof tooltip.matches === "function" && tooltip.matches(":popover-open")) ||
        tooltip.classList.contains("is-open")
      );
    }
    function closeTooltip() {
      cancelClose();
      if (typeof tooltip.hidePopover === "function") {
        try {
          tooltip.hidePopover();
        } catch {}
      }
      tooltip.classList.remove("is-open");
      trigger.setAttribute("aria-expanded", "false");
      if (openTooltip === entry) {
        openTooltip = null;
      }
    }
    function openTooltipNow() {
      cancelClose();
      if (isTooltipOpen()) {
        openTooltip = entry;
        return;
      }
      closeOtherTooltips(entry);
      if (typeof tooltip.showPopover === "function") {
        try {
          tooltip.showPopover();
        } catch {
          tooltip.classList.add("is-open");
        }
      } else {
        tooltip.classList.add("is-open");
      }
      trigger.setAttribute("aria-expanded", "true");
      openTooltip = entry;
      if (!supportsAnchorPositioning()) {
        positionTooltipFallback(trigger, tooltip);
      }
    }
    function scheduleClose() {
      cancelClose();
      closeTimer = setTimeout(() => {
        pendingTimers.delete(closeTimer);
        closeTimer = null;
        closeTooltip();
      }, 120);
      pendingTimers.add(closeTimer);
    }
    const entry = { trigger, tooltip, close: closeTooltip };
    tooltips.push(entry);

    tooltip.addEventListener("beforetoggle", (event) => {
      if (event?.newState !== "open") {
        return;
      }
      if (typeof tooltip.popover === "string" && tooltip.popover !== "hint") {
        tooltip.popover = "auto";
      }
      closeOtherTooltips(entry);
      openTooltip = entry;
    });
    tooltip.addEventListener("toggle", (event) => {
      const isOpen = event?.newState === "open";
      trigger.setAttribute("aria-expanded", String(isOpen));
      if (isOpen) {
        openTooltip = entry;
        if (!supportsAnchorPositioning()) {
          positionTooltipFallback(trigger, tooltip);
        }
      } else {
        tooltip.classList.remove("is-open");
        if (openTooltip === entry) {
          openTooltip = null;
        }
      }
    });

    if (!supportsInterestFor()) {
      trigger.addEventListener("pointerenter", openTooltipNow);
      trigger.addEventListener("mouseenter", openTooltipNow);
      trigger.addEventListener("focus", openTooltipNow);
      trigger.addEventListener("pointerleave", scheduleClose);
      trigger.addEventListener("mouseleave", scheduleClose);
      trigger.addEventListener("blur", (event) => {
        if (!isInsideNode(tooltip, event?.relatedTarget)) {
          closeTooltip();
        }
      });
      trigger.addEventListener("keydown", (event) => {
        if (event?.key === "Escape") {
          closeTooltip();
        }
      });
      tooltip.addEventListener("pointerenter", cancelClose);
      tooltip.addEventListener("mouseenter", cancelClose);
      tooltip.addEventListener("pointerleave", scheduleClose);
      tooltip.addEventListener("mouseleave", scheduleClose);
      tooltip.addEventListener("keydown", (event) => {
        if (event?.key === "Escape") {
          closeTooltip();
        }
      });
    }

    const main = element("div", "powers-row-main");
    const head = element("div", "powers-row-head");
    head.append(element("span", "powers-row-name", displayName));
    const costNode = element("span", "powers-row-cost", "");
    setCostLabel(costNode, costText(row, selected));
    head.append(costNode);
    main.append(head);
    const runeRow = createRuneRow(row.runes, {
      element: row.element,
      school: row.school,
    });
    if (runeRow !== null) {
      main.append(runeRow);
    }

    const controls = element("div", "powers-row-controls");
    const stepper = element("div", "powers-intensity-stepper");
    const minus = element("button", "powers-intensity-minus", "−");
    minus.type = "button";
    const valueNode = element("span", "powers-intensity-value", String(selected));
    const plus = element("button", "powers-intensity-plus", "+");
    plus.type = "button";
    function setIntensity(next) {
      selected = Math.min(max, Math.max(1, next));
      valueNode.textContent = String(selected);
      minus.disabled = selected <= 1;
      plus.disabled = selected >= max;
      setCostLabel(costNode, costText(row, selected));
      actionNode.textContent = actionText(row, selected);
      delayedNode.textContent = delayedText(row, selected);
      if (Array.isArray(row.effective_e) && Number.isInteger(row.effective_e[selected - 1])) {
        effectiveNode.textContent = effectiveText(row.effective_e[selected - 1]);
        effectiveNode.hidden = false;
      } else {
        effectiveNode.textContent = "";
        effectiveNode.hidden = true;
      }
    }
    setIntensity(selected);
    minus.addEventListener("click", () => setIntensity(selected - 1));
    plus.addEventListener("click", () => setIntensity(selected + 1));
    stepper.append(minus, valueNode, plus);
    controls.append(stepper);
    const use = element("button", "powers-use-button", "Használ");
    use.type = "button";
    use.disabled = row.enabled !== true;
    if (row.enabled !== true) {
      use.setAttribute("aria-disabled", "true");
      if (typeof row.reason === "string" && row.reason !== "") {
        use.title = row.reason;
      }
    }
    use.addEventListener("click", () => {
      if (row.enabled !== true) {
        return;
      }
      use.title = "";
      onUse(row.id, selected);
    });
    controls.append(use);
    const fav = element(
      "button",
      "powers-fav-button",
      row.favorite === true ? "★" : "☆",
    );
    fav.type = "button";
    fav.title = row.favorite === true ? "Kedvenc eltávolítása" : "Kedvenc";
    fav.setAttribute("aria-pressed", String(row.favorite === true));
    fav.addEventListener("click", () => onToggleFavorite(row.id));
    controls.append(fav);

    item.append(trigger, tooltip, main, controls);
    return item;
  }

  function recoveryButton(entry, className, label, handler, reasonClass) {
    if (entry === null || entry === undefined || entry.shown !== true) {
      return null;
    }
    const button = element("button", className, label);
    button.type = "button";
    button.disabled = entry.available !== true;
    if (button.disabled) {
      button.setAttribute("aria-disabled", "true");
      if (typeof entry.reason === "string" && entry.reason !== "") {
        button.title = entry.reason;
      }
    }
    button.addEventListener("click", () => {
      if (entry.available === true) {
        handler();
      }
    });
    const wrapper = element("div", "powers-recovery-entry");
    wrapper.append(button);
    if (button.disabled && typeof entry.reason === "string" && entry.reason !== "") {
      wrapper.append(element("p", reasonClass, entry.reason));
    }
    return wrapper;
  }

  function renderRecovery() {
    const entries = [];
    const meditate = recoveryButton(
      current?.meditate ?? null,
      "powers-meditate-button",
      "Meditáció",
      onMeditate,
      "powers-meditate-reason",
    );
    if (meditate !== null) {
      entries.push(meditate);
    }
    const pray = recoveryButton(
      current?.pray ?? null,
      "powers-pray-button",
      "Ima",
      onPray,
      "powers-pray-reason",
    );
    if (pray !== null) {
      entries.push(pray);
    }
    const gather = recoveryButton(
      current?.gather_fire ?? null,
      "powers-gather-fire-button",
      "Tűzgyűjtés",
      onGatherFire,
      "powers-gather-fire-reason",
    );
    if (gather !== null) {
      entries.push(gather);
    }
    if (entries.length === 0) {
      return;
    }
    const row = element("div", "powers-recovery-buttons");
    for (const entry of entries) {
      row.append(entry);
    }
    section.append(row);
  }

  function render() {
    cleanupTooltips();
    section.replaceChildren();
    renderHeader();
    renderPools();
    renderActive();
    const groups = Array.isArray(current?.groups) ? current.groups : [];
    for (const group of groups) {
      if (group === null || typeof group !== "object") {
        continue;
      }
      const rows = Array.isArray(group.rows) ? group.rows : [];
      if (rows.length === 0) {
        continue;
      }
      section.append(element("h3", "powers-group-title", group.label ?? group.id ?? ""));
      for (const row of rows) {
        if (row !== null && typeof row === "object") {
          section.append(renderRow(row));
        }
      }
    }
    renderRecovery();
  }

  function update(next) {
    const previousScroll = Number.isFinite(section.scrollTop) ? section.scrollTop : 0;
    current = next;
    render();
    if (Number.isFinite(section.scrollTop)) {
      section.scrollTop = previousScroll;
    }
  }

  render();
  return { element: section, update };
}
