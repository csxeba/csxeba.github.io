import { button, el, makeField, nextId } from '../../dom.js';
import { helpButton, helpEntry } from '../../help-content.js';
import { fieldForm } from '../../forms/index.js';
import { KINDS } from './kinds/index.js';
import { sceneFields, sanctuaryState, sanctuaryValue } from './kinds/scene.js';
import { normaliseHails } from './kinds/actors.js';
import { slotsFromForm, slotsToForm } from './kinds/common.js';
import { sizeOf } from './tiles.js';
import { findRecord, hitTest, mergeField, neighbour, outsideAfterResize, records, replaceRecord, resizeScene } from './model.js';
import { canDuplicate, canRename } from './actions.js';
import { confirmDialog, insertNpcDialog } from './dialogs.js';
import { badges } from './list.js';
import { setSelection } from './state.js';

const DISCRETE = new Set(['enum', 'bool']);
const AREA_SHAPES = new Set(['cells', 'slots']);
const DIALOGUE_VIEW = 'dialogues';

function writeField(session, discrete, label, fn) {
  if (discrete) session.commit(label, fn);
  else session.touch(fn);
}

function section(title, key) {
  const node = el('section', { className: 'map-section', 'data-key': key });
  if (title) node.append(el('h3', { className: 'map-section-title' }, title));
  return node;
}

function chooser(session, hits) {
  const node = section('Több elem ezen a mezőn', 'chooser');
  const selected = session.state().selected;
  for (const hit of hits) {
    const record = findRecord(session.scene(), hit.kind, hit.key);
    const active = selected?.kind === hit.kind && selected.key === hit.key;
    const item = button(`${KINDS[hit.kind].label}: ${session.title(hit.kind, hit.key, record)}`, () => session.select(hit), `map-item${active ? ' is-selected' : ''}`);
    item.dataset.key = `${hit.kind}:${hit.key}`;
    node.append(item);
  }
  return node;
}

function modeButton(session, type, label, target) {
  const state = session.state();
  const active = state.mode?.type === type;
  const node = button(active ? 'Kész (Esc)' : label, () => {
    state.mode = active ? null : { type, target, draft: [] };
    session.drawStage();
    session.drawInspector();
  }, `btn btn-sm${active ? ' btn-brass' : ''}`);
  node.dataset.key = type;
  node.setAttribute('aria-pressed', String(active));
  return node;
}

function npcButton(session, onInserted = () => {}) {
  return button('NPC beillesztése a tárból…', () => insertNpcDialog(session.ctx, {
    scope: session.scope,
    taken: new Set([...session.ctx.store.state.fighters.map((f) => f.id), ...(session.ctx.store.doc('characters/heroes.json') ?? []).map((h) => h.id)]),
    onInserted
  }), 'btn btn-sm');
}

function guardExtras(session, key, box) {
  const encounters = session.scene().encounters ?? [];
  if (!encounters.some((e) => e.enemies?.includes(key))) {
    const warning = el('div', { className: 'map-warning', 'data-key': 'no-encounter' });
    warning.append(el('p', {}, 'Ez az őr egyik harci eseményben sem szerepel, ezért a pálya hibás.'));
    const select = el('select', { 'aria-label': 'Harci esemény', 'data-key': 'encounter' });
    for (const encounter of encounters) select.append(el('option', { value: encounter.id }, encounter.id));
    select.append(el('option', { value: '' }, 'Új harci esemény'));
    warning.append(select, button('Hozzáadás', () => {
      session.commit('Őr harci eseményhez adása', (scene) => {
        const found = (scene.encounters ?? []).find((e) => e.id === select.value);
        if (found) found.enemies.push(key);
        else (scene.encounters ??= []).push({ id: session.env().freshId('harc'), enemies: [key] });
      });
      session.drawInspector();
    }, 'btn btn-sm btn-primary'));
    box.append(warning);
  }
  const row = el('div', { className: 'map-actions' });
  row.append(modeButton(session, 'patrol', 'Útvonal rajzolása a pályán'), npcButton(session, (id) => {
    session.current().commit('Őr harcosának cseréje', (scene) => {
      replaceRecord(scene, 'guard', key, { ...findRecord(scene, 'guard', key), fighter: id });
    });
    const live = session.current();
    setSelection(live.state(), { kind: 'guard', key: id });
    live.drawAll();
  }));
  box.append(row);
  if (session.state().mode?.type === 'patrol') box.append(el('p', { className: 'map-hint' }, 'Kattints járható mezőkre a pontokhoz, a meglévő pontokat húzhatod. Legalább két pont kell.'));
}

