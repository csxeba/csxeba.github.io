import { buildRows, filterRows, groupByRound } from "./src/inspector-model.js";
import { availableSeeds, loadFight, verifyFight } from "./src/fight-source.js";

const EVENT_LABELS = {
  round_start: "Kör kezdete",
  initiative: "Kezdeményezés",
  attack: "Támadás",
  hit_location: "Találati hely",
  damage: "Sebzés",
  armor_wear: "Páncélkopás",
  state_change: "Állapotváltozás",
  attribute_check: "Tulajdonságpróba",
  combat_end: "Harc vége",
};

const BADGE_CLASSES = {
  "01": "badge-auto",
  "00": "badge-auto",
  Túlütés: "badge-overstrike",
  egyszerre: "badge-simultaneous",
  "Ép-veszteség": "badge-ep",
  "utolsóként (Ép)": "badge-last",
};

const state = {
  response: null,
  rows: [],
  names: new Map(),
  actor: "",
  types: [],
  onlyHits: false,
  narration: false,
};

const statusEl = document.getElementById("status");
const summaryEl = document.getElementById("summary");
const controlsEl = document.getElementById("controls");
const roundsEl = document.getElementById("rounds");
const seedInput = document.getElementById("seed-input");
const goldenGroup = document.getElementById("golden-group");
const goldenSelect = document.getElementById("golden-select");
const goldenLoad = document.getElementById("golden-load");
const fileInput = document.getElementById("file-input");
const actorFilter = document.getElementById("actor-filter");
const typeFilter = document.getElementById("type-filter");
const onlyHits = document.getElementById("only-hits");
const narrationToggle = document.getElementById("narration-toggle");
const loadForm = document.getElementById("load-form");

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined && text !== null) {
    node.textContent = text;
  }
  return node;
}

function cell(className, text) {
  return element("td", className, text);
}

function setStatus(message, isError) {
  statusEl.textContent = message;
  statusEl.classList.toggle("is-error", Boolean(isError));
}

function nameOf(id) {
  return state.names.get(id) ?? id ?? "—";
}

function outcomeText(response) {
  const outcome = response.outcome ?? {};
  const rounds = outcome.rounds;
  if (outcome.kind === "win") {
    return `${nameOf(outcome.winner)} győzött (${rounds}. kör)`;
  }
  if (outcome.kind === "draw") {
    return `döntetlen (${rounds}. kör)`;
  }
  return `nem dőlt el (${rounds} kör alatt)`;
}

function addPairs(list, label, value) {
  list.append(element("dt", "", label));
  list.append(element("dd", "", value));
}

function renderSummary() {
  const response = state.response;
  summaryEl.replaceChildren();
  summaryEl.hidden = false;

  const meta = element("div", "fight-meta");
  meta.append(element("span", "meta-item", `Seed: ${response.seed}`));
  meta.append(
    element(
      "span",
      `meta-item outcome outcome-${response.outcome?.kind ?? "unknown"}`,
      outcomeText(response),
    ),
  );
  summaryEl.append(meta);

  const grid = element("div", "fighter-grid");
  for (const fighter of response.fighters ?? []) {
    const card = element("article", "fighter-card");
    card.append(element("h2", "fighter-name", fighter.name));
    const list = element("dl", "fighter-stats");
    addPairs(list, "Fegyver", fighter.weapon);
    addPairs(list, "Páncél", fighter.armor ?? "nincs");
    addPairs(list, "Max Fp / Ép", `${fighter.max_fp} / ${fighter.max_ep}`);
    card.append(list);
    grid.append(card);
  }
  summaryEl.append(grid);
}

function renderFilters() {
  actorFilter.replaceChildren(element("option", "", "mind"));
  actorFilter.firstChild.value = "";
  for (const fighter of state.response.fighters ?? []) {
    const option = element("option", "", fighter.name);
    option.value = fighter.id;
    actorFilter.append(option);
  }

  typeFilter.replaceChildren(element("option", "", "mind"));
  typeFilter.firstChild.value = "";
  for (const [type, label] of Object.entries(EVENT_LABELS)) {
    const option = element("option", "", label);
    option.value = type;
    typeFilter.append(option);
  }

  actorFilter.value = state.actor;
  typeFilter.value = "";
  onlyHits.checked = state.onlyHits;
  narrationToggle.checked = state.narration;
  controlsEl.hidden = false;
}

