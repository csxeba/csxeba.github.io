import { button, el, nextId } from '../../dom.js';
import { entryLabel } from './geometry.js';
import { KIND_LIST } from './kinds/index.js';
import { hasCondition, records } from './model.js';

const fold = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function matches(query, ...texts) {
  const needle = fold(query.trim());
  return !needle || texts.some((text) => fold(text).includes(needle));
}

export function badges(record, issue) {
  const out = [];
  if (issue) out.push(el('span', { className: `map-badge is-${issue.severity}`, title: issue.messages.join('\n') }, issue.severity === 'info' ? 'i' : '!'));
  if (hasCondition(record)) out.push(el('span', { className: 'map-badge is-condition', title: 'Feltételhez kötött' }, 'F'));
  return out;
}

export function createList(session) {
  const root = el('div', { className: 'map-list' });
  const search = el('input', { type: 'search', id: nextId('search'), placeholder: 'Keresés…', 'aria-label': 'Elemek keresése', 'data-key': 'search' });
  search.value = session.ui.query;
  const groups = el('div', { className: 'map-groups' });
  root.append(search, groups);

  function draw() {
    const scene = session.scene();
    const issues = session.issues();
    const selected = session.state().selected;
    groups.replaceChildren();
    let shown = 0;
    let total = 0;
    for (const spec of KIND_LIST) {
      const all = records(scene, spec.kind);
      total += all.length;
      const labelsOf = (key, record) => (spec.kind === 'entry_point'
        ? Array.from({ length: (record.slots?.length ?? 0) + (record.join_slots?.length ?? 0) }, (_, i) => entryLabel(all.findIndex(([k]) => k === key), i)).join(', ')
        : null);
      const found = all.filter(([key, record]) => matches(session.ui.query, session.title(spec.kind, key, record), key, spec.label, labelsOf(key, record) ?? ''));
      if (!found.length) continue;
      const group = el('div', { className: 'map-group', 'data-key': spec.kind });
      const head = el('h3', { className: 'map-group-title' });
      const dot = el('span', { className: 'map-dot' }, spec.glyph);
      dot.style.background = spec.color;
      head.append(dot, el('span', {}, `${spec.plural} (${found.length})`));
      group.append(head);
      for (const [key, record] of found) {
        shown += 1;
        const active = selected?.kind === spec.kind && selected.key === key;
        const item = button('', () => session.select({ kind: spec.kind, key }, { centre: true }), `map-item${active ? ' is-selected' : ''}`);
        item.dataset.key = key;
        if (active) item.setAttribute('aria-current', 'true');
        const title = session.title(spec.kind, key, record);
        item.append(el('span', { className: 'map-item-title' }, title));
        if (title !== key && spec.idKey) item.append(el('span', { className: 'map-item-id' }, key));
        const labels = labelsOf(key, record);
        if (labels) item.append(el('span', { className: 'map-item-id', 'data-key': 'entry-labels' }, labels));
        item.append(...badges(record, issues.get(`${spec.kind}:${key}`)));
        group.append(item);
      }
      groups.append(group);
    }
    if (!shown) {
      groups.append(el('p', { className: 'map-empty' }, total ? 'Nincs a keresésnek megfelelő elem.' : 'A pályán még nincs elem. Válassz egyet a palettán, és kattints a pályára.'));
    }
  }

  search.addEventListener('input', () => {
    session.ui.query = search.value;
    draw();
  });
  draw();
  return { element: root, draw };
}
