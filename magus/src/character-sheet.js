import {
  SKILL_GROUP_LABELS,
  SKILL_GROUP_ORDER,
  attributeRows,
  combatBreakdowns,
  effectChips,
  experienceBarModel,
  kapModel,
  karmaBlock,
  magicResistanceRows,
  martialRow,
  powerSections,
  sheetHeader,
  skillGraphModel,
  skillGroups,
  vitalModels,
} from "./character-sheet-model.js";
import { clanName } from "./clan-model.js";
import {
  alignmentIconPath,
  ornamentIconPath,
  skillIconPath,
} from "./character-sheet-icons.js";
import {
  attributeLore,
  combatValueLore,
  KAP_LORE,
  MAGIC_RESISTANCE_LORE,
} from "./character-sheet-lore.js";
import {
  createPowersDialog,
  createSkillGraphDialog,
  createToggletip,
} from "./character-sheet-views.js";
import { nextCostHint } from "./cost-hint.js";
import {
  canCommit,
  createLevelUpDraft,
  kpText,
  levelUpSummary,
  selectionForRequest,
  stepSelection,
  unlockedPowerText,
} from "./level-up-model.js";

const SECTIONS = [
  ["attributes", "Tulajdonságok"],
  ["combat", "Harcértékek"],
  ["skills", "Képzettségek"],
];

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
  node.setAttribute("type", "button");
  return node;
}

function heroName(hero) {
  const header = sheetHeader(hero.sheet);
  return header.name ?? hero.name ?? "";
}

function payloadText(value) {
  if (value === null || value === undefined) {
    return "";
  }
  if (Array.isArray(value)) {
    return value.map((entry) => payloadText(entry)).join(", ");
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}

function appendPayload(container, value) {
  if (value === null || value === undefined) {
    return;
  }
  if (Array.isArray(value)) {
    for (const entry of value) {
      const row = element("div", "sheet-block-row");
      if (entry !== null && typeof entry === "object" && !Array.isArray(entry)) {
        for (const [key, item] of Object.entries(entry)) {
          row.append(
            element("span", "sheet-block-key", key),
            element("span", "sheet-block-value", payloadText(item)),
          );
        }
      } else {
        row.append(element("span", "sheet-block-value", payloadText(entry)));
      }
      container.append(row);
    }
    return;
  }
  if (typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      const row = element("div", "sheet-block-row");
      row.append(
        element("span", "sheet-block-key", key),
        element("span", "sheet-block-value", payloadText(item)),
      );
      container.append(row);
    }
    return;
  }
  container.append(element("span", "sheet-block-value", payloadText(value)));
}

function optionalBlock(className, title, value) {
  const block = element("div", `sheet-block ${className}`);
  block.append(element("h4", "sheet-block-title", title));
  appendPayload(block, value);
  return block;
}

function signed(value) {
  if (!Number.isFinite(value)) {
    return "0";
  }
  return value > 0 ? `+${value}` : String(value);
}

function schoolLabel(header) {
  const clan =
    typeof header.clan === "string" && header.clan !== "" ? header.clan : null;
  const subclass =
    typeof header.subclass === "string" && header.subclass !== "" ? header.subclass : null;
  if (clan === null && subclass === null) {
    return null;
  }
  if (clan !== null && subclass !== null) {
    const label = clanName(clan) ?? clan;
    const title = label.endsWith(" klán") ? label.slice(0, -5) : label;
    return `${title} (${subclass})`;
  }
  if (clan !== null) {
    return clanName(clan);
  }
  return subclass;
}

function infoTip(options) {
  return createToggletip(options).wrapper;
}

function renderOrnaments() {
  const ornaments = [];
  for (const [corner, className] of [
    ["tr", "sheet-ornament-tr"],
    ["bl", "sheet-ornament-bl"],
  ]) {
    const path = ornamentIconPath(corner);
    if (path === null) {
      continue;
    }
    const ornament = element("img", `sheet-ornament ${className}`);
    ornament.src = path;
    ornament.alt = "";
    ornament.setAttribute("aria-hidden", "true");
    ornaments.push(ornament);
  }
  return ornaments;
}

function renderHeader(activeHero, portraitIcon, headerState = {}) {
  const sheet = activeHero.sheet;
  const header = sheetHeader(sheet);
  const container = element("header", "sheet-header");
  const left = element("div", "sheet-header-left");
  const name = header.name ?? activeHero.name ?? "";
  const iconUrl = typeof portraitIcon === "function" ? portraitIcon(activeHero) : null;
  if (typeof iconUrl === "string" && iconUrl !== "") {
    const portrait = element("img", "sheet-portrait");
    portrait.src = iconUrl;
    portrait.alt = name;
    left.append(portrait);
  } else {
    const initial = name.trim().charAt(0).toUpperCase() || "?";
    left.append(element("span", "sheet-portrait-fallback", initial));
  }
  const identity = element("div", "sheet-header-identity");
  identity.append(element("h2", "sheet-header-name", name));
  const meta = element("div", "sheet-header-meta");
  const clanLabel =
    header.clan !== null && header.clan !== undefined && header.clan !== ""
      ? clanName(header.clan)
      : null;
  const classText =
    header.className !== null && header.className !== "" ? header.className : clanLabel;
  if (classText !== null && classText !== undefined && classText !== "") {
    meta.append(element("span", "sheet-meta-class", `Kaszt: ${classText}`));
  }
  const school = schoolLabel(header);
  if (school !== null && school !== "") {
    meta.append(element("span", "sheet-meta-school", `Iskola: ${school}`));
  }
  if (typeof header.alignmentLabel === "string" && header.alignmentLabel !== "") {
    meta.append(
      element("span", "sheet-meta-alignment", `Jellem: ${header.alignmentLabel}`),
    );
  }
  if (typeof header.religion === "string" && header.religion !== "") {
    meta.append(element("span", "sheet-meta-religion", `Vallás: ${header.religion}`));
  }
  if (typeof header.homeland === "string" && header.homeland !== "") {
    meta.append(element("span", "sheet-meta-homeland", `Szülőföld: ${header.homeland}`));
  }
  if (meta.children.length > 0) {
    identity.append(meta);
  }
  left.append(identity);
  container.append(left);
  const right = element("div", "sheet-header-right");
  right.append(element("div", "sheet-xp-title", "Tapasztalat"));
  const levelText =
    header.level !== null && header.level !== undefined ? `${header.level}. szint` : "–";
  right.append(element("div", "sheet-header-level", levelText));
  const tpBar = experienceBarModel(sheet);
  if (tpBar !== null) {
    const bar = element("div", "sheet-tp-bar");
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-label", "TP");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", String(tpBar.next ?? tpBar.tp));
    bar.setAttribute("aria-valuenow", String(tpBar.tp));
    const track = element("div", "sheet-tp-bar-track");
    const fill = element("div", "sheet-tp-bar-fill");
    fill.style.width = `${tpBar.percent}%`;
    track.append(fill);
    bar.append(track, element("span", "sheet-tp-bar-text", tpBar.text));
    right.append(bar);
  }
  const levelUp = sheet?.level_up;
  if (levelUp?.available === true) {
    const allowed = levelUp.commit_allowed === true;
    const levelUpButton = button("sheet-levelup-button", "Szintlépés (+)");
    levelUpButton.classList.toggle("is-blink", allowed);
    levelUpButton.disabled = !allowed;
    levelUpButton.title = kpText(levelUp.reason ?? "");
    levelUpButton.setAttribute("aria-pressed", String(headerState.editing === true));
    levelUpButton.addEventListener("click", () => {
      if (typeof headerState.onToggleLevelUp === "function") {
        headerState.onToggleLevelUp();
      }
    });
    right.append(levelUpButton);
  }
  container.append(right);
  return container;
}

