import { formatWeaponStats, partyErrors, raceName, requiredHeroIds } from "./mission-model.js";

const BARK_MS = 3200;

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

function appendText(parent, text, className) {
  if (typeof text !== "string" || text === "") {
    return;
  }
  parent.append(element("p", className, text));
}

export function createBarkToast(container) {
  const node = element("div", "mission-bark");
  node.setAttribute("role", "status");
  node.hidden = true;
  container.append(node);
  let timer = null;

  function hide() {
    node.hidden = true;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function show(text) {
    if (typeof text !== "string" || text === "") {
      return;
    }
    node.textContent = text;
    node.hidden = false;
    if (timer !== null) {
      clearTimeout(timer);
    }
    timer = setTimeout(hide, BARK_MS);
  }

  return { element: node, show, hide };
}

export function createMissionSelectorPanel(missions, onSelect) {
  const grid = element("div", "mission-grid");
  const entries = Array.isArray(missions) ? missions : [];
  for (const mission of entries) {
    const item = element("article", "mission-select-card");
    if (typeof mission?.cover === "string" && mission.cover !== "") {
      const cover = element("img", "mission-select-cover");
      cover.src = mission.cover;
      cover.alt =
        typeof mission.cover_alt === "string" && mission.cover_alt !== ""
          ? mission.cover_alt
          : (mission.title ?? mission.id ?? "");
      cover.decoding = "async";
      item.append(cover);
    }
    const heading = element("h3", "mission-select-title");
    const trigger = element("button", "mission-select-trigger", mission?.title ?? mission?.id ?? "");
    trigger.type = "button";
    trigger.addEventListener("click", () => onSelect(mission));
    heading.append(trigger);
    item.append(heading);
    const teaser =
      typeof mission?.teaser === "string" && mission.teaser !== ""
        ? mission.teaser
        : typeof mission?.subtitle === "string"
          ? mission.subtitle
          : "";
    if (teaser !== "") {
      item.append(element("p", "mission-select-teaser", teaser));
    }
    grid.append(item);
  }
  return { element: grid };
}

export function createPartyPanel(rules, onStart) {
  const section = card("mission-party");
  section.append(title("Csapat összeállítása"));
  const minimum = rules?.min_size ?? 0;
  const maximum = rules?.max_size ?? 3;
  const range = minimum === maximum ? `${minimum}` : `${minimum}–${maximum}`;
  const suffix = maximum > 1 ? ", és jelöld ki a felderítőt." : ".";
  section.append(element("p", "mission-hint", `Válassz ${range} hőst a küldetéshez${suffix}`));

  const roster = Array.isArray(rules?.roster) ? rules.roster : [];
  const heroById = new Map(roster.map((hero) => [hero.id, hero]));
  const required = new Set(requiredHeroIds(rules));
  const maxSlots = Math.max(maximum, required.size);

  const party = [...required];
  const defaults = Array.isArray(rules?.default_selection) ? rules.default_selection : [];
  for (const id of defaults) {
    if (party.length >= maxSlots) {
      break;
    }
    if (!required.has(id) && !party.includes(id)) {
      party.push(id);
    }
  }
  let scout = party[0] ?? "";

  let previewStage = null;
  const previewCanvases = new Map();
  const list = element("div", "mission-roster");
  const cards = new Map();
  for (const hero of roster) {
    const canvas = document.createElement("canvas");
    canvas.className = "hero-preview-canvas";
    canvas.width = 136;
    canvas.height = 160;
    previewCanvases.set(hero.id, canvas);
    const node = element("article", "mission-hero-card");
    node.setAttribute("role", "button");
    node.tabIndex = 0;
    node.addEventListener("click", () => toggleHero(hero));
    node.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggleHero(hero);
      }
    });
    cards.set(hero.id, node);
    list.append(node);
  }
  section.append(list);

  const dock = element("div", "party-dock");
  const dockTitle = element("h3", "party-dock-title");
  dock.append(dockTitle);
  const slots = element("div", "party-slots");
  dock.append(slots);

  const footer = element("div", "party-dock-footer");
  const hints = element("ul", "mission-errors");
  const engineError = element("p", "mission-error");
  const start = element("button", "mission-start", "Indulás");
  start.type = "button";
  start.addEventListener("click", () => {
    engineError.textContent = "";
    onStart({ party: [...party], scout });
  });
  footer.append(hints, engineError, start);
  dock.append(footer);
  section.append(dock);

  function removeHero(heroId) {
    const index = party.indexOf(heroId);
    if (index < 0) {
      return;
    }
    party.splice(index, 1);
    if (scout === heroId) {
      scout = party[0] ?? "";
    }
  }

  function toggleHero(hero) {
    if (required.has(hero.id)) {
      return;
    }
    if (party.includes(hero.id)) {
      removeHero(hero.id);
    } else if (party.length < maxSlots) {
      party.push(hero.id);
    } else {
      return;
    }
    if (!party.includes(scout)) {
      scout = party[0] ?? "";
    }
    render();
  }

  function statPill(label, value) {
    const pill = element("span", "hero-stat");
    pill.append(element("span", "hero-stat-label", label));
    pill.append(element("span", "hero-stat-value", String(value)));
    return pill;
  }

  function renderCard(hero) {
    const node = cards.get(hero.id);
    const selected = party.includes(hero.id);
    const isRequired = required.has(hero.id);
    const isFull = !selected && party.length >= maxSlots;
    node.className = "mission-hero-card";
    if (selected) {
      node.classList.add("is-selected");
    }
    if (isRequired) {
      node.classList.add("is-required");
    }
    if (isFull) {
      node.classList.add("is-full");
    }
    node.setAttribute("aria-pressed", selected ? "true" : "false");

    const canvas = previewCanvases.get(hero.id);
    if (previewStage !== null) {
      previewStage.attachCanvas(hero.id, canvas);
    }
    const visual = element("div", "hero-card-visual");
    visual.append(canvas);
    const info = element("div", "hero-card-info");

    const header = element("div", "hero-card-header");
    header.append(element("h3", "mission-hero-name", hero.name ?? hero.id));
    if (hero.race) {
      header.append(element("span", "mission-hero-race", raceName(hero.race)));
    }
    if (Number.isInteger(hero.level)) {
      header.append(element("span", "hero-level-badge", `${hero.level}. sz.`));
    }
    const status = isRequired ? "Kötelező" : selected ? "Csapatban" : "+ Hozzáadás";
    header.append(element("span", "hero-card-status", status));
    info.append(header);

    if (typeof hero.bio === "string" && hero.bio !== "") {
      info.append(element("p", "mission-hero-bio", hero.bio));
    }

    if (hero.combat || hero.max_ep !== undefined) {
      const grid = element("div", "hero-stat-grid");
      if (hero.max_ep !== undefined) {
        grid.append(statPill("Ép", hero.max_ep));
      }
      if (hero.max_fp !== undefined) {
        grid.append(statPill("Fp", hero.max_fp));
      }
      if (hero.combat?.ke !== undefined) {
        grid.append(statPill("KÉ", hero.combat.ke));
      }
      if (hero.combat?.te !== undefined) {
        grid.append(statPill("TÉ", hero.combat.te));
      }
      if (hero.combat?.ve !== undefined) {
        grid.append(statPill("VÉ", hero.combat.ve));
      }
      if (hero.combat?.ce !== undefined) {
        grid.append(statPill("CÉ", hero.combat.ce));
      }
      if (grid.childElementCount > 0) {
        info.append(grid);
      }
    }

    if (hero.armor) {
      info.append(
        element(
          "p",
          "hero-armor-line",
          `Páncél: ${hero.armor.name} (SFÉ ${hero.armor.sfe}, MGT ${hero.armor.mgt})`,
        ),
      );
    }

    if (Array.isArray(hero.weapons) && hero.weapons.length > 0) {
      const weapons = element("div", "hero-weapons");
      for (const weapon of hero.weapons) {
        const row = element("div", "hero-weapon-row");
        row.append(element("span", "hero-weapon-name", weapon.name ?? weapon.id ?? "—"));
        row.append(element("span", "hero-weapon-stats", formatWeaponStats(weapon)));
        weapons.append(row);
      }
      info.append(weapons);
    }

    node.replaceChildren(visual, info);
  }

  function slotSummary(hero) {
    const parts = [];
    if (hero.max_ep !== undefined) {
      parts.push(`Ép ${hero.max_ep}`);
    }
    if (hero.max_fp !== undefined) {
      parts.push(`Fp ${hero.max_fp}`);
    }
    if (hero.combat?.te !== undefined) {
      parts.push(`TÉ ${hero.combat.te}`);
    }
    if (hero.combat?.ve !== undefined) {
      parts.push(`VÉ ${hero.combat.ve}`);
    }
    return parts.join(" · ");
  }

  function renderDock() {
    dockTitle.textContent = `Kiválasztott csapat (${party.length}/${maxSlots})`;
    slots.replaceChildren();
    for (let slotIndex = 0; slotIndex < maxSlots; slotIndex += 1) {
      const slot = element("div", "party-slot");
      const heroId = party[slotIndex] ?? null;
      if (heroId === null) {
        slot.classList.add("is-empty");
        slot.append(element("span", "party-slot-order", `${slotIndex + 1}. hely`));
        slot.append(element("span", "party-slot-empty", "Válassz hőst fentről"));
        slots.append(slot);
        continue;
      }
      const hero = heroById.get(heroId);
      const isLocked = required.has(heroId);
      const isScout = heroId === scout;
      slot.classList.add("is-filled");
      if (isLocked) {
        slot.classList.add("is-locked");
      }
      if (isScout) {
        slot.classList.add("is-scout");
      }

      slot.append(
        element("span", "party-slot-order", isLocked ? "Kötelező" : `${slotIndex + 1}. hely`),
      );

      const identity = element("div", "party-slot-identity");
      const iconUrl = previewStage?.iconFor(heroId) ?? null;
      const displayName = hero?.name ?? heroId;
      if (iconUrl !== null) {
        const icon = document.createElement("img");
        icon.className = "party-slot-icon";
        icon.src = iconUrl;
        icon.alt = displayName;
        icon.width = 44;
        icon.height = 44;
        identity.append(icon);
      } else {
        identity.append(
          element(
            "span",
            "party-slot-icon-fallback",
            String(displayName).slice(0, 1).toUpperCase(),
          ),
        );
      }
      const meta = element("div", "party-slot-meta");
      meta.append(element("span", "party-slot-name", displayName));
      if (hero?.race) {
        meta.append(element("span", "party-slot-race", raceName(hero.race)));
      }
      identity.append(meta);
      slot.append(identity);

      if (hero) {
        const summary = slotSummary(hero);
        if (summary !== "") {
          slot.append(element("p", "party-slot-stats", summary));
        }
      }

      const actions = element("div", "party-slot-actions");
      if (maximum > 1) {
        const scoutButton = element(
          "button",
          "party-scout-btn",
          isScout ? "★ Felderítő" : "Legyen felderítő",
        );
        scoutButton.type = "button";
        if (isScout) {
          scoutButton.classList.add("is-active");
        }
        scoutButton.setAttribute("aria-pressed", isScout ? "true" : "false");
        scoutButton.addEventListener("click", () => {
          scout = heroId;
          render();
        });
        actions.append(scoutButton);
      }

      if (!isLocked) {
        const removeButton = element("button", "party-remove-btn", "×");
        removeButton.type = "button";
        removeButton.setAttribute("aria-label", "Eltávolítás");
        removeButton.addEventListener("click", () => {
          removeHero(heroId);
          render();
        });
        actions.append(removeButton);
      }
      slot.append(actions);
      slots.append(slot);
    }
  }

  function render() {
    for (const hero of roster) {
      renderCard(hero);
    }
    renderDock();
    hints.replaceChildren();
    const errors = partyErrors(rules, [...party], scout);
    for (const message of errors) {
      hints.append(element("li", "mission-error-item", message));
    }
    start.disabled = errors.length > 0;
  }

  function showError(message) {
    engineError.textContent = typeof message === "string" ? message : "";
  }

  function setPreviewStage(stage) {
    previewStage = stage;
    for (const [heroId, canvas] of previewCanvases) {
      previewStage?.attachCanvas(heroId, canvas);
    }
    renderDock();
  }

  render();

  return {
    element: section,
    start() {
      engineError.textContent = "";
      onStart({ party: [...party], scout });
    },
    showError,
    setPreviewStage,
  };
}

