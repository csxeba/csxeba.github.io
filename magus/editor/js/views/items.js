import { el, button, makeField, placeholder, lockBroken } from '../dom.js';
import { fieldForm } from '../forms/index.js';
import { focusPath } from '../forms/common.js';
import { setKey } from '../forms/values.js';
import { issueTarget } from '../scopes.js';
import {
  DAMAGE_TYPES, isDiceText, ITEM_KINDS, MODIFIER_KEYS, proposeId, STATUS_SCOPES, weaponFromTemplate,
  weaponTemplates, WEAPON_KINDS
} from './items/model.js';

const ID = /^[a-z0-9_-]+$/;
const memory = new Map();
const TABS = [
  { id: 'items', label: 'Tárgyak', kind: 'item' },
  { id: 'weapons', label: 'Fegyverek', kind: 'weapon' },
  { id: 'status', label: 'Állapotok', kind: 'status' }
];
const TAB_OF = { item: 'items', weapon: 'weapons', status: 'status' };

export function selectionFor(tab, id, docId) {
  const entry = TABS.find((t) => t.id === tab);
  if (!entry || !id) return null;
  const path = tab === 'items'
    ? ['items', `#${id}`]
    : tab === 'weapons'
      ? [`#${id}`]
      : ['status_effects', id];
  return { kind: entry.kind, id, doc: docId, path };
}

export function sameSelection(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.kind === b.kind && a.id === b.id && a.doc === b.doc &&
    Array.isArray(a.path) && Array.isArray(b.path) &&
    a.path.length === b.path.length &&
    a.path.every((token, index) => token === b.path[index]);
}

const DICE_ERROR = 'Kockadobás kell, pl. 2k6 vagy 1k10+2.';

const ITEM_FIELDS = [
  { name: 'name', label: 'Név', type: 'string', required: true, group: 'Alapadatok' },
  { name: 'kind', label: 'Fajta', type: 'enum', options: ITEM_KINDS, required: false, group: 'Alapadatok' },
  { name: 'value_silver', label: 'Érték (ezüst)', type: 'int', min: 0, required: true, group: 'Alapadatok' },
  { name: 'description', label: 'Leírás', type: 'text', required: false, group: 'Alapadatok' },
  { name: 'visual_prop', label: 'Megjelenítő prop', type: 'string', required: false, group: 'Megjelenés', help: 'A pályán megjelenő modell kulcsa.' },
  { name: 'out_of_combat_only', label: 'Csak harcon kívül', type: 'bool', required: false, group: 'Használat' },
  { name: 'effects', label: 'Használat hatásai', type: 'effects', required: false, group: 'Használat' },
  { name: 'weapon_id', label: 'Fegyver', type: 'ref', ref: 'weapon', required: false, group: 'Használat' },
  { name: 'text', label: 'Szöveg (levél, jegyzet)', type: 'text', required: false, group: 'Szöveg' },
  { name: 'bark', label: 'Megjegyzés', type: 'string', required: false, group: 'Szöveg' }
];