function renderKapBlock(kap) {
  const block = element("div", "sheet-card sheet-block-kap");
  const head = element("div", "sheet-block-head");
  head.append(element("h4", "sheet-block-title", "Karakteralkotó pontok"));
  head.append(
    infoTip({
      id: "sheet-kap-tip",
      ariaLabel: "Karakteralkotó pontok ismertetője",
      title: KAP_LORE.title,
      lines: [KAP_LORE.summary],
    }),
  );
  block.append(head);
  const list = element("div", "kap-backgrounds");
  const backgrounds = Array.isArray(kap.backgrounds) ? kap.backgrounds : [];
  if (backgrounds.length > 0) {
    backgrounds.forEach((background, index) => {
      const entry = background !== null && typeof background === "object" ? background : {};
      const name = entry.name ?? "";
      const item = element("div", "kap-background");
      item.append(element("span", "kap-background-name", String(name)));
      item.append(
        element(
          "span",
          "kap-background-cost",
          `-${Number.isFinite(entry.kap) ? entry.kap : 0} KAP`,
        ),
      );
      item.append(
        infoTip({
          id: `sheet-kap-bg-${index}`,
          ariaLabel: `${name} háttér ismertetője`,
          title: String(name),
          lines: [entry.summary ?? ""],
        }),
      );
      list.append(item);
    });
  } else {
    list.append(element("div", "kap-empty", "Nincs felvett háttér"));
  }
  block.append(list);
  const summary = element("div", "kap-summary");
  const spentRow = element("div", "kap-summary-row");
  spentRow.append(
    element("span", "kap-summary-label", "Hátterekre költött KAP"),
    element("span", "kap-summary-value", String(kap.spentOnBackgrounds)),
  );
  const perLevelRow = element("div", "kap-summary-row");
  perLevelRow.append(
    element("span", "kap-summary-label", "Szintenként elosztható KAP"),
    element("span", "kap-summary-value", String(kap.perLevel)),
  );
  summary.append(spentRow, perLevelRow);
  block.append(summary);
  return block;
}

function renderAttributes(sheet, openGraph) {
  const column = element("section", "sheet-column");
  column.setAttribute("data-section", "attributes");
  const card = element("div", "sheet-card sheet-block-attributes");
  const head = element("div", "sheet-block-head");
  head.append(element("h3", "sheet-column-title", "Tulajdonságok"));
  const graphButton = button("sheet-graph-button", "Függőségi gráf");
  graphButton.addEventListener("click", () => {
    if (typeof openGraph === "function") {
      openGraph();
    }
  });
  head.append(graphButton);
  card.append(head);
  const attrHead = element("div", "attribute-head");
  for (const label of ["Tulajdonság", "Alap", "Mód.", "Össz"]) {
    attrHead.append(element("span", "attribute-head-cell", label));
  }
  attrHead.append(element("span", "attribute-head-tip", ""));
  card.append(attrHead);
  for (const row of attributeRows(sheet)) {
    const item = element("div", "attribute-row");
    item.setAttribute("data-attribute", row.id);
    if (typeof row.hint === "string") {
      item.title = row.hint;
    }
    item.append(element("span", "attribute-name", row.name));
    item.append(element("span", "attribute-base", String(row.base)));
    item.append(
      element(
        "span",
        "attribute-delta",
        row.modifierText !== "" ? row.modifierText : "0",
      ),
    );
    item.append(element("span", "attribute-value", String(row.total)));
    const lore = attributeLore(row.id);
    if (lore !== null) {
      item.append(
        infoTip({
          id: `sheet-attr-tip-${row.id}`,
          ariaLabel: `${row.name} ismertetője`,
          title: lore.title,
          lines: [lore.summary, lore.mechanics],
        }),
      );
    }
    card.append(item);
  }
  column.append(card);
  const kap = kapModel(sheet);
  if (kap !== null) {
    column.append(renderKapBlock(kap));
  }
  return column;
}

function renderMagicResistance(sheet) {
  const rows = magicResistanceRows(sheet);
  if (rows === null) {
    return null;
  }
  const wrap = element("div", "sheet-me");
  const head = element("div", "sheet-me-head");
  head.append(element("h5", "sheet-me-title", "Mágiaellenállások"));
  wrap.append(head);
  const table = element("table", "sheet-me-table");
  const thead = element("thead");
  const headRow = element("tr");
  for (const label of ["Ellenállás", "Alap", "Mód.", "Össz"]) {
    headRow.append(element("th", "sheet-me-th", label));
  }
  thead.append(headRow);
  table.append(thead);
  const tbody = element("tbody");
  for (const row of rows) {
    const tr = element("tr", "sheet-me-row");
    tr.setAttribute("data-me", row.id);
    const label = element("td", "sheet-me-label");
    label.append(element("span", "sheet-me-name", `${row.label} (${row.short})`));
    label.append(
      infoTip({
        id: `sheet-me-tip-${row.id}`,
        ariaLabel: `${row.label} ismertetője`,
        title: MAGIC_RESISTANCE_LORE.title,
        lines: [MAGIC_RESISTANCE_LORE[row.id] ?? ""],
      }),
    );
    tr.append(
      label,
      element("td", "sheet-me-base", String(row.base)),
      element("td", "sheet-me-mod", signed(row.modifier)),
      element("td", "sheet-me-total", String(row.total)),
    );
    tbody.append(tr);
  }
  table.append(tbody);
  wrap.append(table);
  return wrap;
}

function renderSchoolTags(schools) {
  const list = Array.isArray(schools) ? schools : [];
  if (list.length === 0) {
    return null;
  }
  const row = element("div", "sheet-school-tags");
  for (const school of list) {
    if (school === null || typeof school !== "object") {
      continue;
    }
    const name = typeof school.name === "string" ? school.name : String(school.id ?? "");
    const degree =
      Number.isInteger(school.degree) && school.degree > 0 ? ` · ${school.degree}. fok` : "";
    row.append(
      element("span", "sheet-school-tag sheet-powers-school", `${name}${degree}`),
    );
  }
  return row.children.length > 0 ? row : null;
}

function schoolSubtitle(schools, theme) {
  const list = Array.isArray(schools) ? schools : [];
  const parts = [];
  for (const school of list) {
    if (school === null || typeof school !== "object") {
      continue;
    }
    const name = typeof school.name === "string" ? school.name : String(school.id ?? "");
    if (name !== "") {
      parts.push(name);
    }
  }
  if (parts.length > 0) {
    return parts.join(" · ");
  }
  return typeof theme?.label === "string" ? theme.label : "";
}