function npcExtras(session, key, box) {
  const row = el('div', { className: 'map-actions' });
  row.append(button('Párbeszéd megnyitása', () => {
    const npc = findRecord(session.scene(), 'npc', key);
    const doc = session.ctx.store.state.mission.resources.dialogues;
    if (!npc?.dialogue_id) {
      session.ctx.toast('Ennek az NPC-nek nincs párbeszéde.', 'err');
      return;
    }
    session.ctx.navigate(DIALOGUE_VIEW, { kind: 'dialogue', id: npc.dialogue_id, doc: `${session.scope}/${doc}`, path: ['dialogues', npc.dialogue_id] });
  }, 'btn btn-sm'));
  if (!session.ctx.store.state.fighters.some((f) => f.id === key)) row.append(npcButton(session, () => session.current().drawAll()));
  box.append(row);
}

function cellExtras(session, kind, key, box) {
  const row = el('div', { className: 'map-actions' });
  row.append(modeButton(session, 'cells', KINDS[kind].shape === 'slots' ? 'Helyek kijelölése a pályán' : 'Mezők festése a pályán', { kind, key }));
  box.append(row);
}

function encounterExtras(session, box) {
  const row = el('div', { className: 'map-actions' });
  row.append(npcButton(session, () => session.current().drawAll()));
  box.append(row);
}

function blockEditor(session, kind, key, block) {
  const spec = KINDS[kind];
  const record = findRecord(session.scene(), kind, key);
  const box = el('div', { className: 'map-block', 'data-key': block.name });
  const id = nextId('block');
  const toggle = el('input', { type: 'checkbox', id, 'data-key': 'toggle' });
  toggle.checked = record[block.name] !== undefined;
  const head = el('label', { className: 'map-check', for: id });
  head.append(toggle, el('span', {}, block.label));
  if (block.helpKey && helpEntry(block.helpKey)) head.append(helpButton(block.helpKey));
  box.append(head);
  let hint = null;
  function sync() {
    const fresh = findRecord(session.scene(), kind, key);
    if (!fresh) return;
    const unavailable = fresh[block.name] === undefined && block.available ? block.available(session.env(), fresh) : null;
    toggle.disabled = Boolean(unavailable);
    if (unavailable) {
      if (!hint) {
        hint = el('p', { className: 'map-hint', 'data-key': 'unavailable' });
        head.after(hint);
      }
      hint.textContent = unavailable;
    } else if (hint) {
      hint.remove();
      hint = null;
    }
  }
  sync();
  toggle.addEventListener('change', () => {
    session.commit(`${block.label}: ${toggle.checked ? 'bekapcsolás' : 'kikapcsolás'}`, (scene) => {
      const found = findRecord(scene, kind, key);
      if (toggle.checked) found[block.name] = block.create(session.env(), found);
      else delete found[block.name];
    });
    session.drawInspector();
  });
  if (record[block.name] === undefined) return { node: box, sync };
  const fields = block.list
    ? [{
      name: block.name,
      label: 'Pontok',
      type: 'list',
      addLabel: '+ Pont',
      title: (_, i) => `${i + 1}. pont`,
      fields: block.fields(),
      newItem: () => {
        const last = findRecord(session.scene(), kind, key)[block.name].at(-1);
        return { pos: [last.x, last.y], facing: last.facing };
      }
    }]
    : block.fields(session.env(), record);
  const value = block.list ? { [block.name]: slotsToForm(record[block.name]) } : record[block.name];
  box.append(fieldForm({
    fields,
    value,
    ctx: session.ctx,
    scene: session.sceneId,
    onChange: (next, name) => {
      const field = fields.find((f) => f.name === name);
      let redraw = false;
      writeField(session, DISCRETE.has(field?.type), `${spec.label}: ${block.label}`, (scene) => {
        const found = findRecord(scene, kind, key);
        if (!block.list) {
          if (!found || found[block.name] === undefined || found[block.name] === null) return;
          const merged = mergeField(found[block.name], next, name);
          found[block.name] = block.normalise ? block.normalise(merged) : merged;
        } else if ((next[block.name]?.length ?? 0) < block.minItems) {
          delete found[block.name];
          redraw = true;
        } else {
          found[block.name] = slotsFromForm(next[block.name]);
        }
      });
      if (redraw) session.drawInspector();
    }
  }));
  return { node: box, sync };
}