export function createBriefingPanel(briefing, onAccept) {
  const section = card("mission-briefing");
  if (typeof briefing?.cover === "string" && briefing.cover !== "") {
    const cover = element("img", "mission-briefing-cover");
    cover.src = briefing.cover;
    cover.alt = typeof briefing.cover_alt === "string" ? briefing.cover_alt : (briefing?.title ?? "");
    cover.fetchPriority = "high";
    cover.decoding = "async";
    section.append(cover);
  }
  section.append(title(briefing?.title ?? ""));
  appendText(section, briefing?.patron, "mission-patron");
  appendText(section, briefing?.hook, "mission-hook");
  appendText(section, briefing?.objective, "mission-objective");
  appendText(section, briefing?.night_warning, "mission-warning");
  const accept = element("button", "mission-accept", "Elfogadom");
  accept.type = "button";
  accept.addEventListener("click", onAccept);
  section.append(accept);
  return { element: section };
}

export function createHintPanel(hint, onAccept) {
  const section = card("mission-hint-card");
  section.setAttribute("role", "dialog");
  section.setAttribute("aria-modal", "true");
  section.setAttribute("aria-label", hint?.title ?? "Tipp");
  section.append(title(hint?.title ?? ""));
  appendText(section, hint?.text, "mission-hint-text");
  const accept = element("button", "mission-hint-accept", "Értem");
  accept.type = "button";
  accept.addEventListener("click", onAccept);
  section.append(accept);
  return {
    element: section,
    focus() {
      accept.focus?.();
    },
  };
}

