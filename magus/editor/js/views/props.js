import { el, placeholder } from '../dom.js';
import { createPropViewer } from '../prop-viewer.js';

function collectPropUsage(scenes) {
  const usage = new Map();
  for (const [sceneId, scene] of Object.entries(scenes || {})) {
    if (!scene) continue;
    for (const bucket of [scene.props, scene.interactables]) {
      if (!Array.isArray(bucket)) continue;
      for (const item of bucket) {
        if (!item || typeof item.prop !== 'string' || item.prop.length === 0) continue;
        if (!usage.has(item.prop)) usage.set(item.prop, { count: 0, scenes: [] });
        const entry = usage.get(item.prop);
        entry.count += 1;
        if (!entry.scenes.includes(sceneId)) entry.scenes.push(sceneId);
      }
    }
  }
  return usage;
}

function makeCopyNameButton(name) {
  const button = el('button', { type: 'button', className: 'prop-copy', title: 'Név másolása' });
  const code = el('code', {}, name);
  button.append(code);
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(name);
    } catch {
      return;
    }
    button.textContent = 'Másolva';
    setTimeout(() => {
      if (button.isConnected) button.replaceChildren(code);
    }, 1200);
  });
  return button;
}

function fillPropRows(tbody, names, models, labels, usage, term, onSelect, getSelected) {
  tbody.replaceChildren();
  const needle = term.trim().toLowerCase();
  const matched = names.filter((name) => `${name} ${labels[name] ?? ''}`.toLowerCase().includes(needle));
  for (const name of matched) {
    const row = el('tr', { className: 'prop-row', tabindex: '0', 'data-prop': name, 'data-key': name });
    if (getSelected && getSelected() === name) row.classList.add('is-selected');
    const select = () => onSelect(name);
    row.addEventListener('click', (event) => {
      if (event.target instanceof Element && event.target.closest('.prop-copy')) return;
      select();
    });
    row.addEventListener('keydown', (event) => {
      if (event.target !== row) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        select();
      }
    });
    const nameCell = el('td');
    nameCell.append(makeCopyNameButton(name));
    if (labels[name]) nameCell.append(el('span', { className: 'list-item-meta' }, labels[name]));
    const modelCell = el('td');
    const model = models[name];
    if (typeof model === 'string' && model.length > 0) {
      modelCell.append(el('span', { className: 'prop-model' }, model));
    } else {
      modelCell.append(el('span', { className: 'prop-usage-empty' }, '—'));
    }
    const usageCell = el('td');
    const entry = usage.get(name);
    if (!entry || entry.count === 0) {
      usageCell.append(el('span', { className: 'prop-usage-empty' }, 'nem használt'));
    } else {
      usageCell.append(
        el('span', { className: 'pill pill-ok' }, `${entry.count} db`),
        el('span', { className: 'list-item-meta prop-scene-ids' }, entry.scenes.join(', '))
      );
    }
    row.append(nameCell, modelCell, usageCell);
    tbody.append(row);
  }
  return matched.length;
}

function buildPropTableCard(title, names, models, labels, usage, emptyText, onSelect, getSelected) {
  const card = el('div', { className: 'card' });
  card.append(el('h3', { className: 'card-title' }, title));
  const table = el('table', { className: 'prop-table' });
  const head = el('thead');
  const headRow = el('tr');
  for (const label of ['JSON-név', 'Modellfájl', 'Használat']) headRow.append(el('th', {}, label));
  head.append(headRow);
  const tbody = el('tbody');
  table.append(head, tbody);
  const empty = el('p', { className: 'prop-empty', hidden: '' }, emptyText);
  card.append(table, empty);
  const update = (term) => {
    const count = fillPropRows(tbody, names, models, labels, usage, term, onSelect, getSelected);
    table.hidden = count === 0;
    empty.hidden = count !== 0;
  };
  update('');
  return { card, update };
}

export function render(container, ctx) {
  const { store } = ctx;
  container.replaceChildren();
  const { state } = store;
  if (!state.mission) {
    container.append(placeholder('Ebben a hatókörben nincs küldetés.'));
    return;
  }

  const scroll = el('div', { className: 'pane-scroll' });
  const models = store.reference?.props ?? {};
  const names = Object.keys(models);
  if (names.length === 0) {
    const card = el('div', { className: 'card' });
    card.append(
      el('h3', { className: 'card-title' }, 'Prop-ok'),
      el('p', { className: 'prop-empty' }, 'A prop-lista nem érhető el.')
    );
    scroll.append(card);
    container.append(scroll);
    return;
  }

  const usage = collectPropUsage(state.scenes);
  const viewer = createPropViewer();
  let selectedName = null;
  const applySelection = () => {
    for (const row of container.querySelectorAll('.prop-row')) {
      row.classList.toggle('is-selected', row.dataset.prop === selectedName);
    }
  };
  const selectProp = (name) => {
    selectedName = name;
    applySelection();
    const model = models[name];
    viewer.show(name, typeof model === 'string' && model.length > 0 ? model : null);
  };
  const search = el('input', {
    type: 'text',
    className: 'prop-search',
    placeholder: 'Keresés névre…',
    'aria-label': 'Prop keresése névre'
  });
  const main = buildPropTableCard(`Elérhető propok (${names.length})`, names, models, store.reference?.prop_labels ?? {}, usage, 'Nincs a keresésnek megfelelő prop.', selectProp, () => selectedName);

  search.addEventListener('input', () => {
    const term = search.value;
    main.update(term);
  });

  main.card.insertBefore(search, main.card.children[1]);
  const layout = el('div', { className: 'prop-layout' });
  const tables = el('div', { className: 'prop-tables' });
  tables.append(main.card);
  layout.append(viewer.element, tables);
  scroll.append(layout);
  container.append(scroll);
  selectProp(names[0]);
  return () => viewer.dispose();
}