function elementSection(session, kind, key) {
  const spec = KINDS[kind];
  const record = findRecord(session.scene(), kind, key);
  const box = el('section', { className: 'map-section', 'data-key': `${kind}:${key}` });
  box.dataset.identity = `${session.sceneId}/${kind}/${key}`;

  const head = el('div', { className: 'map-element-head' });
  const dot = el('span', { className: 'map-dot' }, spec.glyph);
  dot.style.background = spec.color;
  const title = el('h3', { className: 'map-section-title' }, session.title(kind, key, record));
  head.append(dot, title);
  box.append(head);
  const sub = el('p', { className: 'map-element-sub' });
  sub.append(el('span', {}, spec.label), el('code', {}, key), ...badges(record, session.issues().get(`${kind}:${key}`)));
  box.append(sub);
  const actions = el('div', { className: 'map-actions' });
  const target = { kind, key };
  if (canRename(kind)) actions.append(button('Átnevezés', () => session.actions.rename(target)));
  if (canDuplicate(kind)) actions.append(button('Másolat', () => session.actions.duplicate(target)));
  actions.append(button('Törlés', () => session.actions.remove(target), 'btn btn-sm btn-danger'), button('Pálya beállításai', () => session.select(null), 'btn btn-sm btn-ghost'));
  box.append(actions);

  const issue = session.issues().get(`${kind}:${key}`);
  if (issue) {
    const list = el('ul', { className: `map-issues is-${issue.severity}` });
    for (const message of issue.messages) list.append(el('li', {}, message));
    box.append(list);
  }

  if (kind === 'guard') guardExtras(session, key, box);
  if (kind === 'npc') npcExtras(session, key, box);
  if (kind === 'encounter') encounterExtras(session, box);
  if (AREA_SHAPES.has(spec.shape)) cellExtras(session, kind, key, box);

  const env = session.env();
  const fields = spec.fields(env, record);
  const formValue = spec.toForm ? spec.toForm(record) : record;
  let currentKey = key;
  const blockSyncs = [];
  box.append(fieldForm({
    fields,
    value: formValue,
    ignore: ['id', ...spec.blocks.map((b) => b.name)],
    ctx: session.ctx,
    scene: session.sceneId,
    onChange: (next, name) => {
      const field = fields.find((f) => f.name === name);
      let normalised = false;
      let nextKey = currentKey;
      writeField(session, DISCRETE.has(field?.type), `${spec.label} szerkesztése`, (scene) => {
        const found = findRecord(scene, kind, currentKey);
        if (!found) return;
        const form = mergeField(spec.toForm ? spec.toForm(found) : found, next, name);
        nextKey = replaceRecord(scene, kind, currentKey, spec.fromForm ? spec.fromForm(form) : form);
        if (name === 'hails') normalised = normaliseHails(findRecord(scene, kind, nextKey), neighbour(scene, ...found.pos));
      });
      blockSyncs.forEach((sync) => sync());
      title.textContent = session.title(kind, nextKey, findRecord(session.scene(), kind, nextKey) ?? record);
      if (nextKey !== currentKey) {
        currentKey = nextKey;
        setSelection(session.state(), { kind, key: nextKey });
        session.drawAll();
      } else if (normalised) {
        session.drawInspector();
      }
    }
  }));
  for (const block of spec.blocks) {
    const editor = blockEditor(session, kind, key, block);
    blockSyncs.push(editor.sync);
    box.append(editor.node);
  }
  return box;
}