function renderPowerChips(active, pending, known) {
  const activeList = Array.isArray(active) ? active : [];
  if (activeList.length === 0 && (pending === null || pending === undefined)) {
    return null;
  }
  const knownList = Array.isArray(known) ? known : [];
  const knownById = new Map();
  for (const entry of knownList) {
    if (entry !== null && typeof entry === "object" && typeof entry.id === "string") {
      knownById.set(entry.id, entry);
    }
  }
  const row = element("div", "sheet-powers-active");
  for (const entry of activeList) {
    const source = entry !== null && typeof entry === "object" ? entry : { name: String(entry) };
    const knownEntry = source.id ? knownById.get(source.id) : null;
    const name = source.name ?? knownEntry?.name ?? source.id ?? "";
    const rounds = Number.isInteger(source.rounds_left) ? ` (${source.rounds_left} kör)` : "";
    const chip = element("span", "powers-active-chip", `${name}${rounds}`);
    if (typeof source.detail === "string" && source.detail !== "") {
      chip.title = source.detail;
    }
    row.append(chip);
  }
  if (pending !== null && pending !== undefined) {
    const source = typeof pending === "object" ? pending : { name: String(pending) };
    const knownEntry = source.id ? knownById.get(source.id) : null;
    const name = source.name ?? knownEntry?.name ?? source.id ?? "";
    row.append(
      element(
        "span",
        "powers-active-chip sheet-powers-pending",
        String(name),
      ),
    );
  }
  return row.children.length > 0 ? row : null;
}

function renderPoolHero(section, quantityLabel) {
  const pool = section?.pool ?? null;
  if (pool === null || typeof pool !== "object") {
    return null;
  }
  const wrap = element("div", "sheet-pool");
  const hero = element("div", "sheet-pool-hero");
  hero.append(element("span", "pool-total", String(pool.max ?? 0)));
  hero.append(
    element(
      "span",
      "pool-sub",
      `Alap: ${pool.base ?? 0} · Mód.: ${signed(pool.modifier ?? 0)}`,
    ),
  );
  wrap.append(hero);
  const gauge = element("div", "pool-gauge");
  gauge.setAttribute("role", "progressbar");
  gauge.setAttribute("aria-label", quantityLabel);
  gauge.setAttribute("aria-valuemin", "0");
  gauge.setAttribute("aria-valuemax", String(pool.max ?? 0));
  gauge.setAttribute("aria-valuenow", String(pool.current ?? 0));
  const track = element("div", "pool-gauge-track");
  const fill = element("div", "pool-gauge-fill");
  fill.style.width = `${Number.isFinite(section.percent) ? section.percent : 0}%`;
  track.append(fill);
  gauge.append(
    track,
    element(
      "span",
      "pool-gauge-text",
      `${pool.current ?? 0} / ${pool.max ?? 0} ${quantityLabel}`,
    ),
  );
  wrap.append(gauge);
  return wrap;
}

function renderPsiCard(psi, sheet, openPowers) {
  const card = element("div", "sheet-card sheet-block-psi");
  const head = element("div", "sheet-block-head");
  head.append(element("h4", "sheet-block-title", psi.title ?? "Pszi"));
  const tags = renderSchoolTags(psi.schools);
  if (tags !== null) {
    head.append(tags);
  }
  card.append(head);
  const hero = renderPoolHero(psi, "Ψp");
  if (hero !== null) {
    card.append(hero);
  }
  const chips = renderPowerChips(psi.active, psi.pending, psi.known);
  if (chips !== null) {
    card.append(chips);
  }
  const me = renderMagicResistance(sheet);
  if (me !== null) {
    card.append(me);
  }
  const openButton = button(
    "sheet-powers-open-button sheet-psi-open-button",
    `Diszciplínák (${Array.isArray(psi.known) ? psi.known.length : 0})`,
  );
  openButton.addEventListener("click", () => {
    if (typeof openPowers === "function") {
      openPowers({
        title: psi.title ?? "Pszi",
        subtitle: schoolSubtitle(psi.schools, psi.theme),
        theme: psi.theme,
        known: psi.known,
        active: psi.active,
        pending: psi.pending,
      });
    }
  });
  card.append(openButton);
  return card;
}

function renderArcaneCard(arcane, openPowers) {
  const card = element("div", "sheet-card sheet-block-arcane");
  if (arcane.theme?.className) {
    card.classList.add(arcane.theme.className);
  }
  if (arcane.theme?.glowing === true) {
    card.classList.add("is-glowing");
  }
  const head = element("div", "sheet-block-head");
  head.append(element("h4", "sheet-block-title", arcane.title ?? "Mágia"));
  const themeLabel =
    typeof arcane.theme?.label === "string" && arcane.theme.label !== ""
      ? arcane.theme.label
      : null;
  if (themeLabel !== null) {
    head.append(element("span", "sheet-deity-badge", themeLabel));
  }
  const tags = renderSchoolTags(arcane.schools);
  if (tags !== null) {
    head.append(tags);
  }
  card.append(head);
  const quantityLabel = arcane.kind === "grace" ? "Kegy" : "Mp";
  const hero = renderPoolHero(arcane, quantityLabel);
  if (hero !== null) {
    card.append(hero);
  }
  const chips = renderPowerChips(arcane.active, arcane.pending, arcane.known);
  if (chips !== null) {
    card.append(chips);
  }
  const openButton = button(
    "sheet-powers-open-button sheet-arcane-open-button",
    `${arcane.buttonLabel ?? "Varázslatok"} (${
      Array.isArray(arcane.known) ? arcane.known.length : 0
    })`,
  );
  openButton.addEventListener("click", () => {
    if (typeof openPowers === "function") {
      openPowers({
        title: arcane.kind === "grace" ? "Fohászok" : (arcane.title ?? "Mágia"),
        subtitle: schoolSubtitle(arcane.schools, arcane.theme),
        theme: arcane.theme,
        known: arcane.known,
        active: arcane.active,
        pending: arcane.pending,
      });
    }
  });
  card.append(openButton);
  return card;
}

function renderMeCard(sheet) {
  const me = renderMagicResistance(sheet);
  if (me === null) {
    return null;
  }
  const card = element("div", "sheet-card sheet-block-me");
  card.append(me);
  return card;
}

function renderVitals(sheet) {
  const card = element("div", "sheet-card sheet-block-vitals");
  card.append(element("h3", "sheet-column-title", "Életerő"));
  const models = vitalModels(sheet);
  for (const [key, label, model] of [
    ["ep", "Ép", models.ep],
    ["fp", "Fp", models.fp],
  ]) {
    const meter = element("div", `vital-meter vital-${key}`);
    const top = element("div", "vital-head");
    top.append(element("span", "vital-label", label));
    top.append(element("span", "vital-total", String(model.total)));
    top.append(
      element(
        "span",
        "vital-sub",
        `Alap: ${model.base} · Mód.: ${signed(model.modifier)}`,
      ),
    );
    meter.append(top);
    const gauge = element("div", "vital-gauge");
    gauge.setAttribute("role", "progressbar");
    gauge.setAttribute("aria-label", label);
    gauge.setAttribute("aria-valuemin", "0");
    gauge.setAttribute("aria-valuemax", String(model.total));
    gauge.setAttribute("aria-valuenow", String(model.current));
    const track = element("div", "vital-gauge-track");
    const fill = element("div", "vital-gauge-fill");
    fill.style.width = `${model.percent}%`;
    track.append(fill);
    gauge.append(
      track,
      element("span", "vital-gauge-text", `${model.current} / ${model.total} ${label}`),
    );
    meter.append(gauge);
    card.append(meter);
  }
  return card;
}

