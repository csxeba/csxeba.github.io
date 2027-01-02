export const DEFAULT_UNTOUCHABLE =
  "A két sík között áll, a fegyvered átsiklik rajta.";

const BANNER_MS = 4200;

function validCells(cells) {
  if (!Array.isArray(cells)) {
    return [];
  }
  return cells
    .filter((cell) => Array.isArray(cell) && cell.length === 2)
    .map((cell) => [cell[0], cell[1]]);
}

export function copyAnnouncements(list) {
  if (!Array.isArray(list)) {
    return [];
  }
  return list
    .filter((item) => item !== null && typeof item === "object")
    .map((item) => {
      const copy = {
        round: item.round ?? null,
        kind: item.kind ?? null,
        label: typeof item.label === "string" ? item.label : "",
        cells: validCells(item.cells),
      };
      if (Array.isArray(item.center) && item.center.length === 2) {
        copy.center = [item.center[0], item.center[1]];
      }
      if (Number.isInteger(item.radius)) {
        copy.radius = item.radius;
      }
      if (Number.isInteger(item.action)) {
        copy.action = item.action;
      }
      return copy;
    });
}

export function isIntervener(fighter) {
  return fighter?.intervener === true;
}

export function targetReason(fighter) {
  return typeof fighter?.untouchable === "string" && fighter.untouchable !== ""
    ? fighter.untouchable
    : DEFAULT_UNTOUCHABLE;
}

export function intervenerEntry(snapshot) {
  const position = Array.isArray(snapshot.position)
    ? [snapshot.position[0], snapshot.position[1]]
    : Array.isArray(snapshot.pos)
      ? [snapshot.pos[0], snapshot.pos[1]]
      : [0, 0];
  return {
    id: snapshot.id,
    name: snapshot.name,
    side: snapshot.side,
    fp: 0,
    max_fp: 0,
    ep: 0,
    max_ep: 0,
    alive: true,
    conscious: true,
    disabled: [],
    weapons: [],
    in_hand: null,
    potions: {},
    status_effects: [],
    appearance: snapshot.appearance ?? null,
    position,
    facing: snapshot.facing ?? "s",
    character_sheet: null,
    intervener: true,
    untouchable: targetReason(snapshot),
    present: snapshot.present !== false,
    announced: copyAnnouncements(snapshot.announced),
  };
}

export function intervenerEntries(snapshots) {
  if (!Array.isArray(snapshots)) {
    return [];
  }
  return snapshots
    .filter((snapshot) => snapshot !== null && typeof snapshot === "object" && typeof snapshot.id === "string")
    .map(intervenerEntry);
}

export function hiddenInterveners(state) {
  const hidden = new Set();
  for (const [id, fighter] of Object.entries(state?.fighters ?? {})) {
    if (fighter?.intervener === true && fighter.present === false) {
      hidden.add(id);
    }
  }
  return hidden;
}

export function intervenerMarkers(state) {
  const gateCells = [];
  const wordCells = [];
  for (const fighter of Object.values(state?.fighters ?? {})) {
    if (fighter?.intervener !== true || fighter.present === false) {
      continue;
    }
    for (const notice of Array.isArray(fighter.announced) ? fighter.announced : []) {
      if (notice?.kind === "gate") {
        gateCells.push(...validCells(notice.cells));
      } else if (notice?.kind === "word") {
        wordCells.push(...validCells(notice.cells));
      }
    }
  }
  return { gateCells, wordCells };
}

export function intervenerRunes(state) {
  const entries = [];
  for (const fighter of Object.values(state?.fighters ?? {})) {
    if (fighter?.intervener !== true || fighter.present === false) {
      continue;
    }
    for (const notice of Array.isArray(fighter.announced) ? fighter.announced : []) {
      const cells = validCells(notice?.cells);
      if (cells.length === 0) {
        continue;
      }
      entries.push({
        kind: notice.kind === "gate" ? "gate" : "word",
        cells,
        runes: notice.kind === "gate" ? ["nyito_arnyek", "zaro"] : ["zaro"],
        palette: "dark",
      });
    }
  }
  return entries;
}

function sameNotice(left, right) {
  return left.kind === right.kind && left.round === right.round && left.label === right.label;
}

export function applyIntervenerEvent(fighters, event) {
  if (typeof event?.type !== "string" || !event.type.startsWith("intervener_")) {
    return false;
  }
  const data = event.data ?? {};
  const npc = fighters[data.npc];
  if (event.type === "intervener_gate" && data.opened === true) {
    for (const id of Array.isArray(data.members) ? data.members : []) {
      const arrived = fighters[id];
      if (arrived !== undefined) {
        const [position] = validCells([data.positions?.[id]]);
        arrived.absent = false;
        arrived.pos = position ?? arrived.pos;
      }
    }
  }
  if (!isIntervener(npc)) {
    return true;
  }
  if (event.type === "intervener_leave") {
    npc.present = false;
    npc.announced = [];
    return true;
  }
  const [notice] = copyAnnouncements([data]);
  npc.announced = npc.announced.filter((item) => !sameNotice(item, notice));
  if (event.type === "intervener_warning") {
    npc.announced.push(notice);
  }
  return true;
}

export function intervenerBanner(event) {
  if (event?.type !== "intervener_warning") {
    return null;
  }
  const data = event.data ?? {};
  const effect =
    data.kind === "gate"
      ? "A következő kör elején kapu nyílik a megjelölt mezőkön."
      : "A következő kör elején hat a megjelölt területen.";
  return {
    kind: "warning",
    title: `${data.name} készül valamire`,
    text: `${data.label}. ${effect}`,
    cells: [],
    durationMs: BANNER_MS,
  };
}