function sizeSection(session) {
  const node = section('Méret', 'size');
  const { width, height } = sizeOf(session.scene());
  const inputs = [['Szélesség', width, 'width'], ['Magasság', height, 'height']].map(([label, value, key]) => {
    const input = el('input', { type: 'number', min: '4', max: '64', 'data-key': key });
    input.value = String(value);
    node.append(makeField(label, input));
    return input;
  });
  node.append(button('Átméretezés', () => {
    const [w, h] = inputs.map((input) => Number(input.value));
    if (![w, h].every((n) => Number.isInteger(n) && n >= 4 && n <= 64)) {
      session.ctx.toast('A méret 4 és 64 közötti egész szám legyen.', 'err');
      return;
    }
    const apply = () => {
      session.current().commit('Pálya átméretezése', (scene) => resizeScene(scene, w, h));
      session.current().state().view = null;
      session.current().drawAll();
    };
    const lost = outsideAfterResize(session.scene(), w, h);
    if (!lost.length) {
      apply();
      return;
    }
    confirmDialog(session.ctx, {
      title: 'Elemek a pályán kívülre kerülnének',
      lines: lost.map(({ kind, key }) => (kind === 'scene' ? key : `${KINDS[kind].label}: ${session.title(kind, key, findRecord(session.scene(), kind, key))}`)),
      confirm: 'Átméretezés így is',
      onConfirm: apply
    });
  }, 'btn btn-sm'));
  return node;
}

function legendSection(session) {
  const node = section('Jelmagyarázat', 'legend');
  const scene = session.scene();
  const used = new Set(scene.map.join(''));
  const chars = [...new Set([...Object.keys(scene.tile_legend ?? {}), ...used])];
  for (const ch of chars) {
    const row = el('div', { className: 'map-legend-row', 'data-key': `tile-${ch}` });
    const input = el('input', { type: 'text', 'aria-label': `A(z) ${ch} mező jelentése`, 'data-key': 'name' });
    input.value = scene.tile_legend?.[ch] ?? '';
    input.addEventListener('input', () => {
      session.touch((doc) => {
        doc.tile_legend ??= {};
        if (input.value) doc.tile_legend[ch] = input.value;
        else delete doc.tile_legend[ch];
      });
    });
    row.append(el('code', {}, ch), input);
    if (!used.has(ch)) {
      const remove = button('✕', () => {
        session.commit('Jelmagyarázat törlése', (doc) => delete doc.tile_legend[ch]);
        session.drawInspector();
      }, 'btn-icon');
      remove.setAttribute('aria-label', `A(z) ${ch} bejegyzés törlése`);
      row.append(remove);
    }
    node.append(row);
  }
  return node;
}

function sanctuarySection(session) {
  const node = section('Menedék', 'sanctuary');
  const state = sanctuaryState(session.scene());
  const write = (next) => {
    session.commit('Menedék beállítása', (scene) => {
      const value = sanctuaryValue(next);
      if (value === undefined) delete scene.sanctuary;
      else scene.sanctuary = value;
    });
    session.drawInspector();
  };
  const id = nextId('sanctuary');
  const on = el('input', { type: 'checkbox', id, 'data-key': 'on' });
  on.checked = state.on;
  on.addEventListener('change', () => write({ ...state, on: on.checked }));
  const head = el('label', { className: 'map-check', for: id });
  head.append(on, el('span', {}, 'A jelenet menedék (itt meditálni lehet)'));
  node.append(head);
  if (!state.on) return node;
  const mode = el('select', { 'data-key': 'mode' });
  for (const [value, label] of [['none', 'Nincs'], ['full', 'Teljes'], ['number', 'Adott pont']]) mode.append(el('option', { value }, label));
  mode.value = state.mode;
  mode.addEventListener('change', () => write({ ...state, mode: mode.value }));
  node.append(makeField('Pszi-visszatöltés', mode));
  if (state.mode === 'number') {
    const amount = el('input', { type: 'number', min: '1', 'data-key': 'amount' });
    amount.value = String(state.amount);
    amount.addEventListener('change', () => write({ ...state, amount: Number(amount.value) }));
    node.append(makeField('Pszi-pont', amount));
  }
  return node;
}