function renderCombatCard(sheet) {
  const card = element("div", "sheet-card sheet-block-combat");
  card.append(element("h3", "sheet-column-title", "Harcértékek"));
  for (const row of combatBreakdowns(sheet)) {
    const item = element("div", "combat-row");
    item.setAttribute("data-combat", row.id);
    const main = element("div", "combat-main");
    const nameRow = element("div", "combat-name-row");
    nameRow.append(element("span", "combat-name", row.fullName));
    const lore = combatValueLore(row.id);
    if (lore !== null) {
      nameRow.append(
        infoTip({
          id: `sheet-combat-tip-${row.id}`,
          ariaLabel: `${row.fullName} ismertetője`,
          title: lore.title ?? row.fullName,
          lines: [lore.summary, lore.formula],
        }),
      );
    }
    main.append(nameRow);
    main.append(
      element(
        "span",
        "combat-breakdown",
        `Alap: ${row.base}, Fegyver: ${row.weapon}, Képzettség: ${row.skill}, MGT: ${row.armor_mgt}, Állapot: ${row.status}`,
      ),
    );
    item.append(main);
    const score = element("div", "combat-score");
    score.append(
      element("span", "combat-sub", `Alap ${row.base} · Mód. ${signed(row.modifier)}`),
    );
    score.append(element("span", "combat-total", String(row.total)));
    item.append(score);
    card.append(item);
  }
  const martial = martialRow(sheet);
  if (martial !== null) {
    const row = element("div", "sheet-martial-row", martial.text);
    row.setAttribute("data-martial", String(martial.degree));
    card.append(row);
  }
  const chips = effectChips(sheet);
  if (chips.length > 0) {
    const chipRow = element("div", "sheet-effect-chips");
    for (const chip of chips) {
      chipRow.append(element("span", "effect-chip", chip));
    }
    card.append(chipRow);
  }
  return card;
}

function renderCombat(activeHero, sheet, openPowers) {
  const column = element("section", "sheet-column");
  column.setAttribute("data-section", "combat");
  column.append(renderVitals(sheet));
  column.append(renderCombatCard(sheet));
  const sections = powerSections(sheet);
  if (sections.psi !== null) {
    column.append(renderPsiCard(sections.psi, sheet, openPowers));
  }
  if (sections.arcane !== null) {
    column.append(renderArcaneCard(sections.arcane, openPowers));
  }
  if (sections.psi === null && magicResistanceRows(sheet) !== null) {
    const meCard = renderMeCard(sheet);
    if (meCard !== null) {
      column.append(meCard);
    }
  }
  if (sections.legacy !== null) {
    column.append(optionalBlock("sheet-block-powers", "Képességek", sections.legacy));
  }
  return column;
}

function renderJellemGauge(axis, percent, left, right) {
  const gauge = element("div", `jellem-gauge jellem-gauge-${axis}`);
  const leftPole = element("span", "jellem-pole jellem-pole-left");
  const leftIcon = alignmentIconPath(left.id);
  if (leftIcon !== null) {
    const icon = element("img", "jellem-pole-icon");
    icon.src = leftIcon;
    icon.alt = left.label;
    leftPole.append(icon);
  }
  leftPole.append(element("span", "jellem-pole-label", left.label));
  gauge.append(leftPole);
  const track = element("div", `jellem-track jellem-track-${axis}`);
  const marker = element("span", "jellem-marker");
  marker.style.left = `${percent}%`;
  marker.title = `${left.label} – ${right.label}`;
  track.append(marker);
  gauge.append(track);
  const rightPole = element("span", "jellem-pole jellem-pole-right");
  const rightIcon = alignmentIconPath(right.id);
  if (rightIcon !== null) {
    const icon = element("img", "jellem-pole-icon");
    icon.src = rightIcon;
    icon.alt = right.label;
    rightPole.append(icon);
  }
  rightPole.append(element("span", "jellem-pole-label", right.label));
  gauge.append(rightPole);
  return gauge;
}

function renderJellemBlock(sheet) {
  const model = karmaBlock(sheet);
  if (model === null) {
    return null;
  }
  const block = element("div", "sheet-card sheet-block-jellem");
  const head = element("div", "sheet-block-head");
  head.append(element("h4", "sheet-block-title", "Jellem"));
  const badgeText =
    typeof model.displayLabel === "string" && model.displayLabel !== ""
      ? model.displayLabel
      : "Semleges";
  head.append(element("span", "jellem-summary-badge", badgeText));
  block.append(head);
  const gauges = element("div", "jellem-gauges");
  gauges.append(
    renderJellemGauge(
      "order",
      model.orderPercent,
      { id: "kaosz", label: "Káosz" },
      { id: "rend", label: "Rend" },
    ),
  );
  gauges.append(
    renderJellemGauge(
      "life",
      model.lifePercent,
      { id: "halal", label: "Halál" },
      { id: "elet", label: "Élet" },
    ),
  );
  block.append(gauges);
  const values = element("div", "jellem-values");
  values.append(
    element(
      "span",
      "jellem-value jellem-value-order",
      `Káosz–Rend: ${signed(model.orderChaos)}`,
    ),
  );
  values.append(
    element(
      "span",
      "jellem-value jellem-value-life",
      `Halál–Élet: ${signed(model.lifeDeath)}`,
    ),
  );
  block.append(values);
  return block;
}

function renderSkills(sheet) {
  const column = element("section", "sheet-column");
  column.setAttribute("data-section", "skills");
  const jellem = renderJellemBlock(sheet);
  if (jellem !== null) {
    column.append(jellem);
  }
  const card = element("div", "sheet-card sheet-block-skills");
  card.append(element("h3", "sheet-column-title", "Képzettségek"));
  for (const group of skillGroups(sheet)) {
    const groupNode = element("div", "skill-group");
    groupNode.setAttribute("data-group", group.group);
    groupNode.append(element("h4", "skill-group-title", group.label));
    for (const skill of group.skills) {
      const row = element("div", "skill-row");
      row.setAttribute("data-skill", skill.id);
      if (typeof skill.hint === "string") {
        row.title = skill.hint;
      }
      const iconPath = skillIconPath(skill.id);
      if (iconPath !== null) {
        const icon = element("img", "skill-row-icon");
        icon.src = iconPath;
        icon.alt = "";
        row.append(icon);
      }
      row.append(element("span", "skill-name", skill.displayName));
      row.append(element("span", "skill-level", skill.levelText));
      groupNode.append(row);
    }
    card.append(groupNode);
  }
  column.append(card);
  return column;
}

