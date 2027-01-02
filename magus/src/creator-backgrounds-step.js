import {
  CREATOR_ATTRIBUTE_ORDER,
  alignmentOptions,
  alignmentRecommendation,
  backgroundOptions,
  creatorPoints,
  currentClass,
  homelandOptions,
  religionOptions,
  setAlignmentFirst,
  setAlignmentSecond,
  setBackgroundAttribute,
  setHomeland,
  setReligion,
  stepBackground,
} from "./creator-model.js";

function node(tag, className, text) {
  const created = document.createElement(tag);
  if (className) {
    created.className = className;
  }
  if (text !== undefined) {
    created.textContent = text === null || text === undefined ? "" : String(text);
  }
  return created;
}

function button(className, text) {
  const created = node("button", className, text);
  created.type = "button";
  return created;
}

function optionSelect(className, options, value, placeholder) {
  const select = node("select", className);
  if (placeholder !== null) {
    const empty = node("option", "", placeholder);
    empty.value = "";
    select.append(empty);
  }
  for (const option of options) {
    const entry = node("option", "", option.name ?? option.id);
    entry.value = option.id ?? "";
    select.append(entry);
  }
  select.value = typeof value === "string" ? value : "";
  return select;
}

function originSection(title, className, options, value, placeholder, disabled, onChange) {
  const label = node("label", "creator-field creator-origin-field");
  label.append(node("span", "creator-field-label", title));
  const select = optionSelect(className, options, value, placeholder);
  select.disabled = disabled === true;
  select.addEventListener("change", () => onChange(select.value));
  label.append(select);
  return label;
}

export function renderBackgroundsStep({ editor, payload, draft, sendUpdate }) {
  editor.append(node("h3", "creator-step-title", "Háttér és eredet"));
  const points = creatorPoints(payload);
  const summary = node("div", "creator-points-box creator-background-summary");
  summary.append(
    node("span", "creator-points-row", `Hátralévő KAP most: ${points.kapRemaining ?? 0}`),
    node("span", "creator-points-row", `Hátterek költsége: ${points.backgroundCost ?? 0} KAP`),
    node("span", "creator-points-row", `Szintenként elosztható KAP: ${points.perLevelKap ?? 0}`),
  );
  editor.append(summary);

  const backgroundTitle = node("h4", "creator-subtitle", "Hátterek");
  editor.append(backgroundTitle);
  for (const option of backgroundOptions(payload)) {
    const selected = Number.isFinite(option.selected_points) ? option.selected_points : null;
    const card = node(
      "div",
      `creator-background-option${selected !== null ? " is-selected" : ""}`,
    );
    card.setAttribute("data-background", option.id ?? "");
    const head = node("div", "creator-background-head");
    head.append(node("strong", "creator-background-name", option.name ?? option.id ?? ""));
    card.append(
      head,
      node("p", "creator-background-description", option.description ?? option.effect ?? ""),
    );
    const costs = Array.isArray(option.costs) ? option.costs : [];
    const costText =
      costs.length === 0
        ? ""
        : costs.length === 1
          ? `${costs[0]} KAP`
          : `${costs[0]}–${costs[costs.length - 1]} KAP`;
    if (option.free === true) {
      head.append(node("span", "creator-background-cost", "Jár a kasztoddal"));
    } else if (costText !== "") {
      head.append(node("span", "creator-background-cost", costText));
    }
    if (option.available !== true) {
      const reason = node(
        "span",
        "creator-background-reason",
        option.availability_reason ?? "Ez a háttér most nem választható.",
      );
      reason.setAttribute("role", "note");
      card.append(reason);
    }
    if (option.available === true && option.free !== true) {
      const controls = node("div", "creator-background-controls");
      const minus = button("creator-step-minus creator-background-minus", "−");
      minus.disabled = selected === null;
      minus.addEventListener("click", () => sendUpdate(stepBackground(draft, option, -1)));
      const valueNode = node(
        "span",
        "creator-background-points",
        selected === null ? "0 KAP" : `${selected} KAP`,
      );
      const plus = button("creator-step-plus creator-background-plus", "+");
      plus.disabled = selected === null ? costs.length === 0 : !costs.some((value) => value > selected);
      plus.addEventListener("click", () => sendUpdate(stepBackground(draft, option, 1)));
      controls.append(minus, valueNode, plus);
      card.append(controls);
      if (option.requires_attribute === true) {
        const attributes = CREATOR_ATTRIBUTE_ORDER.map((id) => ({
          id,
          name: payload?.labels?.attributes?.[id] ?? id,
        }));
        const select = optionSelect(
          "creator-background-attribute",
          attributes,
          option.selected_attribute ?? "",
          "Válassz tulajdonságot…",
        );
        select.disabled = selected === null;
        select.addEventListener("change", () =>
          sendUpdate(setBackgroundAttribute(draft, option.id, select.value)),
        );
        card.append(select);
      }
    }
    editor.append(card);
  }

  const origins = node("div", "creator-origin-section");
  origins.append(node("h4", "creator-subtitle", "Származás"));
  origins.append(
    originSection(
      "Szülőföld",
      "creator-homeland-select",
      homelandOptions(payload),
      draft?.homeland ?? "",
      "Válassz szülőföldet…",
      false,
      (value) => sendUpdate(setHomeland(draft, value)),
    ),
  );
  const classData = currentClass(payload);
  const locked =
    (Array.isArray(classData?.gods) && classData.gods.length > 0) ||
    (Array.isArray(classData?.god_options) && classData.god_options.length > 0);
  const religionValue = locked ? (draft?.religion ?? draft?.god_id ?? "") : (draft?.religion ?? "");
  origins.append(
    originSection(
      "Vallás",
      "creator-religion-select",
      religionOptions(payload),
      religionValue,
      locked ? null : "Válassz vallást…",
      locked,
      (value) => sendUpdate(setReligion(draft, value)),
    ),
  );
  if (locked) {
    origins.append(
      node(
        "p",
        "creator-origin-hint",
        "Pap vagy paplovag vallása mindig az istene.",
      ),
    );
  }
  editor.append(origins);

  const alignments = node("div", "creator-alignment-section");
  alignments.append(node("h4", "creator-subtitle", "Jellem"));
  const alignmentOptionsList = alignmentOptions(payload);
  const recommendation = alignmentRecommendation(payload);
  if (recommendation.label !== "") {
    alignments.append(
      node(
        "p",
        "creator-alignment-recommendation",
        `Ajánlott jellem: ${recommendation.label}`,
      ),
    );
  }
  alignments.append(
    originSection(
      "Első jellemkomponens",
      "creator-alignment-first",
      alignmentOptionsList,
      draft?.alignment_first ?? recommendation.first ?? "",
      null,
      false,
      (value) =>
        sendUpdate(setAlignmentFirst(draft, value), value === "" ? undefined : { alignment_first: value }),
    ),
  );
  alignments.append(
    originSection(
      "Második jellemkomponens (elhagyható)",
      "creator-alignment-second",
      alignmentOptionsList,
      draft?.alignment_second ?? "",
      "Nincs második komponens",
      false,
      (value) =>
        sendUpdate(setAlignmentSecond(draft, value), { alignment_second: value }),
    ),
  );
  alignments.append(
    node(
      "p",
      "creator-alignment-hint",
      "Az első komponens határozza meg a jellemet; a második csak kiegészíti, ha legalább 10 a súlya.",
    ),
  );
  editor.append(alignments);
}
