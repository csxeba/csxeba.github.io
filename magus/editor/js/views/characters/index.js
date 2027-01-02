import { el, button, lockBroken, placeholder } from '../../dom.js';
import { createPropViewer } from '../../prop-viewer.js';
import { captureViewState } from '../../view-state.js';
import { createRawTracker } from '../../focus-key.js';
import { buildEditor } from './editor.js';
import { createPanels } from './panels.js';
import { openDelete, openInsertFrom, openInsertInto, openLevel, openNew, openRename } from './dialogs.js';
import { fieldKeyFor, focusField as focusFieldIn, listRows, proposeId, summarize, takenIds } from './model.js';

const HEROES = 'characters/heroes.json';
const NPCS = 'characters/npcs.json';
const views = new Map();
const audits = new Map();
const jumped = new WeakSet();
let viewer = null;
let live = null;

function viewState(scope) {
  if (!views.has(scope)) views.set(scope, { doc: null, id: null, query: '', sort: 'name' });
  return views.get(scope);
}

function sourcesOf(store) {
  const { state } = store;
  if (state.kind === 'characters') {
    return [{ doc: HEROES, title: 'Hősök' }, { doc: NPCS, title: 'NPC-tár' }];
  }
  if (state.kind === 'campaign') {
    return [
      { doc: `${state.scope}/characters/heroes.json`, title: 'Kampány hősei' },
      { doc: `${state.scope}/characters/npcs.json`, title: 'Kampány NPC-i' }
    ];
  }
  if (!state.mission?.resources?.fighters) return [];
  return [{ doc: `${state.scope}/${state.mission.resources.fighters}`, title: 'A küldetés harcosai' }];
}

function weaponsFor(store, doc) {
  const folder = doc.slice(0, doc.lastIndexOf('/'));
  const own = store.doc(`${folder}/weapons.json`);
  return {
    ...store.reference.weapons,
    ...Object.fromEntries((Array.isArray(own) ? own : []).map((weapon) => [weapon.id, weapon]))
  };
}