const HM_STATS = [
  ["ke", "KÉ"],
  ["te", "TÉ"],
  ["ve", "VÉ"],
  ["ce", "CÉ"],
];

function attributeName(sheet, id) {
  const rows = Array.isArray(sheet?.level_up?.attributes) ? sheet.level_up.attributes : [];
  const row = rows.find((entry) => entry?.id === id);
  return row?.name ?? id;
}

function isUnarmedSkill(skill) {
  return skill.id === "pusztakezes_harc" || skill.weapon_id === "unarmed";
}

function sameSkillTarget(entry, skill) {
  if (!entry || entry.skill !== skill.id) {
    return false;
  }
  if (isUnarmedSkill(skill)) {
    return true;
  }
  if (skill.weapon_id === null || skill.weapon_id === undefined) {
    return entry.weapon === null || entry.weapon === undefined;
  }
  return entry.weapon === skill.weapon_id;
}

function findSkillPurchase(draft, skill) {
  return (draft?.skill_purchases ?? []).find((entry) => sameSkillTarget(entry, skill)) ?? null;
}

function findAttributeRaise(draft, skill) {
  return (draft?.attribute_raises ?? []).find((entry) => sameSkillTarget(entry, skill)) ?? null;
}

function skillTargetFields(skill) {
  const fields = { skill: skill.id };
  if (
    !isUnarmedSkill(skill) &&
    skill.weapon_id !== null &&
    skill.weapon_id !== undefined &&
    skill.weapon_id !== "unarmed"
  ) {
    fields.weapon = skill.weapon_id;
  }
  return fields;
}

function stepButton(className, text, data, handler) {
  const node = button(className, text);
  for (const [key, value] of Object.entries(data)) {
    if (value !== null && value !== undefined) {
      node.setAttribute(key, String(value));
    }
  }
  node.addEventListener("click", handler);
  return node;
}

function statControlRow({
  rowClass,
  label,
  value,
  minusClass,
  plusClass,
  data,
  hint,
  minusDisabled = false,
  plusDisabled = false,
  minusTitle = "",
  plusTitle = "",
  onMinus,
  onPlus,
}) {
  const row = element("div", `sheet-levelup-row ${rowClass}`);
  row.setAttribute("data-kind", data["data-kind"] ?? "");
  if (data["data-stat"] !== undefined) {
    row.setAttribute("data-stat", String(data["data-stat"]));
  }
  row.append(element("span", "sheet-levelup-row-label", label));
  const controls = element("div", "sheet-levelup-row-controls");
  const minus = stepButton(
    `sheet-levelup-step-minus ${minusClass}`,
    "-",
    { ...data, "data-delta": -1 },
    onMinus,
  );
  minus.disabled = minusDisabled;
  if (minusTitle !== "") {
    minus.title = minusTitle;
    minus.setAttribute("aria-disabled", "true");
  }
  const plus = stepButton(
    `sheet-levelup-step-plus ${plusClass}`,
    "+",
    { ...data, "data-delta": 1 },
    onPlus,
  );
  plus.disabled = plusDisabled;
  if (plusTitle !== "") {
    plus.title = plusTitle;
    plus.setAttribute("aria-disabled", "true");
  }
  controls.append(minus, element("span", "sheet-levelup-row-value", String(value)), plus);
  row.append(controls);
  if (hint !== undefined && hint !== "") {
    row.append(element("span", "sheet-levelup-row-hint", hint));
  }
  return row;
}

function skillMonogram(skill) {
  const source = String(skill?.name ?? skill?.id ?? "?").trim();
  return source === "" ? "?" : source.charAt(0).toLocaleUpperCase("hu-HU");
}

function levelUpSkillGroups(skills) {
  const hasGroups = skills.some(
    (skill) =>
      skill?.id === "fegyverhasznalat" ||
      (typeof skill?.group === "string" && skill.group !== ""),
  );
  if (!hasGroups) {
    return null;
  }
  const buckets = new Map();
  for (const skill of skills) {
    const group =
      skill?.id === "fegyverhasznalat"
        ? "fegyverhasznalat"
        : typeof skill?.group === "string" && skill.group !== ""
          ? skill.group
          : "egyeb";
    if (!buckets.has(group)) {
      buckets.set(group, []);
    }
    buckets.get(group).push(skill);
  }
  const known = SKILL_GROUP_ORDER.filter((group) => buckets.has(group));
  const unknown = [...buckets.keys()].filter(
    (group) => !SKILL_GROUP_ORDER.includes(group),
  );
  return [...known, ...unknown].map((group) => ({
    group,
    label: SKILL_GROUP_LABELS[group] ?? (group === "egyeb" ? "Egyéb" : group),
    skills: buckets.get(group),
  }));
}

