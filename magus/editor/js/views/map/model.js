import { HIT_ORDER, KIND_LIST, KINDS } from './kinds/index.js';
import { TILES, inside, resizeRows, setTile, tileAt } from './tiles.js';
import { DIR_VECTORS, hasCell, sameCell } from './geometry.js';

export function records(scene, kind) {
  const spec = KINDS[kind];
  const store = scene[spec.list];
  if (!store) return [];
  if (spec.map) return Object.entries(store);
  return store.map((record, i) => [spec.idKey ? String(record[spec.idKey] ?? `#${i}`) : `#${i}`, record]);
}

export function findRecord(scene, kind, key) {
  return records(scene, kind).find(([k]) => k === key)?.[1] ?? null;
}

export function mergeField(form, next, name) {
  const out = { ...form };
  if (next[name] === undefined) delete out[name];
  else out[name] = next[name];
  return out;
}

export function resolveMovedIndex(cells, index, original) {
  const same = (cell) => Array.isArray(cell) && cell[0] === original[0] && cell[1] === original[1];
  if (same(cells[index])) return index;
  const matches = cells.map((cell, i) => (same(cell) ? i : -1)).filter((i) => i >= 0);
  return matches.length === 1 ? matches[0] : null;
}

export function elements(scene) {
  return KIND_LIST.flatMap(({ kind }) => records(scene, kind).map(([key, record]) => ({ kind, key, record })));
}

export function cellsOf(kind, record) {
  const shape = KINDS[kind].shape;
  if (shape === 'pos') return Array.isArray(record.pos) ? [record.pos] : [];
  if (shape === 'xy') return Number.isInteger(record.x) ? [[record.x, record.y]] : [];
  if (shape === 'cells') return record.cells ?? [];
  if (shape === 'slots') return [...(record.slots ?? []), ...(record.join_slots ?? [])].map((s) => [s.x, s.y]);
  return [];
}

export function hitTest(scene, x, y) {
  const hits = [];
  for (const kind of HIT_ORDER) {
    for (const [key, record] of records(scene, kind)) {
      if (hasCell(cellsOf(kind, record), [x, y])) hits.push({ kind, key });
    }
  }
  return hits;
}

export function hasCondition(record) {
  return ['when', 'initial_body_when', 'starts_open_when', 'requires_flag'].some((k) => record[k] !== undefined);
}

function blockingInteractable(scene, x, y, ignore) {
  return (scene.interactables ?? []).some((i) => i !== ignore && i.pos && sameCell(i.pos, [x, y]) && !NON_BLOCKING.has(i.prop) && i.blocking !== false);
}

const NON_BLOCKING = new Set(['coins', 'key', 'keyring', 'candle', 'candle_lit', 'candle_melted', 'candle_thin', 'candle_thin_lit', 'candle_triple', 'lever', 'parchment', 'torch_mounted']);

const occupied = (scene, x, y, ignore) =>
  (scene.guards ?? []).some((g) => g !== ignore && g.x === x && g.y === y)
  || (scene.npcs ?? []).some((n) => n !== ignore && n.pos && sameCell(n.pos, [x, y]));

export function standable(scene, x, y, ignore = null) {
  return Boolean(TILES[tileAt(scene, x, y)]?.walkable) && !blockingInteractable(scene, x, y, ignore);
}

export function placeProblem(scene, kind, x, y, ignore = null) {
  if (!inside(scene, x, y)) return 'A mező a pályán kívül esik.';
  const tile = tileAt(scene, x, y);
  if (kind === 'guard' || kind === 'npc' || kind === 'entry_point') {
    if (!standable(scene, x, y, ignore)) return 'Csak járható, szabad mezőre kerülhet.';
    return kind !== 'entry_point' && occupied(scene, x, y, ignore) ? 'Ezen a mezőn már áll valaki.' : null;
  }
  if (kind === 'hazard') return TILES[tile]?.walkable ? null : 'Csak járható mezőre kerülhet.';
  if (kind === 'prop') return TILES[tile]?.walkable || tile === 'd' || tile === 'o' ? 'Díszletet csak falra, bútorra vagy más nem járható mezőre tehetsz.' : null;
  if (kind === 'trap') return tile === '.' || tile === 'r' ? null : 'Csapda csak padlóra kerülhet.';
  if (kind === 'interactable' && (tile === 'd' || tile === 'o')) return 'Ajtóra nem kerülhet.';
  return null;
}