const WEAPON_FIELDS = [
  { name: 'name', label: 'Név', type: 'string', required: true, group: 'Alapadatok' },
  { name: 'kind', label: 'Fajta', type: 'enum', options: WEAPON_KINDS, required: true, group: 'Alapadatok' },
  { name: 'damage_type', label: 'Sebzéstípus', type: 'enum', options: DAMAGE_TYPES, required: true, group: 'Alapadatok' },
  { name: 'damage', label: 'Sebzés', type: 'string', required: true, help: 'Kockadobás: pl. 2k6 vagy 1k10+2.', group: 'Alapadatok' },
  { name: 'action_cost', label: 'Cselekedet-ár', type: 'enum', required: true, options: [{ value: 1, label: '1 cselekedet' }, { value: 2, label: '2 cselekedet' }], group: 'Alapadatok' },
  { name: 'size_category', label: 'Méretkategória', type: 'int', min: 0, required: false, group: 'Alapadatok' },
  { name: 'source', label: 'Forrás', type: 'string', required: true, group: 'Alapadatok' },
  { name: 'price_silver', label: 'Ár (ezüst)', type: 'int', min: 1, required: false, group: 'Alapadatok' },
  { name: 'ke', label: 'KÉ', type: 'int', required: true, group: 'Támadás és védelem' },
  { name: 'te', label: 'TÉ', type: 'int', required: true, group: 'Támadás és védelem' },
  { name: 've', label: 'VÉ', type: 'int', required: true, group: 'Támadás és védelem' },
  { name: 'ce', label: 'CÉ', type: 'int', required: false, default: 0, group: 'Támadás és védelem' },
  { name: 'range', label: 'Hatótáv', type: 'int', min: 0, required: false, group: 'Távolsági' },
  { name: 'exploding', label: 'Robbanó', type: 'bool', required: false, group: 'Távolsági' },
  { name: 'falloff', label: 'Távolsággal csökken', type: 'bool', required: false, group: 'Távolsági' },
  { name: 'hands', label: 'Kezek', type: 'enum', required: false, options: [{ value: 1, label: '1 kéz' }, { value: 2, label: '2 kéz' }], group: 'Használat' },
  { name: 'one_hand_strength', label: 'Erő egy kézzel', type: 'int', min: 0, required: false, group: 'Használat' },
  { name: 'anat_akhan_only', label: 'Csak Anat-akhan', type: 'bool', required: false, group: 'Használat' },
  { name: 'unarmed', label: 'Fegyvertelen', type: 'bool', required: false, group: 'Használat' },
  { name: 'martial', label: 'Harci fegyver', type: 'bool', required: false, group: 'Használat' },
  { name: 'weapon_group', label: 'Fegyvercsoport', type: 'enum', enum: 'weapon_group', required: false, group: 'Használat' },
  {
    name: 'on_hit_effect', label: 'Találat utáni hatás', type: 'object', required: false, group: 'Használat',
    fields: [
      { name: 'status', label: 'Állapot', type: 'enum', enum: 'on_hit_status', required: true },
      { name: 'trigger', label: 'Kiváltó', type: 'string', required: true },
      { name: 'description', label: 'Leírás', type: 'text', required: false }
    ]
  },
  {
    name: 'visual', label: 'Megjelenítés', type: 'object', required: false, group: 'Megjelenés',
    fields: [
      { name: 'model', label: 'Modell', type: 'string', required: false },
      { name: 'projectile', label: 'Lövedék', type: 'string', required: false },
      { name: 'animation', label: 'Animáció', type: 'string', required: false }
    ]
  }
];

const STATUS_FIELDS = [
  { name: 'name', label: 'Név', type: 'string', required: true, group: 'Alapadatok' },
  { name: 'scope', label: 'Hatókör', type: 'enum', options: STATUS_SCOPES, required: false, group: 'Alapadatok' },
  { name: 'source', label: 'Forrás', type: 'string', required: false, group: 'Alapadatok' },
  { name: 'description', label: 'Leírás', type: 'text', required: false, group: 'Alapadatok' },
  {
    name: 'modifiers', label: 'Módosítók', type: 'object', required: false, group: 'Módosítók',
    fields: MODIFIER_KEYS.map((key) => ({ name: key, label: key.toUpperCase(), type: 'int', required: false, default: 0 }))
  }
];