function renderLevelUpSkillRow(sheet, skill, draft, handlers) {
  const row = element("div", "sheet-skill-tree-row");
  row.setAttribute("data-skill", skill.id);
  row.setAttribute("data-kind", skill.kind);
  if (skill.weapon_id !== null && skill.weapon_id !== undefined) {
    row.setAttribute("data-weapon", String(skill.weapon_id));
  }
  const iconPath = skillIconPath(skill.id);
  if (iconPath !== null) {
    const icon = element("img", "skill-row-icon");
    icon.src = iconPath;
    icon.alt = "";
    row.append(icon);
  } else {
    const fallback = element("span", "skill-row-icon-fallback", skillMonogram(skill));
    fallback.setAttribute("aria-hidden", "true");
    row.append(fallback);
  }
  const name = element("span", "sheet-skill-name", skill.name ?? skill.id);
  row.append(name);
  if (skill.weapon !== null && skill.weapon !== undefined && skill.weapon !== "") {
    row.append(element("span", "sheet-skill-weapon", String(skill.weapon)));
  }
  const unlockText = unlockedPowerText(skill, findSkillPurchase(draft, skill)?.to);
  if (unlockText !== "") {
    row.append(element("span", "sheet-skill-unlocks", unlockText));
  }
  const costs = sheet?.level_up?.costs ?? {};
  if (skill.kind === "percent") {
    const current = Number.isFinite(skill.current_level) ? skill.current_level : 0;
    const purchase = findSkillPurchase(draft, skill);
    const steps = Number.isFinite(purchase?.percent_steps) ? purchase.percent_steps : 0;
    const increment = Number.isFinite(skill.percent_increment) ? skill.percent_increment : 0;
    const stepCost = Number.isFinite(costs.percent_step_cost) ? costs.percent_step_cost : 0;
    row.append(element("span", "sheet-skill-level", `${current}%`));
    row.append(
      element(
        "span",
        "sheet-skill-meta",
        `${increment}% / lépés · ${stepCost} Kp / lépés`,
      ),
    );
    row.append(element("span", "sheet-skill-steps", `${steps} lépés`));
    const controls = element("div", "sheet-skill-controls");
    const minus = stepButton(
      "sheet-levelup-step-minus sheet-skill-minus",
      "-",
      { "data-kind": "skill_percent", "data-skill": skill.id, "data-delta": -1 },
      () => handlers.onChange({ kind: "skill_percent", skill: skill.id, delta: -1 }),
    );
    minus.disabled = steps <= 0;
    const plus = stepButton(
      "sheet-levelup-step-plus sheet-skill-plus",
      "+",
      { "data-kind": "skill_percent", "data-skill": skill.id, "data-delta": 1 },
      () => handlers.onChange({ kind: "skill_percent", skill: skill.id, delta: 1 }),
    );
    controls.append(minus, plus);
    row.append(controls);
  } else {
    const current = Number.isFinite(skill.current_level) ? skill.current_level : 0;
    const max = Number.isFinite(skill.max_level) ? skill.max_level : current;
    const purchase = findSkillPurchase(draft, skill);
    const selected = purchase && Number.isFinite(purchase.to) ? purchase.to : current;
    const levelText =
      selected === current ? `${selected}. fok` : `${current} → ${selected}. fok`;
    row.append(element("span", "sheet-skill-level", levelText));
    const costHint = nextCostHint(skill.next_cost);
    if (costHint !== "") {
      row.append(element("span", "sheet-levelup-row-hint", costHint));
    }
    const target = skillTargetFields(skill);
    const controls = element("div", "sheet-skill-controls");
    const minus = stepButton(
      "sheet-levelup-step-minus sheet-skill-minus",
      "-",
      {
        "data-kind": "skill_degree",
        "data-skill": skill.id,
        "data-weapon": target.weapon,
        "data-delta": -1,
      },
      () => handlers.onChange({ ...target, kind: "skill_degree", to: selected - 1 }),
    );
    minus.disabled = selected <= current;
    const plus = stepButton(
      "sheet-levelup-step-plus sheet-skill-plus",
      "+",
      {
        "data-kind": "skill_degree",
        "data-skill": skill.id,
        "data-weapon": target.weapon,
        "data-delta": 1,
      },
      () => handlers.onChange({ ...target, kind: "skill_degree", to: selected + 1 }),
    );
    plus.disabled = selected >= max;
    controls.append(minus, plus);
    row.append(controls);
    const needsRaise =
      skill.attribute_raise_needed === true || (current < 4 && selected >= 4);
    if (needsRaise) {
      const raise = findAttributeRaise(draft, skill);
      const select = element("select", "sheet-skill-attribute");
      select.setAttribute("data-kind", "attribute_raise");
      select.setAttribute("data-skill", skill.id);
      if (target.weapon !== undefined) {
        select.setAttribute("data-weapon", String(target.weapon));
      }
      const placeholder = element("option", "", "Tulajdonság...");
      placeholder.value = "";
      select.append(placeholder);
      for (const attribute of Array.isArray(skill.attributes) ? skill.attributes : []) {
        const option = element("option", "", attributeName(sheet, attribute));
        option.value = attribute;
        select.append(option);
      }
      select.value = raise?.attribute ?? "";
      select.addEventListener("change", () => {
        handlers.onChange({
          ...target,
          kind: "attribute_raise",
          attribute: select.value,
        });
      });
      row.append(select);
    }
  }
  const skillReason = kpText(skill.reason);
  if (skillReason !== "") {
    row.append(element("span", "sheet-skill-reason", skillReason));
  }
  return row;
}