export function neighbour(scene, x, y) {
  for (const [dx, dy] of ['e', 's', 'w', 'n', 'se', 'sw', 'ne', 'nw'].map((d) => DIR_VECTORS[d])) {
    if (standable(scene, x + dx, y + dy) && !occupied(scene, x + dx, y + dy)) return [x + dx, y + dy];
  }
  return null;
}

export function freshId(scene, prefix) {
  const taken = new Set(elements(scene).flatMap(({ key, record }) => [key, record.id, ...(record.hails ?? []).map((h) => h.id)]));
  for (let n = 1; ; n += 1) {
    const id = `${prefix}_${n}`;
    if (!taken.has(id)) return id;
  }
}

function applyTiles(scene, kind, record, added, removed) {
  const tile = KINDS[kind].tile?.(record);
  if (!tile) return;
  for (const [x, y] of removed) {
    if (tile.keep.includes(tileAt(scene, x, y)) && !coveredByOther(scene, kind, record, x, y)) setTile(scene, x, y, tile.clear);
  }
  for (const [x, y] of added) {
    if (tile.put && !tile.keep.includes(tileAt(scene, x, y))) setTile(scene, x, y, tile.put);
  }
}

function coveredByOther(scene, kind, record, x, y) {
  return records(scene, kind).some(([, other]) => other !== record && hasCell(cellsOf(kind, other), [x, y]));
}

export function addElement(scene, kind, record, key = null) {
  const spec = KINDS[kind];
  if (spec.map) {
    scene[spec.list] ??= {};
    scene[spec.list][key] = record;
  } else {
    scene[spec.list] ??= [];
    scene[spec.list].push(record);
  }
  applyTiles(scene, kind, record, cellsOf(kind, record), []);
  if (spec.map) return key;
  return spec.idKey ? record[spec.idKey] : `#${scene[spec.list].length - 1}`;
}

export function removeElement(scene, kind, key) {
  const spec = KINDS[kind];
  const record = findRecord(scene, kind, key);
  if (!record) return;
  if (spec.map) {
    delete scene[spec.list][key];
  } else {
    scene[spec.list].splice(scene[spec.list].indexOf(record), 1);
    if (!scene[spec.list].length && !['doors', 'interactables', 'exits', 'encounters'].includes(spec.list)) delete scene[spec.list];
  }
  applyTiles(scene, kind, record, [], cellsOf(kind, record));
  if (kind === 'guard') dropFromEncounters(scene, record.fighter);
}

export function dropFromEncounters(scene, fighter) {
  const list = scene.encounters ?? [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const encounter = list[i];
    const had = encounter.enemies?.includes(fighter)
      || encounter.allies?.includes(fighter)
      || (encounter.waves ?? []).some((wave) => wave.members?.includes(fighter))
      || (encounter.intervener?.actions ?? []).some((action) => action.members?.includes(fighter));
    if (!had) continue;
    if (encounter.enemies?.includes(fighter)) {
      encounter.enemies = encounter.enemies.filter((id) => id !== fighter);
      if (!encounter.enemies.length) {
        list.splice(i, 1);
        continue;
      }
    }
    if (encounter.allies?.includes(fighter)) {
      encounter.allies = encounter.allies.filter((id) => id !== fighter);
      if (!encounter.allies.length) delete encounter.allies;
    }
    if (encounter.waves) {
      for (const wave of encounter.waves) {
        if (wave.members?.includes(fighter)) {
          wave.members = wave.members.filter((id) => id !== fighter);
        }
      }
      encounter.waves = encounter.waves.filter((wave) => wave.members?.length);
      if (!encounter.waves.length) delete encounter.waves;
    }
    if (encounter.intervener?.actions) {
      for (const action of encounter.intervener.actions) {
        if (action.members?.includes(fighter)) action.members = action.members.filter((id) => id !== fighter);
      }
    }
  }
}