export function render(container, ctx) {
  const { store } = ctx;
  container.replaceChildren();
  const { state } = store;
  if (!state.loaded) return undefined;
  if (!state.mission) {
    container.append(placeholder('Ebben a hatókörben nincs küldetés.'));
    return undefined;
  }
  const itemsId = `${state.scope}/${state.mission.resources.items}`;
  const weaponsId = `${state.scope}/${state.mission.resources.weapons}`;
  if (!store.doc(itemsId) || !store.doc(weaponsId)) {
    container.append(placeholder('A tárgyak vagy a fegyverek dokumentuma nem létezik vagy nem olvasható.'));
    return undefined;
  }
  const mem = memory.get(state.scope) ?? { tab: 'items', selected: {} };
  memory.set(state.scope, mem);
  const target = state.target;
  state.target = null;
  if (target && TAB_OF[target.kind]) {
    mem.tab = TAB_OF[target.kind];
    mem.selected[mem.tab] = target.id;
  }

  const docOf = (tab) => (tab === 'weapons' ? weaponsId : itemsId);
  const recordsOf = (tab) => {
    const doc = store.doc(docOf(tab));
    if (tab === 'items') return doc.items ?? [];
    if (tab === 'weapons') return Array.isArray(doc) ? doc : [];
    return Object.entries(doc.status_effects ?? {}).map(([id, value]) => ({ id, ...value }));
  };
  const findRecord = (tab, id) => recordsOf(tab).find((r) => r.id === id);
  const references = { weapons: Object.keys(store.reference?.weapons ?? {}) };

  const bar = el('div', { className: 'items-tabs', role: 'tablist', 'aria-label': 'Fajták' });
  const split = el('div', { className: 'split-list items-split' });
  const listPane = el('div', { className: 'pane pane-list' });
  const formPane = el('div', { className: 'pane' });
  split.append(listPane, formPane);
  const banner = lockBroken(store, itemsId, listPane, formPane) ?? lockBroken(store, weaponsId, listPane, formPane);
  if (banner) container.append(banner);
  container.append(bar, split);

  function drawTabs() {
    bar.replaceChildren();
    for (const tab of TABS) {
      const active = mem.tab === tab.id;
      const btn = el('button', { type: 'button', role: 'tab', className: `btn btn-sm${active ? ' btn-primary' : ''}` }, tab.label);
      btn.setAttribute('aria-selected', String(active));
      btn.addEventListener('click', () => {
        mem.tab = tab.id;
        draw();
      });
      bar.append(btn);
    }
  }

  function draw() {
    drawTabs();
    listPane.replaceChildren();
    formPane.replaceChildren();
    drawList();
    drawForm();
    reportSelection();
  }

  function reportSelection() {
    const tab = mem.tab;
    const id = mem.selected[tab];
    const record = id ? findRecord(tab, id) : undefined;
    const next = record ? selectionFor(tab, record.id, docOf(tab)) : null;
    if (sameSelection(store.state.selection, next)) return;
    store.select(next);
  }

  function drawList() {
    const tab = mem.tab;
    const bar2 = el('div', { className: 'pane-bar' });
    const count = recordsOf(tab).length;
    bar2.append(el('h2', {}, `${TABS.find((t) => t.id === tab).label} (${count})`));
    const actions = el('div', { className: 'row-inline' });
    if (tab === 'weapons') {
      const pick = el('select', { 'aria-label': 'Sablon' });
      pick.append(el('option', { value: '' }, '— üres fegyver —'));
      for (const template of weaponTemplates(store.reference)) pick.append(el('option', { value: template.id }, template.label));
      actions.append(pick, button('+ Új', () => newWeapon(pick.value), 'btn btn-sm btn-primary'));
    } else if (tab === 'items') {
      actions.append(button('+ Új', newItem, 'btn btn-sm btn-primary'));
    } else {
      actions.append(button('+ Új', newStatus, 'btn btn-sm btn-primary'));
    }
    bar2.append(actions);
    const scroll = el('div', { className: 'pane-scroll' });
    scroll.style.padding = '0';
    for (const record of recordsOf(tab)) {
      const item = el('button', { type: 'button', className: `list-item${mem.selected[tab] === record.id ? ' is-selected' : ''}` });
      item.dataset.key = record.id;
      item.append(el('span', { className: 'list-item-title' }, record.name || record.id), el('span', { className: 'list-item-meta' }, metaOf(tab, record)));
      item.addEventListener('click', () => {
        mem.selected[tab] = record.id;
        draw();
      });
      scroll.append(item);
    }
    if (!count) scroll.append(el('p', { className: 'view-placeholder' }, emptyText(tab)));
    listPane.append(bar2, scroll);
  }

  function metaOf(tab, record) {
    if (tab === 'items') return `${record.id} · ${ITEM_KINDS.find((k) => k.value === record.kind)?.label ?? record.kind ?? '—'}`;
    if (tab === 'weapons') return `${record.id} · ${record.damage ?? ''}`;
    return `${record.id} · ${STATUS_SCOPES.find((s) => s.value === record.scope)?.label ?? record.scope ?? '—'}`;
  }

  function emptyText(tab) {
    if (tab === 'items') return 'Még nincs tárgy. Az „+ Új” gombbal hozz létre egyet.';
    if (tab === 'weapons') return 'Még nincs küldetés-fegyver. Válassz sablont, vagy kezdj üresen.';
    return 'Még nincs állapot. Az „+ Új” gombbal hozz létre egyet.';
  }

  function newItem() {
    store.mutate(itemsId, 'Tárgy létrehozása', (doc) => {
      const id = proposeId('Új tárgy', new Set(doc.items.map((i) => i.id)));
      doc.items.push({ id, name: 'Új tárgy', kind: 'note', value_silver: 0 });
      mem.selected.items = id;
    }).then(() => draw(), (error) => {
      ctx.toast(error.message, 'err');
      draw();
    });
  }

  function newWeapon(templateId) {
    const template = weaponTemplates(store.reference).find((t) => t.id === templateId);
    store.mutate(weaponsId, 'Fegyver létrehozása', (list) => {
      const taken = new Set([...list.map((w) => w.id), ...references.weapons]);
      const id = proposeId(template ? template.name : 'Új fegyver', taken);
      const defaultGroup = Object.keys(store.reference?.weapon_groups ?? {})[0];
      const record = template
        ? weaponFromTemplate(template.weapon, id)
        : {
          id, name: 'Új fegyver', action_cost: 1, damage: '1k6', ke: 0, te: 0, ve: 0,
          damage_type: 'blunt', kind: 'melee', source: '', ...(defaultGroup ? { weapon_group: defaultGroup } : {})
        };
      list.push(record);
      mem.selected.weapons = id;
    }).then(() => draw(), (error) => {
      ctx.toast(error.message, 'err');
      draw();
    });
  }

  function newStatus() {
    store.mutate(itemsId, 'Állapot létrehozása', (doc) => {
      const statuses = doc.status_effects ?? (doc.status_effects = {});
      const id = proposeId('Új állapot', new Set(Object.keys(statuses)));
      statuses[id] = { name: 'Új állapot', scope: 'mission', modifiers: {} };
      mem.selected.status = id;
    }).then(() => draw(), (error) => {
      ctx.toast(error.message, 'err');
      draw();
    });
  }

  function drawForm() {
    const tab = mem.tab;
    const id = mem.selected[tab];
    const record = id ? findRecord(tab, id) : undefined;
    if (!record) {
      formPane.append(placeholder(recordsOf(tab).length ? 'Válassz egy elemet a listából.' : emptyText(tab)));
      return;
    }
    const docId = docOf(tab);
    const kind = TABS.find((t) => t.id === tab).kind;
    const scroll = el('div', { className: 'pane-scroll' });
    const head = el('div', { className: 'pane-bar' });
    head.append(el('h2', {}, `${record.name || id} (${id})`));
    const tools = el('div', { className: 'row-inline' });
    tools.append(button('Átnevezés', () => rename(tab, kind, id), 'btn btn-sm btn-ghost'));
    if (tab !== 'status') tools.append(button('Másolat', () => copy(tab, id), 'btn btn-sm btn-ghost'));
    tools.append(button('Törlés', () => remove(kind, id), 'btn btn-sm btn-danger'));
    head.append(tools);
    formPane.append(head);
    const fields = tab === 'items' ? ITEM_FIELDS : tab === 'weapons' ? WEAPON_FIELDS : STATUS_FIELDS;
    let diceProblem = null;
    const showDiceProblem = (value) => {
      const valid = isDiceText(value);
      if (diceProblem) {
        diceProblem.textContent = valid ? '' : DICE_ERROR;
        diceProblem.hidden = valid;
      }
      return valid;
    };
    const writeRecord = (next, name) => {
      const doc = store.doc(docId);
      const value = next[name];
      if (tab === 'status') {
        const live = doc.status_effects[id];
        if (!live) return;
        doc.status_effects[id] = setKey(live, name, value, Object.keys(live));
      } else if (tab === 'items') {
        const index = doc.items.findIndex((item) => item.id === id);
        if (index < 0) return;
        doc.items[index] = setKey(doc.items[index], name, value, Object.keys(doc.items[index]));
      } else {
        const index = doc.findIndex((item) => item.id === id);
        if (index < 0) return;
        doc[index] = setKey(doc[index], name, value, Object.keys(doc[index]));
      }
    };
    const form = fieldForm({
      fields,
      value: stripId(record, tab),
      ctx,
      ignore: ['id'],
      onChange: (next, name) => {
        if (tab === 'weapons' && name === 'damage' && !showDiceProblem(next.damage)) return;
        writeRecord(next, name);
        store.markDirty(docId);
      }
    });
    if (tab === 'weapons') {
      const row = form.querySelector('.f-field[data-key="damage"]');
      if (row) {
        diceProblem = el('p', { className: 'f-note', 'data-key': 'damage-problem' }, '');
        diceProblem.hidden = true;
        row.append(diceProblem);
        showDiceProblem(record.damage);
      }
    }
    scroll.append(form, usagePanel(kind, id));
    formPane.append(scroll);
  }

  function stripId(record, tab) {
    if (tab !== 'status') return record;
    const rest = { ...record };
    delete rest.id;
    return rest;
  }

  function usagePanel(kind, id) {
    const panel = el('section', { className: 'items-usages' });
    panel.append(el('h3', { className: 'dlg-subhead' }, 'Hol használják'));
    const list = el('div', { className: 'items-usage-list' });
    list.append(el('p', { className: 'f-help' }, 'Keresés…'));
    panel.append(list);
    store.refs(kind, id).then((payload) => {
      const uses = (payload.refs ?? []).filter((r) => r.role !== 'define');
      list.replaceChildren();
      if (!uses.length) {
        list.append(el('p', { className: 'f-help' }, 'Nincs hivatkozás.'));
        return;
      }
      for (const use of uses) {
        const row = el('div', { className: 'row-inline items-usage' });
        row.append(el('span', {}, use.label || use.kind), el('code', {}, use.doc), button('Ugrás', () => jump(use), 'btn btn-sm btn-ghost'));
        list.append(row);
      }
    }, (error) => {
      list.replaceChildren(el('p', { className: 'f-help' }, `A hivatkozások nem tölthetők be: ${error.message}`));
    });
    return panel;
  }

  function jump(use) {
    const target = issueTarget({ doc: use.doc, path: use.path }, store.docs());
    if (target) ctx.navigate(target.view, target.selection, target.scope);
  }

  function rename(tab, kind, id) {
    const input = el('input', { type: 'text', value: id, 'aria-label': 'Új azonosító' });
    const submit = () => {
      const next = input.value.trim();
      if (next === id) return handle.close();
      if (!ID.test(next)) return ctx.toast('Az azonosító csak kisbetűt, számjegyet, kötőjelet és aláhúzást tartalmazhat.', 'err');
      handle.close();
      mem.selected[tab] = next;
      return store.run('rename', { scope: state.scope, kind, old: id, new: next }).then(() => draw(), (error) => {
        mem.selected[tab] = id;
        ctx.toast(error.message, 'err');
        draw();
      });
    };
    const body = el('form', { className: 'new-form' });
    body.addEventListener('submit', (event) => {
      event.preventDefault();
      submit();
    });
    body.append(makeField('Új azonosító', input), button('Átnevezés', submit, 'btn btn-primary'));
    const handle = ctx.sheet({ title: `Átnevezés: ${id}`, body });
  }

  function copy(tab, id) {
    const source = findRecord(tab, id);
    if (!source) return;
    const kind = tab === 'items' ? 'item' : tab === 'weapons' ? 'weapon' : null;
    if (!kind) return;
    const taken = tab === 'items'
      ? new Set(store.doc(itemsId).items.map((item) => item.id))
      : new Set([...store.doc(weaponsId).map((item) => item.id), ...references.weapons]);
    const newId = proposeId(`${source.name} másolat`, taken);
    mem.selected[tab] = newId;
    store.run('duplicate', { scope: state.scope, kind, id, new_id: newId }).then(() => draw(), (error) => {
      mem.selected[tab] = id;
      ctx.toast(error.message, 'err');
      draw();
    });
  }

  function remove(kind, id) {
    const tab = TAB_OF[kind];
    const attempt = (confirm) => store.run('delete', { scope: state.scope, kind, id, confirm }).then((result) => {
      if (result.deleted) {
        if (mem.selected[tab] === id) mem.selected[tab] = null;
        ctx.toast('Törölve. Visszavonás: Ctrl+Z.', 'ok');
        draw();
        return;
      }
      showUsages(result.usages);
    }, (error) => {
      ctx.toast(error.message, 'err');
    });
    attempt(undefined);
    function showUsages(usages) {
      const body = el('div', { className: 'dlg-usages' });
      body.append(el('p', {}, `${usages.length} hivatkozás van rá. Törlés után ezek hiányozni fognak.`));
      for (const use of usages) {
        const row = el('div', { className: 'row-inline' });
        row.append(el('span', {}, use.label || use.kind), el('code', {}, use.doc), button('Ugrás', () => {
          handle.close();
          jump(use);
        }, 'btn btn-sm btn-ghost'));
        body.append(row);
      }
      body.append(button('Törlés mindenképp', () => {
        handle.close();
        attempt(true);
      }, 'btn btn-danger'));
      const handle = ctx.sheet({ title: `Törlés: ${id}`, body });
    }
  }

  draw();
  if (target?.path?.length) {
    const subpath = target.kind === 'weapon'
      ? target.path.slice(1)
      : target.path[0] === 'items' || target.path[0] === 'status_effects'
        ? target.path.slice(2)
        : target.path;
    focusPath(formPane, subpath);
  }
  return undefined;
}
