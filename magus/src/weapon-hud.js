import { weaponFallbackSymbol } from "./weapon-models.js";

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

function button(className, text) {
  const node = element("button", className, text);
  node.type = "button";
  return node;
}

function windowClass(win) {
  const names = ["weapon-window"];
  if (win.state === "two_handed") {
    names.push("is-two-handed");
  }
  if (win.state === "empty") {
    names.push("is-empty");
  }
  return names.join(" ");
}

export function createWeaponHud(
  container,
  { weaponIcon = () => null, onDraw = () => {}, onStance = () => {}, onRage = () => {} } = {},
) {
  let currentModel = null;
  let openHand = null;

  function renderThumb(win) {
    const thumb = element("div", "weapon-thumb");
    const icon = win.weapon ? weaponIcon(win.weapon) : null;
    if (typeof icon === "string" && icon.length > 0) {
      const image = element("img");
      image.setAttribute("alt", "");
      image.src = icon;
      thumb.append(image);
      return thumb;
    }
    const empty = win.state === "empty" || win.state === "two_handed" || !win.weapon;
    thumb.append(
      element("span", "weapon-thumb-symbol", empty ? "" : weaponFallbackSymbol(win.weapon)),
    );
    return thumb;
  }

  function renderCard(win) {
    const wrapper = element("div", windowClass(win));
    const isOpen = openHand === win.hand && win.picker.length > 0;
    const card = button("weapon-card");
    card.disabled = !win.enabled || win.state === "two_handed";
    card.setAttribute("aria-expanded", String(isOpen));
    card.setAttribute("aria-label", `${win.label}: ${win.weapon?.name ?? win.stateText}`);
    card.append(element("span", "weapon-hand-label", win.label));
    card.append(renderThumb(win));
    const meta = element("div", "weapon-meta");
    meta.append(element("span", "weapon-name", win.weapon?.name ?? win.stateText));
    if (win.gripLabel) {
      meta.append(element("span", "weapon-grip", win.gripLabel));
    }
    const stats = element("div", "weapon-stats");
    for (const stat of win.stats) {
      stats.append(element("span", "weapon-stat", `${stat.label} ${stat.value}`));
    }
    meta.append(stats);
    if (win.effectiveText) {
      meta.append(element("span", "weapon-effective", win.effectiveText));
    }
    if (win.stateText && win.weapon) {
      meta.append(element("span", "weapon-state", win.stateText));
    }
    card.append(meta);
    card.addEventListener("click", () => {
      if (!win.enabled || win.state === "two_handed") {
        return;
      }
      openHand = openHand === win.hand ? null : win.hand;
      render();
    });
    wrapper.append(card);
    if (isOpen) {
      const picker = element("div", "weapon-picker");
      for (const option of win.picker) {
        const choice = button("weapon-picker-option", option.label);
        choice.disabled = !option.legal || !win.enabled;
        choice.title = option.reason ?? "";
        choice.addEventListener("click", () => {
          if (!option.legal || !win.enabled) {
            return;
          }
          openHand = null;
          render();
          onDraw(option.slot, option.off_slot);
        });
        picker.append(choice);
      }
      wrapper.append(picker);
    }
    return wrapper;
  }

  function renderStances(model) {
    const stances = model.stances;
    if (stances?.visible !== true) {
      return null;
    }
    const controls = element("div", "stance-controls");
    const current = stances.current ?? null;
    for (const slot of Array.isArray(stances.defenceSlots) ? stances.defenceSlots : []) {
      const defence = button("stance-defence-button", slot.label);
      const pressed = current !== null && slot.slot === current.defenceSlot;
      defence.setAttribute("aria-pressed", String(pressed));
      defence.disabled = !model.controlsEnabled || current === null;
      defence.addEventListener("click", () => {
        if (!model.controlsEnabled || current === null) {
          return;
        }
        onStance(current.stance, slot.slot);
      });
      controls.append(defence);
    }
    for (const opt of Array.isArray(stances.options) ? stances.options : []) {
      const stance = button(
        opt.active ? "stance-button is-active" : "stance-button",
        opt.label,
      );
      stance.setAttribute("aria-pressed", String(opt.active === true));
      stance.disabled = !opt.legal || !model.controlsEnabled;
      stance.title = opt.reason ?? "";
      stance.addEventListener("click", () => {
        if (!opt.legal || !model.controlsEnabled) {
          return;
        }
        onStance(opt.stance, opt.defenceSlot);
      });
      controls.append(stance);
    }
    return controls;
  }

  function renderRage(model) {
    const rage = model.rage;
    if (rage?.visible !== true) {
      return null;
    }
    const node = button(rage.active ? "rage-button is-active" : "rage-button", rage.label);
    node.disabled = !rage.enabled;
    node.title = rage.tooltip ?? rage.reason ?? "";
    node.addEventListener("click", () => {
      if (!rage.enabled) {
        return;
      }
      onRage();
    });
    return node;
  }

  function render() {
    if (currentModel === null) {
      return;
    }
    container.replaceChildren();
    const cards = element("div", "weapon-cards");
    for (const win of Array.isArray(currentModel.windows) ? currentModel.windows : []) {
      cards.append(renderCard(win));
    }
    container.append(cards);
    const stances = renderStances(currentModel);
    if (stances !== null) {
      container.append(stances);
    }
    const rage = renderRage(currentModel);
    if (rage !== null) {
      container.append(rage);
    }
  }

  function update(model) {
    currentModel = model ?? null;
    if (currentModel === null) {
      openHand = null;
      container.hidden = true;
      container.replaceChildren();
      return;
    }
    container.hidden = false;
    render();
  }

  function closePickers() {
    if (openHand === null) {
      return;
    }
    openHand = null;
    render();
  }

  function dispose() {
    currentModel = null;
    openHand = null;
    container.replaceChildren();
    container.hidden = true;
  }

  return { update, closePickers, dispose };
}