const shift = ([x, y], dx, dy) => [x + dx, y + dy];

export function moveProblem(scene, kind, key, dx, dy, slot = null) {
  const record = findRecord(scene, kind, key);
  if (!record) return 'Az elem már nem létezik.';
  const cells = cellsOf(kind, record);
  const moved = (slot === null ? cells : [cells[slot]]).map((c) => shift(c, dx, dy));
  for (const [x, y] of moved) {
    const problem = placeProblem(scene, kind, x, y, record);
    if (problem) return problem;
  }
  return null;
}

export function moveElement(scene, kind, key, dx, dy, slot = null) {
  if (!dx && !dy) return false;
  if (moveProblem(scene, kind, key, dx, dy, slot)) return false;
  const record = findRecord(scene, kind, key);
  const spec = KINDS[kind];
  const before = cellsOf(kind, record).map((c) => [...c]);
  if (spec.shape === 'pos') record.pos = shift(record.pos, dx, dy);
  if (spec.shape === 'xy') [record.x, record.y] = shift([record.x, record.y], dx, dy);
  if (spec.shape === 'cells') record.cells = record.cells.map((c) => shift(c, dx, dy));
  if (spec.shape === 'slots') {
    const slots = [...(record.slots ?? []), ...(record.join_slots ?? [])];
    for (const s of slot === null ? slots : [slots[slot]]) [s.x, s.y] = shift([s.x, s.y], dx, dy);
  }
  const after = cellsOf(kind, record);
  applyTiles(scene, kind, record, after.filter((c) => !hasCell(before, c)), before.filter((c) => !hasCell(after, c)));
  return true;
}

export function toggleCell(scene, target, cell, on) {
  const { kind, key, field } = target;
  if (kind === 'scene') {
    const list = scene[field] ?? [];
    if (on === hasCell(list, cell)) return null;
    if (on && !TILES[tileAt(scene, ...cell)]?.walkable) return 'Csak járható mező jelölhető.';
    const next = on ? [...list, cell] : list.filter((c) => !sameCell(c, cell));
    if (next.length) scene[field] = next;
    else delete scene[field];
    return null;
  }
  const record = findRecord(scene, kind, key);
  if (!record) return 'Az elem már nem létezik.';
  if (KINDS[kind].shape === 'slots') {
    const slots = record.slots;
    const at = slots.findIndex((s) => s.x === cell[0] && s.y === cell[1]);
    if (on === at >= 0) return null;
    if (!on) {
      if (slots.length === 1) return 'Legalább egy helynek maradnia kell.';
      slots.splice(at, 1);
      return null;
    }
    const problem = placeProblem(scene, kind, ...cell);
    if (!problem) slots.push({ x: cell[0], y: cell[1], facing: slots.at(-1)?.facing ?? 's' });
    return problem;
  }
  if (on === hasCell(record.cells, cell)) return null;
  if (!on) {
    if (record.cells.length === 1) return 'Legalább egy mezőnek maradnia kell. Törléshez használd a Delete billentyűt.';
    record.cells = record.cells.filter((c) => !sameCell(c, cell));
    applyTiles(scene, kind, record, [], [cell]);
    return null;
  }
  const problem = placeProblem(scene, kind, ...cell);
  if (problem) return problem;
  record.cells = [...record.cells, cell];
  applyTiles(scene, kind, record, [cell], []);
  return null;
}

export function cloneElement(scene, kind, key) {
  const spec = KINDS[kind];
  const record = findRecord(scene, kind, key);
  const copy = structuredClone(record);
  if (spec.map) return { record: copy, key: freshId(scene, key.replace(/_\d+$/, '')) };
  if (spec.idKey === 'id') copy.id = freshId(scene, key.replace(/_\d+$/, ''));
  return { record: copy, key: null };
}

