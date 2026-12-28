import { createHeroPreviewStage } from "./hero-preview.js";
import {
  lookChoices,
  withColor,
  withModel,
  withPart,
  withoutLook,
} from "./look-model.js";
import { createConfirmDialog } from "./confirm-dialog.js";
import { ornamentIconPath } from "./character-sheet-icons.js";
import { deleteCreatorDraft } from "./save-store.js";
import { nextCostHint } from "./cost-hint.js";
import {
  CREATOR_STEPS,
  cloneDraft,
  creatorPoints,
  currentClass,
  displayText,
  loadStoredDraft,
  markedSteps,
  problemsByStep,
  purchaseCosts,
  stepAttribute,
  stepCounter,
  stepHm,
  stepSkill,
  stepWeaponSkill,
  storeDraft,
  supportedPools,
} from "./creator-model.js";

const HM_STATS = ["ke", "te", "ve", "ce"];

function node(tag, className, text) {
  const created = document.createElement(tag);
  if (className) {
    created.className = className;
  }
  if (text !== undefined) {
    created.textContent = displayText(text);
  }
  return created;
}

function button(className, text) {
  const created = node("button", className, text);
  created.type = "button";
  return created;
}

function ornamentImage(corner) {
  const path = ornamentIconPath(corner);
  if (path === null) {
    return null;
  }
  const image = node("img", `codex-ornament codex-ornament-${corner}`);
  image.src = path;
  image.alt = "";
  image.setAttribute("aria-hidden", "true");
  return image;
}

function problemList(problems) {
  if (!Array.isArray(problems) || problems.length === 0) {
    return null;
  }
  const list = node("ul", "creator-problems");
  list.setAttribute("role", "alert");
  for (const problem of problems) {
    list.append(node("li", "creator-problem", problem.text));
  }
  return list;
}

function stepperRow({ label, value, onMinus, onPlus, hint, minusDisabled, plusDisabled, className }) {
  const row = node("div", `creator-stepper-row ${className ?? ""}`);
  row.append(node("span", "creator-stepper-label", label));
  const controls = node("div", "creator-stepper-controls");
  const minus = button("creator-step-minus", "−");
  minus.disabled = minusDisabled === true;
  minus.addEventListener("click", onMinus);
  const valueNode = node("span", "creator-stepper-value", String(value));
  const plus = button("creator-step-plus", "+");
  plus.disabled = plusDisabled === true;
  plus.addEventListener("click", onPlus);
  controls.append(minus, valueNode, plus);
  row.append(controls);
  if (hint !== undefined && hint !== "") {
    row.append(node("span", "creator-stepper-hint", hint));
  }
  return row;
}

function renderSheet(container, payload) {
  container.replaceChildren();
  container.append(node("h3", "creator-sheet-title", "Karakterlap"));
  const sheet = payload?.sheet;
  if (!sheet || typeof sheet !== "object") {
    container.append(
      node("p", "creator-sheet-empty", "A karakterlap az érvényes mezők után jelenik meg."),
    );
    return;
  }
  const header = node("div", "creator-sheet-header");
  header.append(node("strong", "creator-sheet-name", sheet.name ?? ""));
  const classText = typeof sheet.class_name === "string" ? sheet.class_name : "";
  const levelText = Number.isInteger(sheet.level) ? `${sheet.level}. szint` : "";
  header.append(node("span", "creator-sheet-meta", [classText, levelText].filter(Boolean).join(" · ")));
  container.append(header);
  const vitals = node("div", "creator-sheet-vitals");
  vitals.append(
    node("span", "creator-sheet-vital", `Ép ${sheet.ep ?? 0}/${sheet.max_ep ?? 0}`),
    node("span", "creator-sheet-vital", `Fp ${sheet.fp ?? 0}/${sheet.max_fp ?? 0}`),
  );
  container.append(vitals);
  const attributes = node("dl", "creator-sheet-attributes");
  for (const row of Array.isArray(sheet.attributes) ? sheet.attributes : []) {
    attributes.append(
      node("dt", "creator-sheet-attribute-name", row.name),
      node("dd", "creator-sheet-attribute-value", String(row.modified ?? row.base ?? 0)),
    );
  }
  container.append(attributes);
  const combat = node("div", "creator-sheet-combat");
  for (const [key, label] of [
    ["ke", "KÉ"],
    ["te", "TÉ"],
    ["ve", "VÉ"],
    ["ce", "CÉ"],
  ]) {
    const row = sheet.combat_values?.[key] ?? {};
    combat.append(
      node("span", "creator-sheet-combat-row", `${label} ${row.total ?? 0}`),
    );
  }
  container.append(combat);
  const pools = Array.isArray(sheet.powers?.pools) ? sheet.powers.pools : [];
  if (pools.length > 0) {
    const poolBox = node("div", "creator-sheet-pools");
    for (const pool of pools) {
      poolBox.append(
        node("span", "creator-sheet-pool", `${pool.label}: ${pool.current}/${pool.max}`),
      );
    }
    container.append(poolBox);
  }
  const skills = node("ul", "creator-sheet-skills");
  for (const skill of Array.isArray(sheet.skills) ? sheet.skills : []) {
    const suffix =
      skill.kind === "percent"
        ? `${skill.level}%`
        : skill.kind === "degree"
          ? `${skill.level}. fok`
          : String(skill.level);
    const weapon = typeof skill.weapon === "string" && skill.weapon !== "" ? ` (${skill.weapon})` : "";
    skills.append(node("li", "creator-sheet-skill", `${skill.name}${weapon}: ${suffix}`));
  }
  container.append(skills);
  const knownPowers = Array.isArray(sheet.powers?.known) ? sheet.powers.known : [];
  if (knownPowers.length > 0) {
    container.append(node("h4", "creator-sheet-subtitle", "Képességek"));
    const powers = node("ul", "creator-sheet-powers");
    for (const power of knownPowers) {
      if (power === null || typeof power !== "object") {
        continue;
      }
      const item = node("li", "creator-sheet-power", power.name ?? power.id ?? "");
      if (typeof power.description === "string" && power.description !== "") {
        item.title = power.description;
      }
      powers.append(item);
    }
    container.append(powers);
  }
  const equipmentNames = [];
  for (const slot of [sheet.hands?.main, sheet.hands?.off, sheet.hands?.shield]) {
    if (slot !== null && slot !== undefined && typeof slot.name === "string" && slot.name !== "") {
      equipmentNames.push(slot.name);
    }
  }
  if (sheet.armor !== null && sheet.armor !== undefined && typeof sheet.armor.name === "string") {
    equipmentNames.push(sheet.armor.name);
  }
  if (equipmentNames.length > 0) {
    container.append(node("h4", "creator-sheet-subtitle", "Felszerelés"));
    const equipment = node("ul", "creator-sheet-equipment");
    for (const name of equipmentNames) {
      equipment.append(node("li", "creator-sheet-equipment-item", name));
    }
    container.append(equipment);
  }
}