function sanctuaryCellsSection(session) {
  const node = section('Megszentelt mezők', 'sanctuary-cells');
  const scene = session.scene();
  const row = el('div', { className: 'map-actions' });
  row.append(modeButton(session, 'cells', 'Festés a pályán', { kind: 'scene', field: 'sanctuaries' }));
  node.append(row, fieldForm({
    fields: [{ name: 'sanctuaries', label: `Mezők (${scene.sanctuaries?.length ?? 0})`, type: 'positions' }],
    value: scene.sanctuaries ? { sanctuaries: scene.sanctuaries } : {},
    ctx: session.ctx,
    scene: session.sceneId,
    onChange: (next) => session.touch((doc) => {
      if (next.sanctuaries) doc.sanctuaries = next.sanctuaries;
      else delete doc.sanctuaries;
    })
  }));
  return node;
}

function shadowSection(session) {
  const node = section('Árnyékos mezők', 'shadow');
  const scene = session.scene();
  const row = el('div', { className: 'map-actions' });
  row.append(modeButton(session, 'cells', 'Festés a pályán', { kind: 'scene', field: 'shadow_cells' }));
  node.append(row, fieldForm({
    fields: [{ name: 'shadow_cells', label: `Mezők (${scene.shadow_cells?.length ?? 0})`, type: 'positions' }],
    value: scene.shadow_cells ? { shadow_cells: scene.shadow_cells } : {},
    ctx: session.ctx,
    scene: session.sceneId,
    onChange: (next) => session.touch((doc) => {
      if (next.shadow_cells) doc.shadow_cells = next.shadow_cells;
      else delete doc.shadow_cells;
    })
  }));
  return node;
}

function groupSection(session, kind) {
  const spec = KINDS[kind];
  const node = section(spec.plural, `group-${kind}`);
  for (const [key, record] of records(session.scene(), kind)) {
    const item = button(session.title(kind, key, record), () => session.select({ kind, key }, { centre: true }), 'map-item');
    item.dataset.key = key;
    item.append(...badges(record, session.issues().get(`${kind}:${key}`)));
    node.append(item);
  }
  const add = button(spec.shape === 'none' ? `+ ${spec.label}` : `+ ${spec.label} a pályára`, () => {
    if (spec.shape === 'none') session.addElement(kind, null);
    else session.setTool(`place:${kind}`);
  });
  add.dataset.key = 'add';
  node.append(add);
  return node;
}

function sceneSection(session) {
  const box = el('div', { 'data-key': 'scene-settings' });
  box.dataset.identity = `${session.sceneId}/scene`;
  const main = section('Pálya beállításai', 'main');
  main.append(fieldForm({
    fields: sceneFields,
    value: Object.fromEntries(sceneFields.filter((f) => session.scene()[f.name] !== undefined).map((f) => [f.name, session.scene()[f.name]])),
    ctx: session.ctx,
    scene: session.sceneId,
    onChange: (next, name) => {
      const field = sceneFields.find((f) => f.name === name);
      writeField(session, DISCRETE.has(field.type), 'Pálya beállítása', (scene) => {
        if (next[name] === undefined) delete scene[name];
        else scene[name] = next[name];
      });
    }
  }));
  box.append(main, sizeSection(session), sanctuarySection(session), sanctuaryCellsSection(session));
  for (const kind of ['encounter', 'trigger', 'guide', 'hazard', 'heat_source', 'conversation']) box.append(groupSection(session, kind));
  box.append(shadowSection(session), legendSection(session));
  return box;
}

export function drawInspector(session, container) {
  const scene = session.scene();
  const state = session.state();
  const parts = [];
  const hits = state.cell ? hitTest(scene, ...state.cell) : [];
  if (hits.length > 1) parts.push(chooser(session, hits));
  const selected = state.selected;
  if (selected && findRecord(scene, selected.kind, selected.key)) parts.push(elementSection(session, selected.kind, selected.key));
  else parts.push(sceneSection(session));
  container.replaceChildren(...parts);
}