export function outsideAfterResize(scene, width, height) {
  const out = (cell) => cell[0] >= width || cell[1] >= height;
  const all = elements(scene);
  const lost = all.filter(({ kind, record }) => cellsOf(kind, record).some(out)).map(({ kind, key }) => ({ kind, key }));
  const add = (kind, key) => {
    if (!lost.some((item) => item.kind === kind && item.key === key)) lost.push({ kind, key });
  };
  for (const { kind, key, record } of all) {
    const nested = kind === 'npc'
      ? (Array.isArray(record.hails) ? record.hails : []).flatMap((hail) => (Array.isArray(hail?.cells) ? hail.cells : []))
      : kind === 'guide'
        ? (Array.isArray(record.highlight?.cells) ? record.highlight.cells : [])
        : [];
    if (nested.some(out)) add(kind, key);
  }
  if ((scene.shadow_cells ?? []).some(out)) lost.push({ kind: 'scene', key: 'árnyékos mezők' });
  if ((scene.sanctuaries ?? []).some(out)) lost.push({ kind: 'scene', key: 'megszentelt mezők' });
  if ((scene.guards ?? []).some((g) => (g.patrol ?? []).some((p) => out([p.x, p.y])))) lost.push({ kind: 'scene', key: 'járőrpontok' });
  return lost;
}

export function resizeScene(scene, width, height) {
  scene.map = resizeRows(scene.map, width, height);
  if (scene.map.some((row) => row.includes('#'))) {
    scene.tile_legend ??= {};
    scene.tile_legend['#'] ??= TILES['#'].legend;
  }
}

export function pathOf(scene, kind, key) {
  const spec = KINDS[kind];
  if (spec.map) return [spec.list, key];
  return [spec.list, spec.idKey ? `#${key}` : Number(key.slice(1))];
}

export function replaceRecord(scene, kind, key, next) {
  const spec = KINDS[kind];
  const record = findRecord(scene, kind, key);
  if (!record) return null;
  const before = structuredClone(record);
  const oldCells = cellsOf(kind, before);
  for (const name of Object.keys(record)) delete record[name];
  Object.assign(record, next);
  const cells = cellsOf(kind, record);
  applyTiles(scene, kind, record, cells.filter((c) => !hasCell(oldCells, c)), oldCells.filter((c) => !hasCell(cells, c)));
  if (kind === 'guard' && before.fighter !== record.fighter) {
    for (const encounter of scene.encounters ?? []) {
      encounter.enemies = (encounter.enemies ?? []).map((id) => (id === before.fighter ? record.fighter : id));
      if (encounter.allies) {
        encounter.allies = encounter.allies.map((id) => (id === before.fighter ? record.fighter : id));
      }
      for (const wave of encounter.waves ?? []) {
        wave.members = (wave.members ?? []).map((id) => (id === before.fighter ? record.fighter : id));
      }
      for (const action of encounter.intervener?.actions ?? []) {
        if (action.members) action.members = action.members.map((id) => (id === before.fighter ? record.fighter : id));
      }
    }
  }
  if (spec.map || !spec.idKey) return key;
  return String(record[spec.idKey] ?? key);
}

export function elementOfPath(scene, path) {
  if (!Array.isArray(path) || !path.length) return null;
  const spec = KIND_LIST.find((k) => k.list === path[0]);
  if (!spec || path.length < 2) return null;
  const token = path[1];
  const list = records(scene, spec.kind);
  if (spec.map) return list.some(([k]) => k === token) ? { kind: spec.kind, key: token } : null;
  const found = typeof token === 'number'
    ? list[token]
    : list.find(([k, record]) => k === String(token).replace(/^#/, '') || record.id === String(token).replace(/^#/, ''));
  return found ? { kind: spec.kind, key: found[0] } : null;
}

const RANK = { error: 2, warning: 1, info: 0 };

export function issuesByElement(scene, issues, docId) {
  const map = new Map();
  for (const issue of issues) {
    if (issue.doc !== docId) continue;
    const hit = elementOfPath(scene, issue.path);
    if (!hit) continue;
    const id = `${hit.kind}:${hit.key}`;
    const entry = map.get(id) ?? { severity: 'info', messages: [] };
    if (RANK[issue.severity] > RANK[entry.severity]) entry.severity = issue.severity;
    entry.messages.push(issue.message);
    map.set(id, entry);
  }
  return map;
}