export function createDebriefPanel(view, onBack) {
  const section = card("mission-debrief");
  section.append(title(view.title));
  appendText(section, view.headline, "mission-debrief-headline");
  appendText(section, view.text, "mission-debrief-text");
  section.append(element("p", "mission-money-line", view.money));
  if (view.modifiers.length > 0) {
    const list = element("ul", "mission-modifiers");
    for (const modifier of view.modifiers) {
      const item = element("li", "mission-modifier");
      item.append(element("span", "mission-modifier-title", modifier.title ?? modifier.id ?? ""));
      appendText(item, modifier.text, "mission-modifier-text");
      if (Number.isInteger(modifier.bonus_silver) && modifier.bonus_silver > 0) {
        item.append(element("span", "mission-modifier-bonus", `+${modifier.bonus_silver}`));
      }
      list.append(item);
    }
    section.append(list);
  }
  const back = element("button", "mission-back", "Vissza a küldetésekhez");
  back.type = "button";
  back.addEventListener("click", onBack);
  section.append(back);
  return { element: section };
}

export function createInventoryPanel(view, onClose, onDrink = null) {
  const section = card("mission-inventory");
  section.setAttribute("role", "dialog");
  section.setAttribute("aria-label", "Felszerelés");
  let current = view;
  let reading = null;

  function closeButton() {
    const close = element("button", "mission-inventory-close", "Bezár");
    close.type = "button";
    close.addEventListener("click", onClose);
    return close;
  }

  function renderLetter(item) {
    section.replaceChildren(title(item.name));
    section.append(element("div", "mission-letter-text", item.text));
    const back = element("button", "mission-letter-back", "Vissza");
    back.type = "button";
    back.addEventListener("click", () => {
      reading = null;
      render();
    });
    const actions = element("div", "mission-inventory-actions");
    actions.append(back, closeButton());
    section.append(actions);
  }

  function renderPotions() {
    const heroes = Array.isArray(current.potions) ? current.potions : [];
    if (heroes.length === 0) {
      return;
    }
    section.append(element("h3", "mission-inventory-group", "Gyógyitalok (kattints az iváshoz)"));
    for (const hero of heroes) {
      const entry = element("div", "mission-inventory-potions");
      entry.append(element("span", "mission-inventory-hero-name", hero.name));
      const buttons = element("div", "mission-potion-buttons");
      for (const option of hero.tiers) {
        const button = element(
          "button",
          "mission-potion-button",
          `${option.label} (${option.count})`,
        );
        button.type = "button";
        button.disabled = !option.enabled;
        if (!option.enabled && typeof option.reason === "string" && option.reason !== "") {
          button.title = option.reason;
        }
        button.addEventListener("click", () => {
          if (!option.enabled || typeof onDrink !== "function") {
            return;
          }
          onDrink(hero.id, option.tier);
        });
        buttons.append(button);
      }
      entry.append(buttons);
      section.append(entry);
    }
  }

  function renderList() {
    section.replaceChildren(title("Felszerelés"));
    section.append(element("p", "mission-money-line", current.money));
    if (current.empty) {
      section.append(element("p", "mission-inventory-empty", "Nincs nálatok semmi."));
    }
    for (const group of current.groups) {
      section.append(element("h3", "mission-inventory-group", group.title));
      const list = element("ul", "mission-inventory-list");
      for (const item of group.items) {
        const entry = element("li", "mission-inventory-item");
        if (item.text !== null) {
          const open = element("button", "mission-inventory-name is-readable", item.name);
          open.type = "button";
          open.addEventListener("click", () => {
            reading = item.id;
            render();
          });
          entry.append(open);
        } else {
          entry.append(element("span", "mission-inventory-name", item.name));
        }
        appendText(entry, item.description, "mission-inventory-description");
        list.append(entry);
      }
      section.append(list);
    }
    renderPotions();
    const actions = element("div", "mission-inventory-actions");
    actions.append(closeButton());
    section.append(actions);
  }

  function render() {
    const letter =
      reading === null
        ? null
        : current.groups.flatMap((group) => group.items).find((item) => item.id === reading && item.text !== null);
    if (letter) {
      renderLetter(letter);
    } else {
      reading = null;
      renderList();
    }
  }

  function update(next) {
    current = next;
    render();
  }

  render();
  return { element: section, update };
}