function renderLevelUpEditor(activeHero, draft, preview, handlers) {
  const sheet = activeHero.sheet;
  const levelUp = sheet?.level_up;
  if (!levelUp) {
    return null;
  }
  const currentDraft = draft ?? createLevelUpDraft(sheet);
  const costs = levelUp.costs ?? {};
  const editor = element("section", "sheet-levelup-editor");
  editor.setAttribute("data-hero", activeHero.id);
  editor.append(
    element(
      "h3",
      "sheet-levelup-title",
      levelUp.next_level === null || levelUp.next_level === undefined
        ? "Szintlépés"
        : `Szintlépés – ${levelUp.next_level}. szint`,
    ),
  );

  const summary = levelUpSummary(sheet, preview, currentDraft);
  const previewBox = element("div", "sheet-levelup-preview");
  const validityText =
    preview === null || preview === undefined
      ? "Válassz vásárlást."
      : summary.valid
        ? "Érvényes választás."
        : "Érvénytelen választás.";
  previewBox.append(element("span", "sheet-levelup-valid", validityText));
  let reasonText = summary.reason;
  if (
    reasonText === null &&
    preview !== null &&
    preview !== undefined &&
    preview.valid !== true
  ) {
    reasonText =
      summary.kapRemaining !== null && summary.kapRemaining < 0
        ? "Nincs elég Kp a vásárlásra."
        : "A választás nem érvényes.";
  }
  if (typeof reasonText === "string" && reasonText !== "") {
    previewBox.append(element("span", "sheet-levelup-reason", reasonText));
  }
  if (summary.warning !== null) {
    const warningNode = element("p", "sheet-levelup-warning", summary.warning);
    warningNode.setAttribute("role", "alert");
    previewBox.append(warningNode);
  }
  if (summary.automatic !== null) {
    const automatic = summary.automatic;
    const automaticTotal =
      (automatic.hm_points ?? 0) +
      (automatic.fp ?? 0) +
      (automatic.psi ?? 0) +
      (automatic.attribute_raises ?? 0);
    if (automaticTotal > 0) {
      previewBox.append(
        element(
          "span",
          "sheet-levelup-automatic",
          `Automatikus: ${automatic.hm_points ?? 0} HM, ${automatic.fp ?? 0} Fp, ${automatic.psi ?? 0} Ψp, ${automatic.attribute_raises ?? 0} tulajdonságemelés`,
        ),
      );
    }
  }
  const information = Array.isArray(preview?.information)
    ? preview.information
    : Array.isArray(levelUp.information)
      ? levelUp.information
      : [];
  for (const notice of information) {
    if (typeof notice === "string" && notice !== "") {
      const noticeNode = element("p", "sheet-levelup-information", notice);
      noticeNode.setAttribute("role", "status");
      previewBox.append(noticeNode);
    }
  }
  editor.append(previewBox);

  const direct = element("div", "sheet-levelup-group sheet-levelup-direct");
  direct.append(element("h4", "sheet-levelup-group-title", "Közvetlen vásárlás"));
  for (const [stat, label] of HM_STATS) {
    const value = currentDraft.hm_purchases?.[stat] ?? 0;
    direct.append(
      statControlRow({
        rowClass: "sheet-levelup-hm-row",
        label,
        value,
        minusClass: "sheet-hm-minus",
        plusClass: "sheet-hm-plus",
        data: { "data-kind": "hm", "data-stat": stat },
        hint: `${costs.hm ?? 0} Kp / pont`,
        onMinus: () => handlers.onChange({ kind: "hm", stat, delta: -1 }),
        onPlus: () => handlers.onChange({ kind: "hm", stat, delta: 1 }),
      }),
    );
  }
  direct.append(
    statControlRow({
      rowClass: "sheet-levelup-fp-row",
      label: "Fp",
      value: currentDraft.fp_purchase ?? 0,
      minusClass: "sheet-fp-minus",
      plusClass: "sheet-fp-plus",
      data: { "data-kind": "fp" },
      hint: `${costs.fp ?? 0} Kp / pont`,
      onMinus: () => handlers.onChange({ kind: "fp", delta: -1 }),
      onPlus: () => handlers.onChange({ kind: "fp", delta: 1 }),
    }),
  );
  const pools = Array.isArray(sheet?.powers?.pools) ? sheet.powers.pools : [];
  const hasPool = (kind) =>
    pools.some((pool) => pool !== null && typeof pool === "object" && pool.id === kind);
  if (hasPool("psi")) {
    direct.append(
      statControlRow({
        rowClass: "sheet-levelup-psi-row",
        label: "Ψp",
        value: currentDraft.psi_purchase ?? 0,
        minusClass: "sheet-psi-minus",
        plusClass: "sheet-psi-plus",
        data: { "data-kind": "psi" },
        hint: `${costs.psi ?? 0} Kp / pont`,
        onMinus: () => handlers.onChange({ kind: "psi", delta: -1 }),
        onPlus: () => handlers.onChange({ kind: "psi", delta: 1 }),
      }),
    );
  }
  for (const [kind, label] of [
    ["grace", "Kegy"],
    ["mana", "Mana"],
  ]) {
    if (!hasPool(kind)) {
      continue;
    }
    direct.append(
      statControlRow({
        rowClass: `sheet-levelup-${kind}-row`,
        label,
        value: currentDraft[`${kind}_purchase`] ?? 0,
        minusClass: `sheet-${kind}-minus`,
        plusClass: `sheet-${kind}-plus`,
        data: { "data-kind": kind },
        hint: `${costs[kind] ?? 0} Kp / pont`,
        onMinus: () => handlers.onChange({ kind, delta: -1 }),
        onPlus: () => handlers.onChange({ kind, delta: 1 }),
      }),
    );
  }
  editor.append(direct);

  const autoHm = levelUp.auto_hm ?? {};
  const automaticHmPoints = Number.isInteger(autoHm.points) ? autoHm.points : 0;
  if (automaticHmPoints > 0) {
    const autoGroup = element("div", "sheet-levelup-group sheet-levelup-auto-hm");
    autoGroup.append(element("h4", "sheet-levelup-group-title", "Automatikus HM elosztása"));
    const autoHmEnabled = autoHm.enabled === true;
    const autoHmReason = kpText(autoHm.reason);
    autoGroup.append(
      element("span", "sheet-auto-hm-hint", `Hátralévő automatikus HM: ${automaticHmPoints}`),
    );
    if (!autoHmEnabled && autoHmReason !== "") {
      autoGroup.append(element("p", "sheet-auto-hm-reason", autoHmReason));
    }
    for (const [stat, label] of HM_STATS) {
      const value = currentDraft.auto_hm?.[stat] ?? 0;
      autoGroup.append(
        statControlRow({
          rowClass: "sheet-levelup-auto-hm-row",
          label,
          value,
          minusClass: "sheet-auto-hm-minus",
          plusClass: "sheet-auto-hm-plus",
          data: { "data-kind": "auto_hm", "data-stat": stat },
          minusDisabled: !autoHmEnabled,
          plusDisabled: !autoHmEnabled,
          minusTitle: autoHmEnabled ? "" : autoHmReason,
          plusTitle: autoHmEnabled ? "" : autoHmReason,
          onMinus: () => handlers.onChange({ kind: "auto_hm", stat, delta: -1 }),
          onPlus: () => handlers.onChange({ kind: "auto_hm", stat, delta: 1 }),
        }),
      );
    }
    editor.append(autoGroup);
  }

  const skills = Array.isArray(levelUp.skills) ? levelUp.skills : [];
  if (skills.length > 0) {
    const skillGroup = element("div", "sheet-levelup-group sheet-levelup-skills");
    skillGroup.append(element("h4", "sheet-levelup-group-title", "Képzettségek"));
    const tree = element("div", "sheet-skill-tree");
    const groups = levelUpSkillGroups(skills);
    if (groups === null) {
      for (const skill of skills) {
        tree.append(renderLevelUpSkillRow(sheet, skill, currentDraft, handlers));
      }
    } else {
      for (const group of groups) {
        const groupNode = element("div", "skill-group");
        groupNode.setAttribute("data-group", group.group);
        groupNode.append(element("h4", "skill-group-title", group.label));
        for (const skill of group.skills) {
          groupNode.append(renderLevelUpSkillRow(sheet, skill, currentDraft, handlers));
        }
        tree.append(groupNode);
      }
    }
    skillGroup.append(tree);
    editor.append(skillGroup);
  }

  const actions = element("div", "sheet-levelup-actions");
  actions.append(
    element(
      "span",
      "sheet-levelup-kap",
      Number.isFinite(summary.kapRemaining)
        ? `Hátralévő Kp: ${summary.kapRemaining}`
        : "Hátralévő Kp: –",
    ),
  );
  const commit = button("sheet-levelup-commit", "Szintlépés");
  commit.disabled = !canCommit(sheet, preview);
  commit.addEventListener("click", () => {
    if (canCommit(sheet, preview)) {
      handlers.onCommit();
    }
  });
  const cancel = button("sheet-levelup-cancel", "Mégse");
  cancel.addEventListener("click", () => handlers.onCancel());
  actions.append(commit, cancel);
  editor.append(actions);
  return editor;
}

