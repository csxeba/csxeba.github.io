import { createCharacterSheetPanel } from "./character-sheet.js";
import { ornamentIconPath } from "./character-sheet-icons.js";
import { locationIconPath, mapBackgroundPath } from "./world-map-icons.js";
import {
  campaignFinishedView,
  campaignSaveModel,
  campaignSummary,
  heroSheetView,
  locationPins,
  lockedReasonText,
  nextCampaign,
  partySelection,
  previousPartyIds,
  previousPartySelection,
  roadPath,
  rosterEntries,
  themeOf,
  togglePartyMember,
  travelModel,
} from "./world-map-model.js";

const STATUS_LABELS = {
  available: "Elérhető",
  locked: "Zárolt",
  done: "Teljesítve",
};

function node(tag, className, text) {
  const created = document.createElement(tag);
  if (className) {
    created.className = className;
  }
  if (text !== undefined) {
    created.textContent = text;
  }
  return created;
}

function pushButton(className, text, onClick) {
  const created = node("button", className, text);
  created.type = "button";
  created.addEventListener("click", onClick);
  return created;
}

function decorativeImage(className, source) {
  const image = node("img", className);
  image.src = source;
  image.alt = "";
  image.decoding = "async";
  image.setAttribute("aria-hidden", "true");
  return image;
}

function createPinContent(pin) {
  const medallion = node("span", "world-map-pin-medallion");
  medallion.append(decorativeImage("world-map-pin-icon", locationIconPath(pin.icon)));
  if (pin.status === "done" || pin.status === "locked") {
    const badge = node(
      "span",
      `world-map-pin-badge is-${pin.status}`,
      pin.status === "done" ? "✓" : "•",
    );
    badge.setAttribute("aria-hidden", "true");
    medallion.append(badge);
  }
  return [medallion, node("span", "world-map-pin-label", pin.name)];
}

function createMapBackdrop(pins) {
  if (typeof document.createElementNS !== "function") {
    return null;
  }
  const drawing = roadPath(pins);
  if (drawing === "") {
    return null;
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "world-map-drawing");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", drawing);
  path.setAttribute("class", "world-map-path world-map-road");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.2");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  const halo = document.createElementNS("http://www.w3.org/2000/svg", "path");
  halo.setAttribute("d", drawing);
  halo.setAttribute("class", "world-map-path world-map-path-halo");
  halo.setAttribute("fill", "none");
  halo.setAttribute("stroke-linecap", "round");
  halo.setAttribute("stroke-linejoin", "round");
  svg.append(halo, path);
  return svg;
}