function badgesNode(badges) {
  const wrap = element("span", "badges");
  for (const badge of badges) {
    wrap.append(
      element("span", `badge ${BADGE_CLASSES[badge] ?? "badge-generic"}`, badge),
    );
  }
  return wrap;
}

function whoText(row) {
  if (row.actor && row.target) {
    return `${nameOf(row.actor)} → ${nameOf(row.target)}`;
  }
  if (row.actor) {
    return nameOf(row.actor);
  }
  if (row.target) {
    return `→ ${nameOf(row.target)}`;
  }
  return "—";
}

function poolText(row) {
  const wrap = element("span", "pool-values");
  for (const id of Object.keys(row.fpAfter)) {
    const line = element("span", "pool-fighter");
    line.append(element("span", "pool-name", nameOf(id)));
    line.append(document.createTextNode(` Fp ${row.fpAfter[id]} / Ép ${row.epAfter[id]}`));
    wrap.append(line);
  }
  return wrap;
}

function summaryText(group) {
  const parts = [];
  for (const [id, stat] of Object.entries(group.summary)) {
    parts.push(
      `${nameOf(id)}: ${stat.attacks} támadás, ${stat.hits} találat, ` +
        `${stat.overstrikes} túlütés, elvesztett: ${stat.fpLost} Fp, ${stat.epLost} Ép`,
    );
  }
  return parts.join(" · ");
}

function tableHeader() {
  const head = element("thead");
  const row = element("tr");
  for (const label of [
    "#",
    "Szegmens",
    "Ki",
    "Esemény",
    "Dobás",
    "Számítás",
    "Eredmény",
    "Fp/Ép",
    "Forrás",
  ]) {
    row.append(element("th", "", label));
  }
  head.append(row);
  return head;
}

function tableRow(row) {
  const tr = element("tr", `event-row row-${row.type}`);
  tr.append(cell("col-index", String(row.index + 1)));
  tr.append(cell("col-segment", String(row.segment)));
  tr.append(cell("col-who", whoText(row)));

  const typeCell = cell("col-event");
  typeCell.append(element("span", "event-type", EVENT_LABELS[row.type] ?? row.type));
  if (row.badges.length > 0) {
    typeCell.append(badgesNode(row.badges));
  }
  tr.append(typeCell);

  tr.append(cell("col-dice", row.dice || "—"));
  tr.append(cell("col-calc", row.calc || "—"));
  tr.append(cell("col-result", row.result || "—"));
  const poolCell = cell("col-pool");
  poolCell.append(poolText(row));
  tr.append(poolCell);
  tr.append(cell("col-source", row.source || "—"));
  return tr;
}

function narrationRow(row) {
  const tr = element("tr", "narration-row");
  const td = element("td", "narration-text", row.text);
  td.colSpan = 9;
  tr.append(td);
  return tr;
}

function renderRound(group) {
  const details = element("details", "round-block");
  details.open = true;

  const head = element("summary", "round-head");
  head.append(element("span", "round-title", `${group.round}. kör`));

  if (group.initiative) {
    const initiative = element("span", "initiative-line");
    initiative.append(element("span", "initiative-label", "Kezdeményezés: "));
    initiative.append(
      document.createTextNode(
        `${group.initiative.dice} → ${group.initiative.calc} → ${group.initiative.result}`,
      ),
    );
    head.append(initiative);
    if (group.initiative.badges.length > 0) {
      head.append(badgesNode(group.initiative.badges));
    }
  } else {
    head.append(element("span", "initiative-line", "Nincs kezdeményezés esemény"));
  }

  head.append(element("span", "round-summary", summaryText(group)));
  details.append(head);

  const wrapper = element("div", "table-wrap");
  const table = element("table", "event-table");
  table.append(tableHeader());
  const body = element("tbody");
  for (const row of group.rows) {
    body.append(tableRow(row));
    if (state.narration && row.text) {
      body.append(narrationRow(row));
    }
  }
  table.append(body);
  wrapper.append(table);
  details.append(wrapper);
  return details;
}

