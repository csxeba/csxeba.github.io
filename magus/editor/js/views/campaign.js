import { el, button, lockBroken, makeField, placeholder } from '../dom.js';
import { focusPath } from '../forms/common.js';
import { slugify } from '../scopes.js';
import { createWriter } from './graph/forms.js';
import { mapSurface } from './campaign/surface.js';
import { locationPanel, settingsPanel } from './campaign/panels.js';
import { list } from '../scopes.js';
import { MAX_LOCATIONS, arrows, campaignId, newLocation, unplaced } from './campaign/model.js';

const memory = new Map();
let seen = null;
let live = null;

const TABS = [['location', 'Helyszín'], ['settings', 'Kampány adatai']];

export function render(container, ctx) {
  const { store } = ctx;
  const { state } = store;
  const scope = state.scope;
  const docId = `${scope}/campaign.json`;
  container.replaceChildren();
  if (!store.doc(docId)) {
    container.append(placeholder('Ebben a hatókörben nincs kampány.'));
    return undefined;
  }
  if (!memory.has(scope)) memory.set(scope, { tab: 'settings', selected: null });
  const view = memory.get(scope);
  const writer = createWriter(ctx, docId);
  const jump = state.selection !== seen ? state.selection : null;
  seen = state.selection;
  if (jump?.kind === 'location') {
    view.tab = 'location';
    view.selected = jump.id;
  }
  if (jump?.kind === 'settings') view.tab = 'settings';
  const locations = () => list(writer.doc().locations);
  if (!locations().some((l) => l.id === view.selected)) view.selected = locations()[0]?.id ?? null;

  const split = el('div', { className: 'split-2 campaign-view' });
  const left = el('div', { className: 'pane' });
  const right = el('div', { className: 'pane pane-inspector' });
  const bar = el('div', { className: 'pane-bar' });
  const count = el('span', { className: 'tag' });
  const controls = el('div', { className: 'row-inline' });
  const newButton = button('+ Új küldetés', () => createMission(), 'btn btn-sm btn-primary');
  newButton.dataset.key = 'new-mission';
  const existing = el('div', { className: 'campaign-existing' });
  controls.append(count, newButton, existing);
  bar.append(el('h2', {}, 'Kampánytérkép'), controls);
  const holder = el('div', { className: 'pane-scroll' });
  left.append(bar, holder);

  const tabs = el('div', { className: 'pane-bar', role: 'group', 'aria-label': 'Szerkesztett elem' });
  const tabRow = el('div', { className: 'row-inline' });
  const tabButtons = TABS.map(([key, label]) => {
    const node = button(label, () => select(view.selected, key), 'btn btn-sm');
    node.dataset.key = `tab-${key}`;
    return [key, node];
  });
  tabRow.append(...tabButtons.map(([, node]) => node));
  tabs.append(tabRow);
  const inspector = el('div', { className: 'pane-scroll' });
  right.append(tabs, inspector);
  split.append(left, right);
  container.append(split);

  const env = {
    ctx, writer, scope, host: inspector,
    redraw: () => drawInspector(),
    redrawMap: () => drawMap(),
    select: (id) => live.select(id, 'location'),
    get selected() {
      return view.selected;
    }
  };

  function drawMap() {
    const campaign = writer.doc();
    if (!campaign) return;
    const items = locations();
    const full = items.length >= MAX_LOCATIONS;
    count.textContent = `${items.length}/${MAX_LOCATIONS} helyszín`;
    newButton.disabled = full;
    const free = unplaced(store.docs(), scope);
    existing.replaceChildren();
    if (free.length && !full) {
      const pick = el('select', { 'aria-label': 'Meglévő küldetés felvétele', 'data-key': 'existing' });
      pick.append(el('option', { value: '' }, '+ Meglévő küldetés…'));
      for (const folder of free) pick.append(el('option', { value: folder }, store.doc(`${scope}/${folder}/mission.json`)?.title ?? folder));
      pick.addEventListener('change', () => pick.value && addExisting(pick.value));
      existing.append(pick);
    }
    const surface = mapSurface({
      theme: campaign.map?.theme ?? 'forest',
      locations: items,
      links: arrows(store.docs(), scope),
      selected: view.tab === 'location' ? view.selected : null,
      finalMission: campaign.final_mission,
      onSelect: (id) => select(id, 'location'),
      onMove: (id, pos) => {
        writer.change('Helyszín áthelyezése', (root) => {
          const location = list(root.locations).find((l) => l.id === id);
          if (location) location.pos = [...pos];
        });
        if (view.tab === 'location' && view.selected === id) drawInspector();
      }
    });
    const focused = document.activeElement?.closest('.campaign-surface') ? document.activeElement.dataset.key : null;
    holder.replaceChildren(surface);
    if (focused) surface.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus();
    const legend = el('p', { className: 'campaign-legend' }, 'Barna nyíl: a cél ezután nyílik meg. Piros: a feltétel kizárja. Pontozott vonal: az út, ahogy a játék rajzolja. Arany keret: záró küldetés.');
    holder.append(legend);
    if (full) holder.append(el('p', { className: 'f-note' }, `Egy kampány legfeljebb ${MAX_LOCATIONS} küldetést tartalmazhat.`));
  }

  function drawInspector() {
    for (const [key, node] of tabButtons) {
      node.classList.toggle('btn-brass', key === view.tab);
      node.classList.toggle('btn-ghost', key !== view.tab);
      node.setAttribute('aria-pressed', String(key === view.tab));
    }
    const panel = view.tab === 'settings' ? settingsPanel(env) : locationPanel(env);
    const keep = inspector.dataset.shown === panel.dataset.key ? inspector.scrollTop : 0;
    inspector.dataset.shown = panel.dataset.key;
    inspector.replaceChildren(panel);
    inspector.scrollTop = keep;
  }

  function select(id, tab) {
    view.tab = tab;
    view.selected = id;
    store.select(tab === 'location'
      ? { kind: 'location', id, doc: docId, path: ['locations', `#${id}`] }
      : { kind: 'settings', id: 'settings', doc: docId, path: [] });
    seen = state.selection;
    drawMap();
    drawInspector();
  }

  function addExisting(folder) {
    const location = newLocation(locations(), folder, store.doc(`${scope}/${folder}/mission.json`)?.title);
    writer.change('Küldetés felvétele a térképre', (root) => {
      const items = list(root.locations);
      root.locations = items;
      items.push(location);
    });
    select(location.id, 'location');
  }

  function createMission() {
    const form = el('form', { className: 'new-form' });
    const title = el('input', { type: 'text', required: '' });
    const id = el('input', { type: 'text', required: '', pattern: '[a-z0-9\\-]+' });
    const template = el('select');
    for (const [value, label] of [['egy-szoba', 'Egy szoba'], ['hub', 'Hub'], ['ures', 'Üres']]) template.append(el('option', { value }, label));
    const error = el('p', { className: 'form-error', role: 'alert' });
    const submit = el('button', { type: 'submit', className: 'btn btn-brass' }, 'Létrehozás');
    let edited = false;
    title.addEventListener('input', () => {
      if (!edited) id.value = slugify(title.value);
    });
    id.addEventListener('input', () => {
      edited = id.value !== '';
    });
    form.append(makeField('Cím', title), makeField('Azonosító (a mappa neve)', id), makeField('Sablon', template), error, submit);
    const handle = ctx.sheet({ title: 'Új küldetés a kampányban', body: form });
    title.focus();
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      error.textContent = '';
      submit.disabled = true;
      const previous = view.selected;
      view.selected = id.value.trim();
      view.tab = 'location';
      try {
        await store.run('create_mission', { id: id.value.trim(), title: title.value.trim(), campaign: campaignId(scope), template: template.value });
      } catch (failure) {
        view.selected = previous;
        error.textContent = failure.message;
        submit.disabled = false;
        return;
      }
      handle.close();
      live.select(view.selected, 'location');
    });
  }

  live = { select };
  drawMap();
  drawInspector();
  if (jump?.path?.length) {
    const subpath = jump.kind === 'location' ? jump.path.slice(2) : jump.path;
    focusPath(inspector, subpath);
  }
  const banner = lockBroken(store, docId, left, right);
  if (banner) container.prepend(banner);
  return undefined;
}