export function render(container, ctx) {
  const { store } = ctx;
  const { state } = store;
  container.replaceChildren();
  if (!state.loaded) return undefined;
  const sources = sourcesOf(store);
  if (!sources.length) {
    container.append(placeholder('Ehhez a küldetéshez még nincs harcosfájl megadva.'));
    return undefined;
  }
  const inStore = state.kind === 'characters' || state.kind === 'campaign';
  const view = viewState(state.scope);
  const recordsOf = (doc) => {
    const records = store.doc(doc);
    return Array.isArray(records) ? records : [];
  };
  const exists = (doc, id) => recordsOf(doc).some((record) => record.id === id);

  if (state.selectedCharacterDoc) {
    view.doc = state.selectedCharacterDoc;
    state.selectedCharacterDoc = null;
  }
  if (state.selectedFighterId) {
    view.id = state.selectedFighterId;
    if (!exists(view.doc, view.id)) view.doc = sources.find((source) => exists(source.doc, view.id))?.doc ?? view.doc;
  }
  if (!exists(view.doc, view.id)) {
    const first = sources.find((source) => source.doc === view.doc && recordsOf(source.doc).length)
      ?? sources.find((source) => recordsOf(source.doc).length);
    view.doc = first?.doc ?? sources[0].doc;
    view.id = first ? listRows(recordsOf(first.doc), store.reference, view)[0]?.id ?? recordsOf(first.doc)[0].id : null;
  }

  const current = () => recordsOf(view.doc).find((record) => record.id === view.id);
  const kindOf = () => (inStore ? 'character' : 'fighter');

  const root = el('div', { className: 'ch-root' });
  const listPane = el('div', { className: 'pane pane-list ch-list-pane' });
  const editPane = el('div', { className: 'pane ch-edit-pane' });
  root.append(listPane, editPane);
  container.append(root);

  const listBar = el('div', { className: 'ch-list-bar' });
  const search = el('input', { type: 'search', placeholder: 'Keresés…', 'aria-label': 'Karakter keresése', name: 'ch-search', value: view.query });
  const sort = el('select', { 'aria-label': 'Rendezés', name: 'ch-sort' });
  for (const [value, label] of [['name', 'Név szerint'], ['level', 'Szint szerint'], ['class', 'Kaszt szerint']]) sort.append(el('option', { value }, label));
  sort.value = view.sort;
  const actions = el('div', { className: 'ch-actions' });
  if (inStore) {
    const createButton = button('+ Új karakter', () => openNew(
      ctx,
      view.doc === NPCS || view.doc?.endsWith('/npcs.json') ? 'npc' : 'hero',
      openAfter,
      state.kind === 'campaign' ? state.scope : 'characters'
    ), 'btn btn-sm btn-primary');
    createButton.dataset.key = 'new-character';
    actions.append(createButton);
  } else {
    actions.append(button('Beillesztés a tárból…', () => openInsertFrom(ctx, sources[0].doc, openAfter), 'btn btn-sm btn-primary'));
  }
  listBar.append(actions, search, sort);
  const listScroll = el('div', { className: 'pane-scroll ch-list' });
  listPane.append(listBar, listScroll);

  const editBar = el('div', { className: 'pane-bar ch-edit-bar' });
  const editScroll = el('div', { className: 'pane-scroll ch-scroll' });
  editPane.append(editBar, editScroll);
  const detail = el('div', { className: 'ch-detail' });
  const engineError = el('p', { className: 'form-error ch-engine-error', role: 'alert', hidden: '' });
  const formHost = el('div', { className: 'ch-form-host' });
  const side = el('div', { className: 'ch-side' });
  detail.append(engineError, formHost, side);
  editScroll.append(detail);

  const panels = createPanels(ctx, {
    onFinding: focusField,
    onKnown(known) {
      const node = formHost.querySelector('.ch-known');
      if (node) node.textContent = known ? known.map((power) => power.name).join(', ') || 'Nincs ismert képesség.' : '—';
    },
    onError(error) {
      engineError.hidden = !error;
      engineError.textContent = error ? `A motor nem fogadja el: ${error}` : '';
    }
  });
  viewer ??= createPropViewer({ title: '3D modell', emptyMessage: 'Ehhez a karakterhez nincs modell.' });

  let badgeRun = 0;
  let disposed = false;

  function badge(node, findings) {
    const { count, tone } = summarize(findings);
    node.textContent = count ? String(count) : '';
    node.className = `ch-badge${tone ? ` is-${tone}` : ''}`;
    node.title = count ? `${count} észrevétel` : '';
  }

  const auditKey = (doc, id) => `${doc}\u0000${id}`;
  const auditVersion = (doc, record) => {
    const folder = doc.slice(0, doc.lastIndexOf('/'));
    const own = store.doc(`${folder}/weapons.json`);
    return `${JSON.stringify(record)}\u0000${JSON.stringify(Array.isArray(own) ? own : null)}`;
  };

  async function loadBadges() {
    const run = (badgeRun += 1);
    for (const source of sources) {
      for (const record of [...recordsOf(source.doc)]) {
        if (run !== badgeRun || disposed) return;
        const key = auditKey(source.doc, record.id);
        const version = auditVersion(source.doc, record);
        if (audits.get(key)?.version !== version) {
          try {
            const findings = (await store.run('audit_character', { doc: source.doc, id: record.id })).findings;
            if (run !== badgeRun || disposed) return;
            audits.set(key, { version, findings });
          } catch {
            continue;
          }
        }
        const node = listScroll.querySelector(`[data-key="${CSS.escape(`${source.doc}/${record.id}`)}"] .ch-badge`);
        if (node) badge(node, audits.get(key).findings);
      }
    }
  }

  function drawList() {
    const nodes = [];
    for (const source of sources) {
      const records = recordsOf(source.doc);
      const rows = listRows(records, store.reference, view);
      const group = el('div', { className: 'ch-group', 'data-key': source.doc });
      group.append(el('h3', { className: 'ch-group-title' }, `${source.title} (${records.length})`));
      for (const row of rows) {
        const selected = source.doc === view.doc && row.id === view.id;
        const item = el('button', { type: 'button', className: `list-item ch-row${selected ? ' is-selected' : ''}`, 'data-key': `${source.doc}/${row.id}` });
        if (selected) item.setAttribute('aria-current', 'true');
        const head = el('span', { className: 'ch-row-head' });
        const mark = el('span', { className: 'ch-badge' });
        const known = audits.get(auditKey(source.doc, row.id));
        if (known) badge(mark, known.findings);
        head.append(el('span', { className: 'list-item-title' }, row.name), mark);
        item.append(head, el('span', { className: 'list-item-meta' }, `${row.className || row.role || 'Kaszt nélkül'} · ${row.level}. szint`));
        item.addEventListener('click', () => choose(source.doc, row.id));
        group.append(item);
      }
      if (!rows.length) {
        const hint = records.length ? 'Nincs találat.' : inStore ? 'Még üres. Hozz létre egyet az „Új karakter” gombbal.' : 'Még nincs harcos. Illessz be egyet a tárból.';
        group.append(el('p', { className: 'ch-muted' }, hint));
      }
      nodes.push(group);
    }
    listScroll.replaceChildren(...nodes);
  }

  function publish() {
    state.selectedFighterId = view.id;
    if (!view.id) return;
    if (state.selection?.id === view.id && state.selection.doc === view.doc) return;
    store.select({ kind: inStore ? 'character' : 'fighter', id: view.id, doc: view.doc, path: [`#${view.id}`] });
  }

  function choose(doc, id) {
    view.doc = doc;
    view.id = id;
    view.showPowers = false;
    view.extraSchools = [];
    publish();
    drawList();
    drawRecord();
    applyLock();
    editScroll.scrollTop = 0;
  }

  async function openAfter(doc, id, task) {
    const previous = { doc: view.doc, id: view.id };
    Object.assign(view, { doc, id, query: '', showPowers: false, extraSchools: [] });
    state.selectedFighterId = id;
    try {
      await task();
    } catch (error) {
      Object.assign(view, previous);
      state.selectedFighterId = previous.id;
      throw error;
    }
    live?.redraw();
  }

  function preview() {
    const record = current();
    const key = record?.appearance?.model;
    const path = store.reference.models[key];
    if (!key) viewer.show('—', null, 'Ehhez a karakterhez nincs megadva modell.');
    else if (!path) viewer.show(key, null, `A(z) „${key}” modell nem szerepel a 3D modellek között.`);
    else viewer.show(key, path, undefined, {
      base: '../../../../assets/figures/quaternius/',
      character: {
        key,
        spec: store.reference.looks?.[key],
        fighter: { appearance: record.appearance, armor_id: record.armor ?? null }
      }
    });
  }

  function write(label, fn, { choice = false, redraw = false, preview: showModel = false } = {}) {
    const { doc, id } = view;
    const apply = (records) => {
      const record = records.find((item) => item.id === id);
      if (record) fn(record);
    };
    if (choice) {
      store.mutate(doc, label, apply).catch((error) => ctx.toast(error.message, 'err'));
    } else {
      apply(recordsOf(doc));
      store.markDirty(doc);
    }
    drawList();
    drawTitle();
    if (showModel) preview();
    if (redraw) queueMicrotask(redrawForm);
  }

  function drawForm() {
    const record = current();
    formHost.replaceChildren(buildEditor({
      ctx, doc: view.doc, record, write, view,
      weapons: weaponsFor(store, view.doc),
      redraw: () => queueMicrotask(redrawForm),
      actions: {
        rename: () => openRename(ctx, current(), kindOf(), (next, task) => openAfter(view.doc, next, task)),
        level: () => openLevel(ctx, view.doc, current())
      }
    }));
    panels.repaint();
  }

  function redrawForm() {
    if (disposed || !current()) return;
    const restore = captureViewState(formHost, createRawTracker());
    drawForm();
    restore(ctx.toast);
  }

  function drawTitle() {
    const record = current();
    editBar.querySelector('h2')?.replaceChildren(record?.name || view.id || '');
  }

  function copy() {
    const record = current();
    const id = proposeId(record.id, '', takenIds(store.docs()));
    const doc = view.doc;
    const task = inStore
      ? () => store.run('copy_character', {
        kind: doc === NPCS || doc?.endsWith('/npcs.json') ? 'npc' : 'hero',
        id: record.id,
        new_id: id,
        scope: state.kind === 'campaign' ? state.scope : undefined
      })
      : () => store.mutate(doc, 'Harcos másolása', (records) => {
        const at = records.findIndex((item) => item.id === record.id);
        const source = at < 0 ? record : records[at];
        const copy = { ...structuredClone(source), id, name: `${source.name} (másolat)` };
        if (at < 0) records.push(copy);
        else records.splice(at + 1, 0, copy);
      });
    openAfter(doc, id, task).catch((error) => ctx.toast(error.message, 'err'));
  }

  function drawRecord() {
    const record = current();
    editBar.replaceChildren();
    if (!record) {
      engineError.hidden = true;
      engineError.textContent = '';
      formHost.replaceChildren(el('p', { className: 'view-placeholder' }, inStore ? 'Válassz egy karaktert, vagy hozz létre újat.' : 'Ebben a küldetésben még nincs harcos. Illessz be egyet a tárból.'));
      side.replaceChildren();
      panels.dispose();
      return;
    }
    const tools = el('div', { className: 'ch-actions' });
    tools.append(button('Másolat', copy, 'btn btn-sm btn-ghost'));
    if (view.doc === NPCS || view.doc?.endsWith('/npcs.json')) tools.append(button('Beillesztés küldetésbe…', () => openInsertInto(ctx, current()), 'btn btn-sm btn-ghost'));
    tools.append(button('Törlés', () => openDelete(ctx, current(), kindOf()), 'btn btn-sm btn-danger'));
    editBar.append(el('h2', {}, record.name || record.id), tools);
    side.replaceChildren(panels.audit, panels.sheet, viewer.element);
    panels.show(view.doc, view.id);
    drawForm();
    preview();
  }

  function focusField(path) {
    focusFieldIn(formHost, path);
  }

  let banner = null;
  function applyLock() {
    editPane.inert = false;
    banner?.remove();
    banner = view.doc ? lockBroken(store, view.doc, editPane) : null;
    if (banner) container.prepend(banner);
  }

  search.addEventListener('input', () => {
    view.query = search.value;
    drawList();
  });
  sort.addEventListener('change', () => {
    view.sort = sort.value;
    drawList();
  });

  drawList();
  drawRecord();
  publish();

  applyLock();

  const incoming = state.selection;
  queueMicrotask(() => {
    const selection = state.selection?.path?.length > 1 ? state.selection : incoming;
    if (disposed || !selection || selection.id !== view.id || selection.path?.length < 2 || jumped.has(selection)) return;
    jumped.add(selection);
    focusField(selection.path.slice(1));
  });

  let revision = state.revision;
  let timer = null;
  const unsubscribe = store.subscribe(() => {
    if (state.revision === revision || store.connectionState() !== 'saved') return;
    revision = state.revision;
    panels.schedule();
    clearTimeout(timer);
    timer = setTimeout(loadBadges, 400);
  });
  timer = setTimeout(loadBadges, 0);

  live = {
    redraw() {
      if (disposed) return;
      drawList();
      drawRecord();
      applyLock();
      publish();
    }
  };

  return () => {
    disposed = true;
    unsubscribe();
    clearTimeout(timer);
    panels.dispose();
  };
}
