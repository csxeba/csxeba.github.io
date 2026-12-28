export const HUD_DETAILS_LABELS = {
  closed: "Részletek",
  open: "Összecsukás",
};

export function abilityLabelClass(text) {
  const label = typeof text === "string" ? text : "";
  return label.length > 11 ? "ability-label is-long" : "ability-label";
}

export function hudDetailsState(open) {
  const isOpen = open === true;
  return {
    open: isOpen,
    className: isOpen ? "is-details-open" : "",
    label: isOpen ? HUD_DETAILS_LABELS.open : HUD_DETAILS_LABELS.closed,
    icon: isOpen ? "▴" : "⋯",
  };
}

export function createHudDetailsToggle(button, panel) {
  let open = false;

  function apply() {
    const state = hudDetailsState(open);
    if (panel !== null && panel !== undefined) {
      panel.classList?.toggle?.("is-details-open", state.open);
    }
    if (button !== null && button !== undefined) {
      button.setAttribute?.("aria-expanded", String(state.open));
      button.setAttribute?.("aria-label", state.label);
      button.title = state.label;
      button.textContent = state.icon;
    }
  }

  function setOpen(next) {
    open = next === true;
    apply();
  }

  if (button !== null && button !== undefined && typeof button.addEventListener === "function") {
    button.addEventListener("click", () => {
      setOpen(!open);
    });
  }
  apply();

  return {
    isOpen: () => open,
    toggle: () => setOpen(!open),
    close: () => setOpen(false),
  };
}
