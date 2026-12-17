import { partyErrors, raceName } from "./mission-model.js";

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

export function createPartyPanel(rules, onStart) {
  const section = card("mission-party");
  section.append(title("Csapat összeállítása"));

  const roster = Array.isArray(rules?.roster) ? rules.roster : [];
  const selected = new Set(Array.isArray(rules?.default_selection) ? rules.default_selection : []);
  let scout = [...selected][0] ?? roster[0]?.id ?? "";

  const list = element("div", "mission-roster");
  const checks = new Map();
  for (const hero of roster) {
    const label = element("label", "mission-hero");
    const check = element("input");
    check.type = "checkbox";
    check.value = hero.id;
    check.checked = selected.has(hero.id);
    const body = element("div", "mission-hero-body");
    body.append(element("span", "mission-hero-name", hero.name ?? hero.id));
    if (hero.race) {
      body.append(element("span", "mission-hero-race", raceName(hero.race)));
    }
    appendText(body, hero.bio, "mission-hero-bio");
    check.addEventListener("change", () => {
      if (check.checked) {
        selected.add(hero.id);
      } else {
        selected.delete(hero.id);
      }
      if (!selected.has(scout)) {
        scout = [...selected][0] ?? "";
      }
      syncScout();
      refreshErrors();
    });
    checks.set(hero.id, check);
    label.append(check, body);
    list.append(label);
  }
  section.append(list);

  const scoutField = element("fieldset", "mission-scout");
  scoutField.append(element("legend", "mission-scout-legend", "Felderítő"));
  const radios = new Map();
  for (const hero of roster) {
    const label = element("label", "mission-scout-option");
    const radio = element("input");
    radio.type = "radio";
    radio.name = "mission-scout";
    radio.value = hero.id;
    radio.checked = hero.id === scout;
    radio.addEventListener("change", () => {
      if (radio.checked) {
        scout = hero.id;
        refreshErrors();
      }
    });
    radios.set(hero.id, radio);
    label.append(radio, element("span", "mission-scout-name", hero.name ?? hero.id));
    scoutField.append(label);
  }
  section.append(scoutField);

  const hints = element("ul", "mission-errors");
  const engineError = element("p", "mission-error");
  section.append(hints, engineError);

  const start = element("button", "mission-start", "Indulás");
  start.type = "button";
  start.addEventListener("click", () => {
    engineError.textContent = "";
    onStart({ party: [...selected], scout });
  });
  section.append(start);

  function syncScout() {
    for (const [id, radio] of radios) {
      radio.checked = id === scout;
    }
  }

  function refreshErrors() {
    hints.replaceChildren();
    for (const message of partyErrors(rules, [...selected], scout)) {
      hints.append(element("li", "mission-error-item", message));
    }
  }

  function showError(message) {
    engineError.textContent = typeof message === "string" ? message : "";
  }

  refreshErrors();

  return {
    element: section,
    start() {
      engineError.textContent = "";
      onStart({ party: [...selected], scout });
    },
    showError,
  };
}

export function createBriefingPanel(briefing, onAccept) {
  const section = card("mission-briefing");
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
  const back = element("button", "mission-back", "Vissza a kezdőképernyőre");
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
    section.append(element("h3", "mission-inventory-group", "Gyógyitalok"));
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
