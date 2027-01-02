import { el, button, makeField } from '../../dom.js';
import { scopeKind, scopeOfDoc } from '../../scopes.js';
import { createNamer } from '../../story-text.js';
import { nameSheet } from '../graph/forms.js';
import { follow } from './jump.js';
import { KIND_NAMES, PROBLEMS, filterRows, origins, placeName, renameScopes } from './flow.js';

const DEBOUNCE_MS = 400;
const SHOWN = 3;
const cache = new Map();
let serial = 0;

export function createFlow(body, ctx, { scope, view }) {
  const { store } = ctx;
  const { filter } = view;
  const campaign = scopeKind(store.docs(), scope) === 'campaign';
  const names = () => {
    const missions = campaign
      ? Object.keys(store.docs()).filter((id) => id.startsWith(`${scope}/`) && id.endsWith('/mission.json')).map((id) => id.slice(0, -'/mission.json'.length))
      : [scope];
    const namers = missions.map((mission) => createNamer(store.docs(), store.reference, mission));
    return (entry) => {
      if (entry.kind !== 'item') return entry.id;
      return namers.map((n) => n.name('item', entry.id)).find((n) => n !== entry.id) ?? entry.id;
    };
  };

  const bar = el('div', { className: 'story-filters' });
  const search = el('input', { type: 'text', 'data-key': 'query' });
  search.value = filter.query;
  const kind = el('select', { 'data-key': 'kind' });
  kind.append(el('option', { value: '' }, 'mind'));
  for (const [value, label] of Object.entries(KIND_NAMES)) kind.append(el('option', { value }, label));
  kind.value = filter.kind;
  const problem = el('input', { type: 'checkbox', 'data-key': 'problem' });
  problem.checked = filter.problem;
  const problemLabel = el('label', { className: 'check-row' });
  problemLabel.append(problem, document.createTextNode('Csak a hibásak'));
  const status = el('span', { className: 'story-note', role: 'status' });
  bar.append(makeField('Keresés', search), makeField('Fajta', kind), problemLabel, status);
  const holder = el('div', { className: 'pane-scroll' });
  body.append(bar, holder);

  const refList = (refs, key) => {
    const cell = el('td', {});
    if (!refs.length) {
      cell.append(el('span', { className: 'story-note' }, '—'));
      return cell;
    }
    const namers = new Map();
    const namerFor = (doc) => {
      const key = scopeOfDoc(doc);
      if (!namers.has(key)) namers.set(key, createNamer(store.docs(), store.reference, key));
      return namers.get(key);
    };
    const docs = store.docs();
    const make = (ref) => {
      const link = button(placeName(ref, docs, namerFor(ref.doc)), () => follow(ctx, ref), 'story-link');
      link.title = ref.label ?? ref.id;
      return link;
    };
    for (const ref of refs.slice(0, SHOWN)) cell.append(make(ref));
    if (refs.length > SHOWN) {
      const more = el('details', { 'data-key': key });
      more.append(el('summary', {}, `még ${refs.length - SHOWN}`), ...refs.slice(SHOWN).map(make));
      cell.append(more);
    }
    return cell;
  };

  async function rename(entry) {
    nameSheet(ctx, {
      title: `${KIND_NAMES[entry.kind]} átnevezése`,
      label: 'Új név',
      value: entry.id,
      onSubmit: async (next) => {
        const scopes = renameScopes(entry, scope, campaign);
        for (const part of scopes) await store.run('rename', { scope: part, kind: entry.kind, old: entry.id, new: next });
        ctx.toast(`Átnevezve: ${entry.id} → ${next}`, 'ok');
        refresh();
      }
    });
  }

  function draw() {
    const data = cache.get(scope);
    if (!data) {
      holder.replaceChildren(el('p', { className: 'view-placeholder' }, 'Betöltés…'));
      return;
    }
    const nameOf = names();
    const rows = filterRows(data.entries, filter, nameOf);
    const scroll = holder.scrollTop;
    const open = new Set([...holder.querySelectorAll('details[open]')].map((d) => d.dataset.key));
    status.textContent = `${rows.length} / ${data.entries.length} sor, ${data.entries.filter((e) => e.problem).length} hibás`;
    if (!rows.length) {
      holder.replaceChildren(el('p', { className: 'view-placeholder' }, data.entries.length ? 'Nincs a szűrésnek megfelelő sor.' : 'Még nincs jelző, változó vagy tárgy.'));
      return;
    }
    const table = el('table', { className: 'story-table' });
    const head = el('tr', {});
    for (const label of ['Fajta', 'Név', 'Hol íródik', 'Hol olvasódik', 'Eredet', 'Gond']) head.append(el('th', { scope: 'col' }, label));
    const thead = el('thead', {});
    thead.append(head);
    const tbody = el('tbody', {});
    for (const entry of rows) {
      const key = `${entry.kind}:${entry.id}`;
      const row = el('tr', { 'data-key': key, className: entry.problem ? 'is-problem' : '' });
      const name = el('td', {});
      const shown = nameOf(entry);
      name.append(el('strong', {}, shown));
      if (shown !== entry.id) name.append(el('small', {}, entry.id));
      if (entry.label === 'motor') name.append(el('span', { className: 'tag' }, 'motor'));
      else {
        const change = button('Átnevezés', () => rename(entry), 'btn btn-sm btn-ghost');
        change.setAttribute('aria-label', `${entry.id} átnevezése`);
        change.dataset.key = 'rename';
        name.append(change);
      }
      row.append(el('td', {}, KIND_NAMES[entry.kind] ?? entry.kind), name, refList(entry.writers, `${key}:w`), refList(entry.readers, `${key}:r`),
        el('td', {}, origins(entry).join(', ')), el('td', { className: 'story-problem' }, PROBLEMS[entry.problem] ?? ''));
      tbody.append(row);
    }
    table.append(thead, tbody);
    holder.replaceChildren(table);
    holder.querySelectorAll('details').forEach((d) => {
      d.open = open.has(d.dataset.key);
    });
    holder.scrollTop = scroll;
  }

  let timer = null;
  let alive = true;
  let revision = null;

  async function refresh() {
    serial += 1;
    const request = serial;
    revision = store.state.revision;
    try {
      const result = await store.flow();
      if (request !== serial || !alive || result.scope !== scope) return;
      cache.set(scope, result);
      draw();
    } catch (error) {
      if (alive && request === serial) ctx.toast(`A jelzőtérkép nem tölthető be: ${error.message}`, 'err');
    }
  }

  search.addEventListener('input', () => {
    filter.query = search.value;
    draw();
  });
  kind.addEventListener('change', () => {
    filter.kind = kind.value;
    draw();
  });
  problem.addEventListener('change', () => {
    filter.problem = problem.checked;
    draw();
  });

  draw();
  refresh();
  const unsubscribe = store.subscribe((state, reason) => {
    if (reason !== 'sync' && reason !== 'transaction') return;
    if (state.scope !== scope || state.revision === revision) return;
    clearTimeout(timer);
    timer = setTimeout(refresh, DEBOUNCE_MS);
  });
  return () => {
    alive = false;
    clearTimeout(timer);
    unsubscribe();
  };
}