export function createCharacterSheetPanel({
  container = null,
  onClose = () => {},
  onSelectHero = null,
  portraitIcon = null,
  weaponIcon = null,
  onLevelUpPreview = null,
  onLevelUpCommit = null,
} = {}) {
  let isOpenFlag = false;
  let selectedId = null;
  let activeSection = "attributes";
  let lastView = null;
  let sectionTabs = [];
  let sectionColumns = [];
  let editing = false;
  let draft = null;
  let draftHeroId = null;
  let preview = null;
  let openSheetDialog = null;

  const elementRoot = element("section", "character-sheet-panel mission-overlay");
  elementRoot.setAttribute("role", "dialog");
  elementRoot.setAttribute("aria-label", "Karakterlap");
  elementRoot.hidden = true;
  if (container !== null && typeof container.append === "function") {
    container.append(elementRoot);
  }

  function resetEditor() {
    editing = false;
    draft = null;
    draftHeroId = null;
    preview = null;
  }

  function completeLevelUp() {
    resetEditor();
    if (isOpenFlag) {
      render(lastView);
    }
  }

  function applyView(view) {
    lastView = view;
    if (view === null || typeof view !== "object") {
      return;
    }
    if (Object.hasOwn(view, "levelUpPreview")) {
      preview = view.levelUpPreview ?? null;
    }
    if (Object.hasOwn(view, "editing")) {
      if (view.editing === true) {
        editing = true;
      } else {
        editing = false;
        draft = null;
        draftHeroId = null;
      }
    }
  }

  function applySection(section) {
    activeSection = section;
    for (const tab of sectionTabs) {
      tab.classList.toggle("is-active", tab.getAttribute("data-section") === activeSection);
    }
    for (const column of sectionColumns) {
      column.classList.toggle("is-active", column.getAttribute("data-section") === activeSection);
    }
  }

  function renderHeroTabs(heroes, activeHero) {
    const tabs = element("div", "sheet-hero-tabs");
    for (const hero of heroes) {
      const tab = button("sheet-hero-tab", "");
      tab.setAttribute("data-hero", hero.id);
      tab.setAttribute("aria-selected", String(hero.id === activeHero.id));
      if (hero.id === activeHero.id) {
        tab.classList.add("is-active");
      }
      const header = sheetHeader(hero.sheet);
      tab.append(element("span", "sheet-hero-tab-name", header.name ?? hero.name ?? ""));
      if (header.level !== null && header.level !== undefined) {
        tab.append(element("span", "sheet-hero-tab-level", `${header.level}. szint`));
      }
      tab.addEventListener("click", () => {
        selectedId = hero.id;
        resetEditor();
        if (typeof onSelectHero === "function") {
          onSelectHero(hero.id);
        }
        render(lastView);
      });
      tabs.append(tab);
    }
    return tabs;
  }

  function renderSectionTabs() {
    const tabs = element("div", "sheet-section-tabs");
    const buttons = [];
    for (const [section, label] of SECTIONS) {
      const tab = button("sheet-section-tab", label);
      tab.setAttribute("data-section", section);
      tab.classList.toggle("is-active", section === activeSection);
      tab.addEventListener("click", () => applySection(section));
      buttons.push(tab);
      tabs.append(tab);
    }
    return { tabs, buttons };
  }

  function showDialog(api) {
    if (openSheetDialog !== null) {
      if (typeof openSheetDialog.close === "function") {
        openSheetDialog.close();
      }
      if (typeof openSheetDialog.dialog?.remove === "function") {
        openSheetDialog.dialog.remove();
      }
    }
    openSheetDialog = api;
    elementRoot.append(api.dialog);
    if (typeof api.open === "function") {
      api.open();
    }
  }

  function toggleLevelUpEditing(activeHero) {
    const entering = !editing;
    if (editing) {
      resetEditor();
    } else {
      editing = true;
      draft = createLevelUpDraft(activeHero.sheet);
      draftHeroId = activeHero.id;
      preview = null;
    }
    render(lastView);
    if (entering && typeof onLevelUpPreview === "function") {
      onLevelUpPreview(activeHero.id, selectionForRequest(draft));
    }
  }

  function changeLevelUp(activeHero, action) {
    draft = stepSelection(
      activeHero.sheet,
      draft ?? createLevelUpDraft(activeHero.sheet),
      action,
    );
    draftHeroId = activeHero.id;
    preview = null;
    render(lastView);
    if (typeof onLevelUpPreview === "function") {
      onLevelUpPreview(activeHero.id, selectionForRequest(draft));
    }
  }

  function commitLevelUp(activeHero) {
    if (typeof onLevelUpCommit !== "function") {
      return;
    }
    const selection = selectionForRequest(draft ?? createLevelUpDraft(activeHero.sheet));
    onLevelUpCommit(activeHero.id, selection);
  }

  function render(view) {
    lastView = view;
    const heroes = Array.isArray(view?.heroes) ? view.heroes : [];
    if (!heroes.some((hero) => hero.id === selectedId)) {
      const viewSelected = heroes.some((hero) => hero.id === view?.selectedId)
        ? view?.selectedId
        : null;
      selectedId = viewSelected ?? heroes[0]?.id ?? null;
    }
    elementRoot.replaceChildren();
    openSheetDialog = null;
    const topbar = element("div", "sheet-topbar");
    const content = element("div", "sheet-content");
    const closeButton = button("character-sheet-close", "Bezár");
    closeButton.addEventListener("click", () => {
      close();
    });
    const activeHero = heroes.find((hero) => hero.id === selectedId) ?? null;
    if (activeHero === null) {
      topbar.append(closeButton);
      elementRoot.append(topbar, content);
      for (const ornament of renderOrnaments()) {
        elementRoot.append(ornament);
      }
      sectionTabs = [];
      sectionColumns = [];
      return;
    }
    if (editing && (draft === null || draftHeroId !== activeHero.id)) {
      draft = createLevelUpDraft(activeHero.sheet);
      draftHeroId = activeHero.id;
    }
    topbar.append(renderHeroTabs(heroes, activeHero), closeButton);
    elementRoot.append(topbar);
    content.append(
      renderHeader(activeHero, portraitIcon, {
        editing,
        onToggleLevelUp: () => toggleLevelUpEditing(activeHero),
      }),
    );
    if (editing) {
      const editor = renderLevelUpEditor(activeHero, draft, preview, {
        onChange: (action) => changeLevelUp(activeHero, action),
        onCommit: () => commitLevelUp(activeHero),
        onCancel: () => {
          resetEditor();
          render(lastView);
        },
      });
      if (editor !== null) {
        content.append(editor);
      }
    }
    const sectionTabsResult = renderSectionTabs();
    sectionTabs = sectionTabsResult.buttons;
    content.append(sectionTabsResult.tabs);
    const columns = element("div", "sheet-columns");
    const openGraph = () => {
      showDialog(createSkillGraphDialog(skillGraphModel(activeHero.sheet)));
    };
    const openPowers = (options) => {
      showDialog(createPowersDialog(options));
    };
    const attributesColumn = renderAttributes(activeHero.sheet, openGraph);
    const combatColumn = renderCombat(activeHero, activeHero.sheet, openPowers);
    const skillsColumn = renderSkills(activeHero.sheet);
    sectionColumns = [attributesColumn, combatColumn, skillsColumn];
    for (const column of sectionColumns) {
      column.classList.toggle(
        "is-active",
        column.getAttribute("data-section") === activeSection,
      );
      columns.append(column);
    }
    content.append(columns);
    elementRoot.append(content);
    for (const ornament of renderOrnaments()) {
      elementRoot.append(ornament);
    }
  }

  function open(view) {
    elementRoot.hidden = false;
    isOpenFlag = true;
    selectedId = typeof view?.selectedId === "string" ? view.selectedId : null;
    applyView(view);
    render(view);
  }

  function update(view) {
    applyView(view);
    if (isOpenFlag) {
      render(view);
    }
  }

  function setLevelUpPreview(nextPreview) {
    preview = nextPreview ?? null;
    if (isOpenFlag) {
      render(lastView);
    }
  }

  function close() {
    const wasOpen = isOpenFlag;
    if (openSheetDialog !== null) {
      if (typeof openSheetDialog.close === "function") {
        openSheetDialog.close();
      }
      openSheetDialog = null;
    }
    elementRoot.hidden = true;
    isOpenFlag = false;
    if (wasOpen) {
      onClose();
    }
  }

  function toggle(view) {
    if (isOpenFlag) {
      close();
    } else {
      open(view);
    }
  }

  function isOpen() {
    return isOpenFlag;
  }

  return {
    element: elementRoot,
    open,
    update,
    setLevelUpPreview,
    completeLevelUp,
    close,
    toggle,
    isOpen,
  };
}