export function createWorldMap({
  container = null,
  onTravel = () => {},
  onSave = () => {},
  onContinue = () => {},
  onOpenHero = () => {},
  onBack = () => {},
  onLevelUpPreview = () => {},
  onLevelUpCommit = () => {},
} = {}) {
  let state = null;
  let selectedLocationId = null;
  let selectedByUser = false;
  let selectedParty = [];
  let appliedPreviousKey = null;
  let currentError = "";
  let currentStatus = "";
  let selectedSheetHeroId = null;
  let partyNotice = "";

  const root = node("section", "world-map-panel");
  root.setAttribute("aria-label", "Kampánytérkép");
  const content = node("div", "world-map-content");
  root.append(content);
  for (const corner of ["tr", "bl"]) {
    root.append(
      decorativeImage(`codex-ornament codex-ornament-${corner}`, ornamentIconPath(corner)),
    );
  }
  if (container !== null && typeof container.append === "function") {
    container.append(root);
  }

  const sheetPanel = createCharacterSheetPanel({
    container: root,
    onLevelUpPreview: (heroId, selection) => onLevelUpPreview(heroId, selection),
    onLevelUpCommit: (heroId, selection) => onLevelUpCommit(heroId, selection),
    onSelectHero: (heroId) => {
      selectedSheetHeroId = heroId;
    },
  });

  function setSelectedLocation(locationId) {
    selectedLocationId = locationId;
    partyNotice = "";
  }

  function openHero(heroId) {
    if (state === null) {
      return;
    }
    selectedSheetHeroId = heroId;
    sheetPanel.open(heroSheetView(state, heroId));
    if (typeof onOpenHero === "function") {
      onOpenHero(heroId);
    }
  }

  function previousKeyFor(nextState) {
    const campaign = typeof nextState?.campaign === "string" ? nextState.campaign : "";
    return `${campaign}|${previousPartyIds(nextState).join("|")}`;
  }

  function applyPreviousParty(cap) {
    selectedParty =
      previousPartyIds(state).length > 0
        ? previousPartySelection(state, cap)
        : partySelection(state, []);
  }

  function render() {
    content.replaceChildren();
    if (state === null) {
      content.append(node("p", "world-map-empty", "A kampány betöltése…"));
      if (currentError !== "") {
        const error = node("p", "world-map-error", currentError);
        error.setAttribute("role", "alert");
        content.append(error);
      }
      content.append(pushButton("world-map-back", "Vissza", () => onBack()));
      return;
    }
    const summary = campaignSummary(state);
    const pins = locationPins(state);
    const roster = rosterEntries(state);
    const save = campaignSaveModel(state);
    const following = nextCampaign(state);
    const finished = campaignFinishedView(state);
    const currentSelection = pins.find((pin) => pin.id === selectedLocationId) ?? null;
    if (
      currentSelection === null ||
      (!selectedByUser && currentSelection.status !== "available")
    ) {
      const available = pins.filter((pin) => pin.status === "available");
      selectedLocationId = available.length > 0 ? available[0].id : null;
      selectedByUser = false;
    }
    const chosenLocation = pins.find((pin) => pin.id === selectedLocationId) ?? null;
    const previousKey = previousKeyFor(state);
    if (previousKey !== appliedPreviousKey) {
      appliedPreviousKey = previousKey;
      applyPreviousParty(chosenLocation?.maxSize ?? null);
    } else {
      selectedParty = partySelection(state, selectedParty);
    }
    const maxSize = chosenLocation?.maxSize ?? null;
    if (Number.isInteger(maxSize) && maxSize > 0 && selectedParty.length > maxSize) {
      const protagonist = roster.find((hero) => hero.protagonist)?.id ?? null;
      const kept = selectedParty.slice(0, maxSize);
      if (protagonist !== null && !kept.includes(protagonist)) {
        kept[kept.length - 1] = protagonist;
      }
      const keptSet = new Set(kept);
      selectedParty = roster.map((hero) => hero.id).filter((id) => keptSet.has(id));
    }
    if (!Number.isInteger(maxSize) || maxSize <= 0) {
      partyNotice = "";
    }
    const partyLimitText =
      Number.isInteger(maxSize) && maxSize > 0
        ? `Ide legfeljebb ${maxSize} hős mehet.`
        : "";
    const header = node("header", "world-map-header");
    header.append(node("h2", "world-map-title", summary.title));
    const itemsText = summary.items.length > 0 ? summary.items.join(", ") : "Nincs tárgy";
    const summaryLine = node(
      "p",
      "world-map-summary",
      [summary.karmaLabel, `Ezüst: ${summary.silver}`, `Tárgyak: ${itemsText}`]
        .filter((part) => typeof part === "string" && part !== "")
        .join(" · "),
    );
    header.append(summaryLine);
    content.append(header);

    const mapColumn = node("div", "world-map-map-column");
    const surface = node("div", `world-map-surface theme-${themeOf(state)}`);
    surface.setAttribute("role", "group");
    surface.setAttribute("aria-label", "A kampány helyszínei");
    surface.append(decorativeImage("world-map-bg", mapBackgroundPath(state)));
    const backdrop = createMapBackdrop(pins);
    if (backdrop !== null) {
      surface.append(backdrop);
    }
    for (const pin of pins) {
      const pinButton = pushButton("world-map-pin", undefined, () => activatePin(pin));
      pinButton.append(...createPinContent(pin));
      pinButton.setAttribute("data-location", pin.id);
      pinButton.setAttribute("aria-label", `${pin.name} (${STATUS_LABELS[pin.status] ?? pin.status})`);
      pinButton.tabIndex = 0;
      pinButton.style.left = `${pin.pos[0]}%`;
      pinButton.style.top = `${pin.pos[1]}%`;
      pinButton.classList.add(`is-${pin.status}`);
      if (pin.id === selectedLocationId) {
        pinButton.classList.add("is-selected");
      }
      if (pin.status !== "available") {
        pinButton.setAttribute("aria-disabled", "true");
      }
      if (pin.reason !== null) {
        pinButton.title = pin.reason;
      }
      pinButton.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault?.();
          activatePin(pin);
        }
      });
      surface.append(pinButton);
    }
    mapColumn.append(surface);
    const lockedPins = pins.filter((pin) => pin.status === "locked" && pin.reason !== null);
    if (lockedPins.length > 0) {
      const lockedList = node("ul", "world-map-locked-reasons");
      for (const pin of lockedPins) {
        lockedList.append(node("li", "world-map-locked-reason", lockedReasonText(pin.reason)));
      }
      mapColumn.append(lockedList);
    }
    content.append(mapColumn);

    const sideColumn = node("div", "world-map-side");
    const selectedPin = pins.find((pin) => pin.id === selectedLocationId) ?? null;
    const detail = node("div", "world-map-detail");
    detail.setAttribute("role", "status");
    if (finished !== null) {
      detail.append(node("h3", "world-map-finished-title", finished.title));
      if (finished.headline !== "") {
        detail.append(node("p", "world-map-finished-headline", finished.headline));
      }
      if (finished.fallen.length > 0) {
        detail.append(
          node("p", "world-map-fallen", `Elesett: ${finished.fallen.join(", ")}.`),
        );
      }
      if (finished.next !== null) {
        const nextButton = pushButton("world-map-continue is-primary", finished.next.label, () => {
          onContinue(finished.next.id);
        });
        detail.append(nextButton);
      } else if (finished.closing !== "") {
        detail.append(node("p", "world-map-thanks", finished.closing));
      }
    } else if (selectedPin !== null) {
      detail.append(node("h3", "world-map-detail-title", selectedPin.name));
      detail.append(
        node("p", "world-map-detail-status", STATUS_LABELS[selectedPin.status] ?? selectedPin.status),
      );
      if (selectedPin.teaser !== "") {
        detail.append(node("p", "world-map-teaser", selectedPin.teaser));
      }
      if (selectedPin.reason !== null) {
        detail.append(node("p", "world-map-pin-reason", selectedPin.reason));
      }
    } else {
      detail.append(node("p", "world-map-hint", "Válassz egy helyszínt a térképen."));
    }
    sideColumn.append(detail);

    const partySection = node("section", "world-map-party");
    partySection.setAttribute("aria-label", "Csapat");
    partySection.append(node("h3", "world-map-section-title", "Csapat"));
    if (finished === null) {
      partySection.append(
        node("p", "world-map-party-hint", "Kattints a társakra, akik veled tartanak."),
      );
    }
    const rosterList = node("div", "world-map-roster");
    for (const hero of roster) {
      const row = node("div", "world-map-hero");
      if (hero.id === selectedSheetHeroId) {
        row.classList.add("is-selected");
      }
      if (finished !== null) {
        row.append(node("span", "world-map-hero-name", hero.name));
        if (hero.className !== "") {
          row.append(node("span", "world-map-hero-class", hero.className));
        }
        if (hero.level !== null) {
          row.append(node("span", "world-map-hero-level", `${hero.level}. szint`));
        }
        if (hero.protagonist) {
          row.append(node("span", "world-map-hero-protagonist", "főhős"));
        }
        if (hero.canLevelUp) {
          row.append(node("span", "world-map-hero-levelup", "Szintlépés elérhető"));
        }
        const sheetButton = pushButton("world-map-sheet-button", "Karakterlap", () =>
          openHero(hero.id),
        );
        sheetButton.setAttribute("data-hero", hero.id);
        row.append(sheetButton);
        rosterList.append(row);
        continue;
      }
      const toggle = pushButton("world-map-hero-toggle", "", () => {
        const chosen = selectedParty.includes(hero.id);
        if (
          !chosen &&
          Number.isInteger(maxSize) &&
          maxSize > 0 &&
          selectedParty.length >= maxSize
        ) {
          partyNotice = `Ide legfeljebb ${maxSize} hős mehet.`;
          render();
          return;
        }
        partyNotice = "";
        selectedParty = togglePartyMember(state, selectedParty, hero.id);
        render();
      });
      const selected = selectedParty.includes(hero.id);
      toggle.setAttribute("aria-pressed", String(selected));
      toggle.setAttribute("aria-label", `${hero.name}${hero.protagonist ? " (főhős)" : ""}`);
      if (selected) {
        toggle.classList.add("is-selected");
      }
      toggle.append(node("span", "world-map-hero-name", hero.name));
      if (hero.className !== "") {
        toggle.append(node("span", "world-map-hero-class", hero.className));
      }
      if (hero.level !== null) {
        toggle.append(node("span", "world-map-hero-level", `${hero.level}. szint`));
      }
      if (hero.protagonist) {
        toggle.append(node("span", "world-map-hero-protagonist", "főhős"));
        toggle.setAttribute("aria-disabled", "true");
      }
      row.append(toggle);
      if (hero.canLevelUp) {
        row.append(node("span", "world-map-hero-levelup", "Szintlépés elérhető"));
      }
      const sheetButton = pushButton("world-map-sheet-button", "Karakterlap", () => openHero(hero.id));
      sheetButton.setAttribute("data-hero", hero.id);
      row.append(sheetButton);
      rosterList.append(row);
    }
    partySection.append(rosterList);
    if (finished === null) {
      if (partyLimitText !== "" && partyNotice !== partyLimitText) {
        partySection.append(node("p", "world-map-party-limit", partyLimitText));
      }
      if (partyNotice !== "") {
        const notice = node("p", "world-map-party-notice", partyNotice);
        notice.setAttribute("role", "status");
        partySection.append(notice);
      }
      const travel = travelModel(state, selectedLocationId, selectedParty);
      const travelButton = pushButton("world-map-travel", "Utazás", () => {
        if (travel.allowed && travel.pin !== null) {
          onTravel(travel.pin.id, travel.party);
        }
      });
      travelButton.disabled = !travel.allowed;
      if (travel.reason !== null) {
        travelButton.title = travel.reason;
      }
      partySection.append(travelButton);
      if (
        travel.reason !== null &&
        travel.pin !== null &&
        travel.pin.status === "available"
      ) {
        partySection.append(node("p", "world-map-travel-reason", travel.reason));
      }
    }
    sideColumn.append(partySection);
    content.append(sideColumn);

    const actions = node("div", "world-map-actions");
    const saveButton = pushButton("world-map-save", "Mentés", () => {
      if (save.allowed) {
        onSave();
      }
    });
    saveButton.disabled = !save.allowed;
    saveButton.title = save.reason ?? "";
    actions.append(saveButton);
    if (following !== null && finished === null) {
      const continueButton = pushButton("world-map-continue", following.label, () => {
        onContinue(following.id);
      });
      actions.append(continueButton);
    }
    const backButton = pushButton("world-map-back", "Vissza", () => onBack());
    actions.append(backButton);
    content.append(actions);

    if (currentStatus !== "") {
      const status = node("p", "world-map-status", currentStatus);
      status.setAttribute("role", "status");
      content.append(status);
    }
    if (currentError !== "") {
      const error = node("p", "world-map-error", currentError);
      error.setAttribute("role", "alert");
      content.append(error);
    }
  }

  function activatePin(pin) {
    selectedByUser = true;
    setSelectedLocation(pin.id);
    currentError = "";
    render();
  }

  function update(nextState) {
    if (state !== null && nextState !== null && typeof selectedLocationId === "string") {
      const before = (Array.isArray(state.locations) ? state.locations : []).find(
        (location) => location?.id === selectedLocationId,
      );
      const after = (Array.isArray(nextState.locations) ? nextState.locations : []).find(
        (location) => location?.id === selectedLocationId,
      );
      if (before?.status === "available" && after !== undefined && after?.status !== "available") {
        selectedLocationId = null;
        selectedByUser = false;
      }
    }
    state = nextState;
    currentError = "";
    partyNotice = "";
    if (state !== null) {
      currentStatus = "";
    }
    render();
    if (sheetPanel.isOpen()) {
      sheetPanel.update(heroSheetView(state, selectedSheetHeroId));
    }
  }

  function setError(text) {
    currentError = typeof text === "string" ? text : "";
    currentStatus = "";
    render();
  }

  function setStatus(text) {
    currentStatus = typeof text === "string" ? text : "";
    currentError = "";
    render();
  }

  function setLevelUpPreview(preview) {
    sheetPanel.setLevelUpPreview(preview);
  }

  function completeLevelUp() {
    sheetPanel.completeLevelUp();
  }

  function close() {
    sheetPanel.close();
  }

  render();
  return {
    element: root,
    update,
    setError,
    setStatus,
    setLevelUpPreview,
    completeLevelUp,
    openHero,
    close,
    isSheetOpen: () => sheetPanel.isOpen(),
  };
}