export function openCreator(host, options = {}) {
  const isElement =
    host !== null &&
    typeof host === "object" &&
    (host.nodeType !== undefined || typeof host.append === "function");
  const isSessionLike =
    host !== null && typeof host === "object" && typeof host.on === "function";
  const config = isSessionLike
    ? {
        ...host,
        ...options,
        session: host,
        container: options.container ?? host.container ?? document.getElementById("creator-root"),
      }
    : isElement
      ? { ...host, ...options, container: host }
      : { ...host, ...options };
  const container = config.container ?? document.getElementById("creator-root");
  const session = config.session ?? null;
  const storage = config.storage ?? null;
  const onReady = typeof config.onReady === "function" ? config.onReady : () => {};
  const onClose = typeof config.onClose === "function" ? config.onClose : () => {};
  let assets = config.assets ?? null;
  const loadAssets = config.loadAssets;

  if (!container) {
    return { close() {} };
  }

  const optionClasses = (Array.isArray(config.classes) ? config.classes : [])
    .map((entry) =>
      typeof entry === "string" ? { id: entry, name: entry } : entry,
    )
    .filter((entry) => entry && typeof entry.id === "string" && entry.id !== "");
  let currentDraft = null;
  let lastPayload = null;
  let lastProblems = [];
  let activeStep = "class";
  let finishRecommended = false;
  let restoringDraft = false;
  let closed = false;
  let previewStage = null;
  let previewKey = "";
  let focusNodes = new Map();
  let draftEdited = false;
  let lastRenderedStep = null;
  let confirmDialog = null;
  let activeColorPick = null;
  let deferredRender = false;
  const unsubscribers = [];

  container.replaceChildren();
  container.classList.add("creator-root");

  const header = node("header", "creator-header");
  const title = node("h2", "creator-title", "Karakterkészítő");
  const stepsNav = node("nav", "creator-steps");
  stepsNav.setAttribute("aria-label", "A karakterkészítés lépései");
  const stepButtons = new Map();
  for (const step of CREATOR_STEPS) {
    const stepButton = button("creator-step-tab", step.label);
    stepButton.setAttribute("data-step", step.id);
    stepButton.addEventListener("click", () => {
      activeStep = step.id;
      render();
    });
    stepButtons.set(step.id, stepButton);
    stepsNav.append(stepButton);
  }
  const recommendedButton = button("creator-recommended", "Ajánlott karakter");
  recommendedButton.setAttribute("title", "Azonnal az ajánlott karakterrel kezd");
  const closeButton = button("creator-close", "Vissza");
  const headerActions = node("div", "creator-header-actions");
  headerActions.append(recommendedButton, closeButton);
  header.append(title, stepsNav, headerActions);

  const status = node("p", "creator-status", "");
  status.setAttribute("role", "status");

  const body = node("div", "creator-body");
  const editor = node("section", "creator-editor");
  editor.setAttribute("aria-live", "polite");
  const lookControls = node("div", "creator-look");
  const sidebar = node("aside", "creator-sidebar");
  const sheetBox = node("div", "creator-sheet");
  const previewBox = node("div", "creator-preview");
  previewBox.append(node("h3", "creator-preview-title", "Előnézet"));
  const previewCanvas = node("canvas", "creator-preview-canvas");
  previewCanvas.width = 264;
  previewCanvas.height = 312;
  previewCanvas.setAttribute("aria-label", "A karakter 3D előnézete");
  const previewStatus = node("p", "creator-preview-status", "");
  previewBox.append(previewCanvas, previewStatus);
  sidebar.append(sheetBox, previewBox);
  body.append(editor, sidebar);
  const ornaments = [ornamentImage("tr"), ornamentImage("bl")].filter(
    (ornament) => ornament !== null,
  );
  container.append(header, status, body, ...ornaments);

  function sendOpen(classId) {
    if (session === null) {
      return;
    }
    if (typeof session.creationOpen === "function") {
      session.creationOpen(classId);
    } else if (typeof session.send === "function") {
      session.send({ protocolVersion: "0.10.0", type: "creation_open", class_id: classId });
    }
  }

  function sendUpdate(draft, change, edited = true) {
    if (edited === true) {
      draftEdited = true;
    }
    currentDraft = cloneDraft(draft);
    if (storage !== null) {
      storeDraft(storage, currentDraft);
    }
    if (session !== null && typeof session.creationUpdate === "function") {
      session.creationUpdate(currentDraft, change);
    } else if (session !== null && typeof session.send === "function") {
      const message = {
        protocolVersion: "0.10.0",
        type: "creation_update",
        draft: currentDraft,
      };
      if (change !== undefined && change !== null) {
        message.change = change;
      }
      session.send(message);
    }
    updatePreview();
  }

  function registerFocus(control, key) {
    control.setAttribute("data-focus-key", key);
    focusNodes.set(key, control);
    return control;
  }

  function lookSignature(look) {
    const parts = Object.entries(look?.parts ?? {}).sort(([left], [right]) =>
      left.localeCompare(right),
    );
    const colors = Object.entries(look?.colors ?? {}).sort(([left], [right]) =>
      left.localeCompare(right),
    );
    return JSON.stringify([parts, colors]);
  }

  function colorPickAppearance() {
    const appearance = currentDraft?.appearance ?? null;
    if (activeColorPick === null) {
      return appearance;
    }
    const model = appearance?.model ?? "";
    const spec =
      typeof assets?.looks?.get === "function" ? assets.looks.get(model) ?? null : null;
    if (spec === null) {
      return appearance;
    }
    return withColor(spec, appearance, activeColorPick.name, activeColorPick.input.value);
  }

  function endColorPick(input) {
    if (activeColorPick?.input !== input) {
      return;
    }
    activeColorPick = null;
    if (deferredRender) {
      deferredRender = false;
      render();
    }
  }

  function updatePreview(appearanceOverride = null) {
    const baseHero = lastPayload?.preview ?? null;
    const localAppearance =
      appearanceOverride ??
      (currentDraft?.appearance?.model ? currentDraft.appearance : null);
    const previewHero =
      baseHero !== null && localAppearance !== null
        ? { ...baseHero, appearance: localAppearance }
        : baseHero;
    if (assets !== null && previewHero !== null) {
      const key = JSON.stringify([
        previewHero.appearance?.model ?? "",
        lookSignature(previewHero.appearance?.look),
        (previewHero.weapons ?? []).map((weapon) => weapon?.id ?? ""),
        previewHero.off_weapon ?? null,
      ]);
      if (previewStage === null) {
        try {
          previewStage = createHeroPreviewStage(assets, [previewHero]);
          previewStage.attachCanvas(previewHero.id, previewCanvas);
          previewKey = key;
        } catch {
          previewStage = null;
          previewKey = "";
        }
      } else if (key !== previewKey) {
        try {
          previewStage.updateHero(previewHero);
          previewKey = key;
        } catch {
          previewStage.dispose?.();
          previewStage = null;
          previewKey = "";
        }
      }
    }
    if (previewHero === null) {
      previewStatus.textContent = "Az előnézet az érvényes karakterrel jelenik meg.";
    } else if (previewStage === null) {
      previewStatus.textContent = "A 3D előnézet nem érhető el.";
    } else {
      previewStatus.textContent = previewHero.name ?? "";
    }
  }

  function finish(draft) {
    if (closed) {
      return;
    }
    const result = cloneDraft(draft ?? currentDraft);
    cleanup();
    onReady(result);
  }

  function renderClassStep() {
    editor.append(node("h3", "creator-step-title", "Kaszt"));
    const sourceClasses =
      Array.isArray(lastPayload?.classes) && lastPayload.classes.length > 0
        ? lastPayload.classes
        : optionClasses;
    const classes = Array.isArray(sourceClasses) ? sourceClasses : [];
    const classList = node("div", "creator-class-list");
    for (const entry of classes) {
      if (!entry || typeof entry !== "object") {
        continue;
      }
      const card = button("creator-class-card", "");
      card.setAttribute("data-class", entry.id ?? "");
      if (currentDraft?.class_id === entry.id) {
        card.classList.add("is-selected");
        card.setAttribute("aria-pressed", "true");
      } else {
        card.setAttribute("aria-pressed", "false");
      }
      card.append(
        node("strong", "creator-class-name", entry.name ?? entry.id ?? ""),
        node("span", "creator-class-description", entry.description ?? ""),
      );
      const gainsText =
        typeof entry.per_level_text === "string" ? entry.per_level_text : "";
      card.append(node("span", "creator-class-gains", gainsText));
      card.addEventListener("click", () => {
        if (currentDraft === null) {
          sendOpen(entry.id);
        } else {
          sendUpdate(cloneDraft(currentDraft), { class_id: entry.id });
        }
      });
      classList.append(card);
      if (currentDraft?.class_id === entry.id) {
        const godOptions = Array.isArray(entry.god_options) ? entry.god_options : [];
        if (godOptions.length > 0) {
          const godPanel = node("div", "creator-god-panel");
          godPanel.append(node("h4", "creator-subtitle", "Isten"));
          const godList = node("div", "creator-choice-list creator-god-list");
          for (const god of godOptions) {
            const godButton = button("creator-choice creator-god", "");
            godButton.setAttribute("data-god", god.id ?? "");
            if (currentDraft?.god_id === god.id) {
              godButton.classList.add("is-selected");
              godButton.setAttribute("aria-pressed", "true");
            }
            godButton.append(
              node("strong", "creator-god-name", god.name ?? god.id ?? ""),
              node(
                "span",
                "creator-god-spheres",
                Array.isArray(god.spheres) && god.spheres.length > 0
                  ? `Szférák: ${god.spheres.join(", ")}`
                  : "",
              ),
              node("span", "creator-god-opposes", god.opposes ?? ""),
            );
            godButton.addEventListener("click", () => {
              sendUpdate(cloneDraft(currentDraft), { god_id: god.id });
            });
            godList.append(godButton);
          }
          godPanel.append(godList);
          classList.append(godPanel);
        }
      }
    }
    editor.append(classList);
    const current = currentClass(lastPayload);
    const equipmentSets = Array.isArray(lastPayload?.equipment_sets)
      ? lastPayload.equipment_sets
      : [];
    if (equipmentSets.length > 0) {
      editor.append(node("h4", "creator-subtitle", "Felszerelés"));
      const equipmentList = node("div", "creator-choice-list");
      for (const entry of equipmentSets) {
        const equipmentButton = button("creator-choice creator-equipment", entry.name ?? entry.id);
        equipmentButton.setAttribute("data-equipment", entry.id ?? "");
        if (currentDraft?.equipment === entry.id) {
          equipmentButton.classList.add("is-selected");
          equipmentButton.setAttribute("aria-pressed", "true");
        }
        equipmentButton.addEventListener("click", () => {
          sendUpdate(cloneDraft(currentDraft), { equipment: entry.id });
        });
        equipmentList.append(equipmentButton);
      }
      editor.append(equipmentList);
    }
    const description = current?.description;
    if (typeof description === "string" && description !== "") {
      editor.append(node("p", "creator-class-info", description));
    }
  }

  function renderAttributesStep() {
    editor.append(node("h3", "creator-step-title", "Tulajdonságok"));
    const points = creatorPoints(lastPayload);
    const summary = node("p", "creator-points-summary");
    summary.textContent =
      points.attributeRemaining !== null
        ? `Hátralévő tulajdonságpont: ${points.attributeRemaining} / ${points.attributeTotal ?? 0}`
        : "";
    editor.append(summary);
    const rows = Array.isArray(lastPayload?.attributes) ? lastPayload.attributes : [];
    for (const attribute of rows) {
      const value = Number.isFinite(currentDraft?.attributes?.[attribute.id])
        ? currentDraft.attributes[attribute.id]
        : attribute.value;
      editor.append(
        stepperRow({
          label: attribute.name,
          value,
          hint: `${attribute.min ?? 0}–${attribute.max ?? 0}`,
          className: "creator-attribute-row",
          minusDisabled: Number.isFinite(attribute.min) && value <= attribute.min,
          plusDisabled: Number.isFinite(attribute.max) && value >= attribute.max,
          onMinus: () => sendUpdate(stepAttribute(currentDraft, attribute.id, -1, lastPayload)),
          onPlus: () => sendUpdate(stepAttribute(currentDraft, attribute.id, 1, lastPayload)),
        }),
      );
    }
  }

  function renderPointsStep() {
    editor.append(node("h3", "creator-step-title", "Pontok"));
    const points = creatorPoints(lastPayload);
    const costs = purchaseCosts(lastPayload);
    const summary = node("div", "creator-points-box");
    summary.append(
      node("span", "creator-points-row", `KAP-keret: ${points.kapTotal ?? 0}`),
      node("span", "creator-points-row", `Kasztköltség: ${points.classCost ?? 0}`),
      node("span", "creator-points-row", `Elköltött KAP: ${points.kapSpent ?? 0}`),
      node("span", "creator-points-row", `Hátralévő KAP: ${points.kapRemaining ?? 0}`),
      node("span", "creator-points-row", `Képzettségpont: ${points.kpSpent ?? 0} / ${points.kpTotal ?? 0}`),
      node("span", "creator-points-row", `Hátralévő képzettségpont: ${points.kpRemaining ?? 0}`),
    );
    editor.append(summary);
    for (const [index, stat] of HM_STATS.entries()) {
      const label = lastPayload?.labels?.hm?.[stat] ?? stat;
      const value = Array.isArray(currentDraft?.hm) ? currentDraft.hm[index] : 0;
      editor.append(
        stepperRow({
          label: `HM – ${label}`,
          value,
          hint: `${costs.hm} KAP / pont`,
          className: "creator-hm-row",
          minusDisabled: value <= 0,
          onMinus: () => sendUpdate(stepHm(currentDraft, stat, -1)),
          onPlus: () => sendUpdate(stepHm(currentDraft, stat, 1)),
        }),
      );
    }
    editor.append(
      stepperRow({
        label: "Fp",
        value: currentDraft?.fp ?? 0,
        hint: `${costs.fp} KAP / pont`,
        className: "creator-fp-row",
        minusDisabled: (currentDraft?.fp ?? 0) <= 0,
        onMinus: () => sendUpdate(stepCounter(currentDraft, "fp", -1)),
        onPlus: () => sendUpdate(stepCounter(currentDraft, "fp", 1)),
      }),
    );
    editor.append(
      stepperRow({
        label: "Kp",
        value: currentDraft?.kp ?? 0,
        hint: `${costs.kp} KAP / pont`,
        className: "creator-kp-row",
        minusDisabled: (currentDraft?.kp ?? 0) <= 0,
        onMinus: () => sendUpdate(stepCounter(currentDraft, "kp", -1)),
        onPlus: () => sendUpdate(stepCounter(currentDraft, "kp", 1)),
      }),
    );
    for (const pool of supportedPools(lastPayload)) {
      const value = Number.isFinite(currentDraft?.pools?.[pool]) ? currentDraft.pools[pool] : 0;
      editor.append(
        stepperRow({
          label: lastPayload?.labels?.pools?.[pool] ?? pool,
          value,
          hint: `${costs[pool] ?? 0} KAP / pont`,
          className: `creator-pool-row creator-pool-${pool}`,
          minusDisabled: value <= 0,
          onMinus: () => sendUpdate(stepCounter(currentDraft, pool, -1)),
          onPlus: () => sendUpdate(stepCounter(currentDraft, pool, 1)),
        }),
      );
    }
  }

  function renderSkillsStep() {
    editor.append(node("h3", "creator-step-title", "Képzettségek"));
    const points = creatorPoints(lastPayload);
    editor.append(
      node(
        "p",
        "creator-points-summary",
        `Képzettségpont: ${points.kpSpent ?? 0} / ${points.kpTotal ?? 0} (hátralévő: ${points.kpRemaining ?? 0})`,
      ),
    );
    const options = Array.isArray(lastPayload?.skills) ? lastPayload.skills : [];
    for (const skill of options) {
      const current = Number.isFinite(currentDraft?.skills?.[skill.id])
        ? currentDraft.skills[skill.id]
        : skill.current ?? skill.starting ?? 0;
      const suffix = lastPayload?.labels?.kinds?.[skill.kind] ?? skill.kind;
      const max = Number.isFinite(skill.max_level) ? skill.max_level : current;
      editor.append(
        stepperRow({
          label: `${skill.name} (${skill.current ?? 0}/${skill.max_level ?? 0}, ${suffix})`,
          value: current,
          hint: nextCostHint(skill.next_cost),
          className: "creator-skill-row",
          minusDisabled: current <= (skill.starting ?? 0),
          plusDisabled: current >= max,
          onMinus: () => sendUpdate(stepSkill(currentDraft, skill, -1)),
          onPlus: () => sendUpdate(stepSkill(currentDraft, skill, 1)),
        }),
      );
    }
    const weaponOptions = Array.isArray(lastPayload?.weapon_skills)
      ? lastPayload.weapon_skills
      : [];
    for (const weapon of weaponOptions) {
      const current = Number.isFinite(currentDraft?.weapon_skills?.[weapon.id])
        ? currentDraft.weapon_skills[weapon.id]
        : weapon.current ?? weapon.starting ?? 0;
      const max = Number.isFinite(weapon.max_level) ? weapon.max_level : current;
      const hint = [
        `${weapon.starting ?? 0}. fok, legfeljebb ${max}`,
        nextCostHint(weapon.next_cost),
      ]
        .filter((part) => part !== "")
        .join(" · ");
      editor.append(
        stepperRow({
          label: `Fegyverhasználat: ${weapon.name ?? weapon.id ?? ""}`,
          value: current,
          hint,
          className: "creator-weapon-skill-row",
          minusDisabled: current <= (weapon.starting ?? 0),
          plusDisabled: current >= max,
          onMinus: () => sendUpdate(stepWeaponSkill(currentDraft, weapon, -1)),
          onPlus: () => sendUpdate(stepWeaponSkill(currentDraft, weapon, 1)),
        }),
      );
    }
  }

  function renderLookControls() {
    lookControls.replaceChildren();
    const appearance = currentDraft?.appearance ?? null;
    const model = appearance?.model ?? "";
    const spec = typeof assets?.looks?.get === "function" ? assets.looks.get(model) ?? null : null;
    if (spec === null) {
      return;
    }
    const choices = lookChoices(spec, appearance?.look ?? null);
    for (const part of choices.parts) {
      const row = node("div", "creator-look-row creator-look-part-row");
      row.setAttribute("data-look-part-row", part.name);
      row.append(node("span", "creator-look-label", part.label));
      const options = node("div", "creator-look-options");
      for (const option of part.options) {
        const optionButton = button("creator-choice creator-look-option", option.label);
        optionButton.setAttribute("data-look-part", part.name);
        optionButton.setAttribute("data-look-option", option.id);
        optionButton.setAttribute("aria-pressed", option.selected ? "true" : "false");
        registerFocus(optionButton, `look-part:${part.name}:${option.id}`);
        if (option.selected) {
          optionButton.classList.add("is-selected");
        }
        optionButton.addEventListener("click", () => {
          const next = withPart(spec, currentDraft?.appearance, part.name, option.id);
          sendUpdate({ ...cloneDraft(currentDraft), appearance: next });
        });
        options.append(optionButton);
      }
      row.append(options);
      if (part.hidden) {
        row.append(node("span", "creator-look-note", "A fejfedő eltakarja."));
      }
      lookControls.append(row);
    }
    for (const color of choices.colors) {
      const row = node("div", "creator-look-row creator-look-color-row");
      row.setAttribute("data-look-color-row", color.name);
      row.append(node("span", "creator-look-label", color.label));
      const swatches = node("div", "creator-look-swatches");
      for (const swatch of color.swatches) {
        const swatchButton = node("button", "creator-swatch");
        swatchButton.type = "button";
        swatchButton.style.background = swatch.color;
        swatchButton.title = swatch.label;
        swatchButton.setAttribute("aria-label", swatch.label);
        swatchButton.setAttribute("aria-pressed", swatch.selected ? "true" : "false");
        swatchButton.setAttribute("data-look-color", color.name);
        swatchButton.setAttribute("data-color", swatch.color);
        registerFocus(swatchButton, `look-color:${color.name}:${swatch.color}`);
        if (swatch.selected) {
          swatchButton.classList.add("is-selected");
        }
        swatchButton.addEventListener("click", () => {
          const next = withColor(spec, currentDraft?.appearance, color.name, swatch.color);
          sendUpdate({ ...cloneDraft(currentDraft), appearance: next });
        });
        swatches.append(swatchButton);
      }
      const custom = node("input", "creator-color-input");
      custom.type = "color";
      custom.value = color.value ?? "#000000";
      custom.title = "Egyéni szín";
      custom.setAttribute("aria-label", "Egyéni szín");
      custom.setAttribute("data-look-color", color.name);
      registerFocus(custom, `look-color-input:${color.name}`);
      custom.addEventListener("input", () => {
        activeColorPick = { input: custom, name: color.name };
        const next = withColor(spec, currentDraft?.appearance, color.name, custom.value);
        updatePreview(next);
      });
      custom.addEventListener("change", () => {
        const next = withColor(spec, currentDraft?.appearance, color.name, custom.value);
        sendUpdate({ ...cloneDraft(currentDraft), appearance: next });
        endColorPick(custom);
      });
      custom.addEventListener("blur", () => {
        endColorPick(custom);
      });
      swatches.append(custom);
      row.append(swatches);
      lookControls.append(row);
    }
    const reset = button("creator-choice creator-look-reset", "Eredeti kinézet");
    reset.disabled = appearance?.look === undefined;
    registerFocus(reset, "look-reset");
    reset.addEventListener("click", () => {
      const next = withoutLook(currentDraft?.appearance);
      sendUpdate({ ...cloneDraft(currentDraft), appearance: next });
    });
    lookControls.append(reset);
  }

  function renderIdentityStep() {
    editor.append(node("h3", "creator-step-title", "Név és kinézet"));
    const nameLabel = node("label", "creator-field");
    nameLabel.append(node("span", "creator-field-label", "Név"));
    const nameInput = node("input", "creator-name-input");
    nameInput.type = "text";
    nameInput.value = currentDraft?.name ?? "";
    nameInput.setAttribute("aria-label", "Név");
    nameInput.addEventListener("change", () => {
      sendUpdate({ ...cloneDraft(currentDraft), name: nameInput.value });
    });
    nameLabel.append(nameInput);
    const nameProblems = problemList(
      Array.isArray(lastProblems)
        ? lastProblems.filter(
            (problem) =>
              problem !== null &&
              typeof problem === "object" &&
              typeof problem.field === "string" &&
              (problem.field === "name" || problem.field.startsWith("name.")),
          )
        : [],
    );
    if (nameProblems !== null) {
      nameProblems.classList.add("creator-name-problems");
      nameLabel.append(nameProblems);
    }
    editor.append(nameLabel);
    const appearances = Array.isArray(lastPayload?.appearances) ? lastPayload.appearances : [];
    if (appearances.length > 0) {
      editor.append(node("h4", "creator-subtitle", "Kinézet"));
      const list = node("div", "creator-choice-list");
      for (const appearance of appearances) {
        const choice = button("creator-choice creator-appearance", appearance.name ?? appearance.id);
        choice.setAttribute("data-appearance", appearance.id ?? "");
        registerFocus(choice, `appearance:${appearance.id ?? ""}`);
        if (currentDraft?.appearance?.model === appearance.id) {
          choice.classList.add("is-selected");
          choice.setAttribute("aria-pressed", "true");
        } else {
          choice.setAttribute("aria-pressed", "false");
        }
        choice.addEventListener("click", () => {
          const next = withModel(assets?.looks, currentDraft?.appearance, appearance.id);
          sendUpdate({ ...cloneDraft(currentDraft), appearance: next });
        });
        list.append(choice);
      }
      editor.append(list, lookControls);
      renderLookControls();
    }
    const finishButton = button("creator-finish", "Kész");
    const blocked = Array.isArray(lastProblems) && lastProblems.length > 0;
    finishButton.disabled = blocked;
    finishButton.addEventListener("click", () => finish(currentDraft));
    const finishRow = node("div", "creator-finish-row");
    finishRow.append(finishButton);
    if (blocked) {
      const summaryProblems = problemList(lastProblems);
      if (summaryProblems !== null) {
        summaryProblems.classList.add("creator-finish-problems");
        finishRow.append(summaryProblems);
      }
    }
    editor.append(finishRow);
  }

  function render() {
    if (closed) {
      return;
    }
    const active = document.activeElement;
    const activeKey =
      typeof active?.getAttribute === "function" ? active.getAttribute("data-focus-key") : null;
    focusNodes = new Map();
    const grouped = problemsByStep(lastProblems);
    const marked = new Set(markedSteps(lastProblems));
    for (const step of CREATOR_STEPS) {
      const tab = stepButtons.get(step.id);
      if (!tab) {
        continue;
      }
      tab.classList.toggle("is-active", step.id === activeStep);
      tab.classList.toggle("is-problem", marked.has(step.id));
      tab.setAttribute("aria-current", step.id === activeStep ? "step" : "false");
      const baseLabel = step.label;
      tab.textContent = marked.has(step.id) ? `${baseLabel} !` : baseLabel;
      const count = grouped[step.id]?.length ?? 0;
      tab.setAttribute(
        "aria-label",
        count > 0 ? `${baseLabel}, ${count} hiba` : baseLabel,
      );
    }
    editor.replaceChildren();
    if (activeStep !== lastRenderedStep) {
      editor.scrollTop = 0;
      lastRenderedStep = activeStep;
    }
    if (currentDraft === null || lastPayload === null) {
      editor.append(node("p", "creator-loading", "Betöltés…"));
    } else if (activeStep === "class") {
      renderClassStep();
    } else if (activeStep === "attributes") {
      renderAttributesStep();
    } else if (activeStep === "points") {
      renderPointsStep();
    } else if (activeStep === "skills") {
      renderSkillsStep();
    } else {
      renderIdentityStep();
    }
    const problems = problemList(grouped[activeStep] ?? []);
    if (problems !== null) {
      editor.append(problems);
    }
    const stepIndex = CREATOR_STEPS.findIndex((step) => step.id === activeStep);
    const stepNav = node("div", "creator-step-nav");
    const previous = button("creator-prev", "Előző");
    previous.disabled = stepIndex <= 0;
    previous.addEventListener("click", () => {
      if (stepIndex > 0) {
        activeStep = CREATOR_STEPS[stepIndex - 1].id;
        render();
      }
    });
    const next = button("creator-next", "Tovább");
    next.disabled = stepIndex < 0 || stepIndex >= CREATOR_STEPS.length - 1;
    next.addEventListener("click", () => {
      if (stepIndex >= 0 && stepIndex < CREATOR_STEPS.length - 1) {
        activeStep = CREATOR_STEPS[stepIndex + 1].id;
        render();
      }
    });
    stepNav.append(previous, next);
    editor.append(stepNav);
    const previewFirst = activeStep === "identity";
    sidebar.classList.toggle("is-identity", previewFirst);
    const firstSidebar = previewFirst ? previewBox : sheetBox;
    const secondSidebar = previewFirst ? sheetBox : previewBox;
    if (sidebar.children[0] !== firstSidebar || sidebar.children[1] !== secondSidebar) {
      sidebar.replaceChildren(firstSidebar, secondSidebar);
    }
    renderSheet(sheetBox, lastPayload);
    updatePreview();
    if (activeKey !== null) {
      const target = focusNodes.get(activeKey);
      if (target && target.disabled !== true) {
        target.focus?.();
      }
    }
  }

  function handleState(message) {
    if (closed || message === null || typeof message !== "object") {
      return;
    }
    restoringDraft = false;
    lastPayload = message.payload ?? null;
    lastProblems = Array.isArray(message.problems) ? message.problems : [];
    currentDraft = cloneDraft(message.draft ?? currentDraft ?? {});
    if (storage !== null) {
      storeDraft(storage, currentDraft);
    }
    status.textContent = "";
    status.classList.remove("is-error");
    if (finishRecommended) {
      finishRecommended = false;
      finish(currentDraft);
      return;
    }
    if (activeColorPick !== null) {
      deferredRender = true;
      renderSheet(sheetBox, lastPayload);
      updatePreview(colorPickAppearance());
      return;
    }
    render();
  }

  function showError(reason) {
    if (closed) {
      return;
    }
    status.textContent = typeof reason === "string" && reason !== "" ? reason : "A karakterkészítés nem sikerült.";
    status.classList.add("is-error");
  }

  function confirmRecommended() {
    const classId = currentDraft?.class_id || defaultClassId();
    finishRecommended = true;
    draftEdited = false;
    sendOpen(classId);
  }

  function handleInvalid(message) {
    if (closed) {
      return;
    }
    finishRecommended = false;
    const reason =
      typeof message?.reason === "string" && message.reason !== ""
        ? message.reason
        : typeof message?.message === "string" && message.message !== ""
          ? message.message
          : "A karakterkészítés nem sikerült.";
    showError(reason);
  }

  function handleRejected(message) {
    if (closed || !restoringDraft) {
      handleInvalid(message);
      return;
    }
    restoringDraft = false;
    deleteCreatorDraft(storage);
    currentDraft = null;
    draftEdited = false;
    sendOpen(defaultClassId());
  }

  recommendedButton.addEventListener("click", () => {
    if (draftEdited) {
      confirmDialog?.close?.();
      confirmDialog = createConfirmDialog({
        container,
        className: "creator-confirm",
        titleText: "Ajánlott karakter",
        questionText:
          "A módosított karakter elvész. Biztosan az ajánlott karakterrel folytatod?",
        confirmText: "Ajánlott karakter",
        cancelText: "Mégse",
        onConfirm: () => {
          confirmDialog = null;
          confirmRecommended();
        },
        onCancel: () => {
          confirmDialog = null;
        },
      });
      return;
    }
    confirmRecommended();
  });

  closeButton.addEventListener("click", () => {
    cleanup();
    onClose();
  });

  function cleanup() {
    if (closed) {
      return;
    }
    closed = true;
    confirmDialog?.close?.();
    confirmDialog = null;
    activeColorPick = null;
    deferredRender = false;
    for (const unsubscribe of unsubscribers) {
      if (typeof unsubscribe === "function") {
        unsubscribe();
      }
    }
    unsubscribers.length = 0;
    previewStage?.dispose?.();
    previewStage = null;
    container.replaceChildren();
    document.removeEventListener("keydown", handleKeydown);
  }

  function handleKeydown(event) {
    if (event.key === "Escape" && !closed) {
      event.preventDefault?.();
      cleanup();
      onClose();
    }
  }

  function defaultClassId() {
    if (optionClasses.length > 0) {
      return optionClasses[0].id;
    }
    return "harcos";
  }

  if (session !== null && typeof session.on === "function") {
    unsubscribers.push(session.on("creation_state", handleState));
    unsubscribers.push(session.on("invalid", handleRejected));
    unsubscribers.push(session.on("error", handleInvalid));
  }
  document.addEventListener("keydown", handleKeydown);
  if (loadAssets && typeof loadAssets === "function") {
    Promise.resolve()
      .then(() => loadAssets())
      .then((loaded) => {
        if (closed) {
          return;
        }
        assets = loaded ?? assets;
        renderLookControls();
        updatePreview();
      })
      .catch(() => {});
  }
  render();
  const saved = storage !== null ? loadStoredDraft(storage) : null;
  if (saved !== null && typeof saved === "object") {
    currentDraft = cloneDraft(saved);
    draftEdited = true;
    restoringDraft = true;
    sendUpdate(currentDraft, undefined, false);
  } else {
    sendOpen(defaultClassId());
  }
  const focusTarget = stepButtons.get("class");
  focusTarget?.focus?.();
  return { close: cleanup, showError };
}
