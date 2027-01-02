import { goalCells, goalRows, waveCells, waveEventBanner } from "./siege-model.js";

function nodeOf(documentRef, tag, className, text) {
  const node = documentRef.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function uniqueCells(cells) {
  const seen = new Set();
  const result = [];
  for (const cell of cells) {
    const key = `${cell[0]},${cell[1]}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(cell);
  }
  return result;
}

export function createSiegeUi({
  panel = null,
  list = null,
  banner = null,
  nameOf = () => null,
  playerSide = null,
  document: documentRef = globalThis.document,
  now = () => performance.now(),
} = {}) {
  let goalSignature = null;
  let bannerState = null;
  let markers = { goalCells: [], waveCells: [] };
  let markersDirty = true;
  let markerView = { goalCells: [], waveCells: [] };
  let markerViewDirty = true;

  function hideBanner() {
    bannerState = null;
    markersDirty = true;
    markerViewDirty = true;
    if (banner !== null) {
      banner.hidden = true;
    }
  }

  function renderBanner() {
    if (banner === null || bannerState === null) {
      return;
    }
    const titleNode = banner.querySelector?.(".wave-banner-title") ?? null;
    const textNode = banner.querySelector?.(".wave-banner-text") ?? null;
    if (titleNode !== null) {
      titleNode.textContent = bannerState.title;
    }
    if (textNode !== null) {
      textNode.textContent = bannerState.text;
    } else {
      banner.textContent = `${bannerState.title}: ${bannerState.text}`;
    }
    banner.className = `wave-banner is-${bannerState.kind} is-${bannerState.tone ?? "enemy"}`;
    banner.hidden = false;
  }

  function showBanner(next) {
    bannerState = next;
    markersDirty = true;
    markerViewDirty = true;
    renderBanner();
  }

  function expire(reference) {
    if (bannerState !== null && reference >= bannerState.until) {
      hideBanner();
    }
  }

  function renderGoals(rows) {
    if (panel === null || list === null) {
      return;
    }
    const signature = JSON.stringify(rows);
    if (signature === goalSignature) {
      return;
    }
    goalSignature = signature;
    list.replaceChildren();
    for (const row of rows) {
      const item = nodeOf(documentRef, "li", `objective-row objective-${row.kind}`);
      item.append(nodeOf(documentRef, "span", "objective-label", row.label));
      if (row.detail !== null) {
        item.append(nodeOf(documentRef, "span", "objective-rounds", row.detail));
      }
      list.append(item);
    }
    const title = panel.querySelector?.(".objective-title") ?? null;
    if (title !== null) {
      title.textContent = rows.length > 1 ? "Célok – bármelyik elég" : "Cél";
    }
    panel.hidden = rows.length === 0;
  }

  function update(context, reference = now()) {
    expire(reference);
    const rows = context?.ended === true ? [] : goalRows(context?.goals);
    renderGoals(rows);
    const nextGoals = context?.ended === true ? [] : goalCells(context?.goals);
    const nextWaves = context?.ended === true ? [] : waveCells(context?.waves);
    const previous = markers;
    if (
      JSON.stringify(previous.goalCells) !== JSON.stringify(nextGoals) ||
      JSON.stringify(previous.waveCells) !== JSON.stringify(nextWaves)
    ) {
      markers = { goalCells: nextGoals, waveCells: nextWaves };
      markersDirty = true;
      markerViewDirty = true;
    }
  }

  function revealEvents(playback, from, to, reference = now()) {
    if (playback === null || playback === undefined || typeof playback.eventAt !== "function") {
      return;
    }
    const start = Math.max(0, Number.isInteger(from) ? from : 0);
    const end = Math.max(start, Number.isInteger(to) ? to : start);
    let latest = null;
    for (let index = start; index < end; index += 1) {
      const event = playback.eventAt(index);
      const next = waveEventBanner(event, { nameOf, playerSide });
      if (next !== null) {
        latest = next;
      }
    }
    if (latest !== null) {
      showBanner({ ...latest, until: reference + latest.durationMs });
    }
  }

  function currentMarkers() {
    if (!markerViewDirty) {
      return markerView;
    }
    markerViewDirty = false;
    markersDirty = false;
    markerView = {
      goalCells: markers.goalCells,
      waveCells: uniqueCells([
        ...markers.waveCells,
        ...(bannerState === null ? [] : bannerState.cells),
      ]),
    };
    return markerView;
  }

  function hideGoalPanel() {
    goalSignature = null;
    if (panel !== null) {
      panel.hidden = true;
    }
    if (list !== null) {
      list.replaceChildren();
    }
  }

  function clear() {
    hideGoalPanel();
    hideBanner();
    markers = { goalCells: [], waveCells: [] };
    markersDirty = true;
    markerViewDirty = true;
  }

  function dispose() {
    clear();
  }

  return { update, revealEvents, markers: currentMarkers, clear, dispose };
}