function renderRounds() {
  if (state.response === null) {
    return;
  }
  const filtered = filterRows(state.rows, {
    actor: state.actor || undefined,
    types: state.types,
    onlyHits: state.onlyHits,
  });
  const groups = groupByRound(filtered);
  roundsEl.replaceChildren();
  if (groups.length === 0) {
    roundsEl.append(element("p", "empty", "Nincs a szűrésnek megfelelő esemény."));
    return;
  }
  for (const group of groups) {
    roundsEl.append(renderRound(group));
  }
}

function loadResponse(response) {
  state.response = response;
  state.rows = buildRows(response);
  state.names = new Map(
    (response.fighters ?? []).map((fighter) => [fighter.id, fighter.name]),
  );
  state.actor = "";
  state.types = [];
  state.onlyHits = false;
  state.narration = false;
  renderSummary();
  renderFilters();
  renderRounds();
  setStatus(
    `Betöltve: seed ${response.seed} · ${response.events?.length ?? 0} esemény`,
    false,
  );
}

async function loadFromSource(seed) {
  setStatus(`Harc betöltése (seed ${seed})…`, false);
  try {
    loadResponse(await loadFight(seed));
  } catch (error) {
    setStatus(`Nem sikerült betölteni a harcot: ${error.message}`, true);
  }
}

async function loadGolden(fileName) {
  setStatus(`${fileName} betöltése…`, false);
  try {
    const response = await fetch(`../protocol/golden/${fileName}`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    loadResponse(await verifyFight(await response.json()));
  } catch (error) {
    setStatus(`Nem sikerült betölteni a(z) ${fileName} fájlt: ${error.message}`, true);
  }
}

async function loadFile(file) {
  setStatus(`${file.name} betöltése…`, false);
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch (error) {
    setStatus(`Érvénytelen JSON: ${error.message}`, true);
    return;
  }
  try {
    loadResponse(await verifyFight(data));
  } catch (error) {
    setStatus(`Nem sikerült betölteni a(z) ${file.name} fájlt: ${error.message}`, true);
  }
}

loadForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const seed = Number.parseInt(seedInput.value, 10);
  if (!Number.isInteger(seed) || seed < 0) {
    setStatus("A seed nem negatív egész szám lehet.", true);
    return;
  }
  loadFromSource(seed);
});

goldenLoad.addEventListener("click", () => {
  loadGolden(goldenSelect.value);
});

fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  if (file) {
    loadFile(file);
  }
});

actorFilter.addEventListener("change", () => {
  state.actor = actorFilter.value;
  renderRounds();
});

typeFilter.addEventListener("change", () => {
  state.types = typeFilter.value ? [typeFilter.value] : [];
  renderRounds();
});

onlyHits.addEventListener("change", () => {
  state.onlyHits = onlyHits.checked;
  renderRounds();
});

narrationToggle.addEventListener("change", () => {
  state.narration = narrationToggle.checked;
  renderRounds();
});

async function initialize() {
  let seeds;
  try {
    seeds = await availableSeeds();
  } catch (error) {
    setStatus(error.message, true);
    return;
  }
  const seedParam = new URLSearchParams(window.location.search).get("seed");
  if (seeds !== null) {
    goldenGroup.hidden = true;
    if (seeds.length === 0) {
      setStatus("Nincs elérhető seed.", true);
      return;
    }
    seedInput.min = String(Math.min(...seeds));
    seedInput.max = String(Math.max(...seeds));
    const seed = seedParam === null ? seeds[0] : Number.parseInt(seedParam, 10);
    if (!Number.isInteger(seed)) {
      setStatus("A seed nem negatív egész szám lehet.", true);
      return;
    }
    seedInput.value = String(seed);
    loadFromSource(seed);
    return;
  }
  if (seedParam !== null) {
    seedInput.value = seedParam;
    const seed = Number.parseInt(seedParam, 10);
    if (!Number.isInteger(seed)) {
      setStatus("A seed nem negatív egész szám lehet.", true);
      return;
    }
    loadFromSource(seed);
    return;
  }
  loadGolden(goldenSelect.value);
}

initialize();
