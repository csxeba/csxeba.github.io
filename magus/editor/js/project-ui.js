import { el, button, makeField } from './dom.js';
import { WELCOME_CARDS, compatibilityState } from './projects-model.js';

export function renderWelcome(container, { onFirst, onBlank, onImport, error = '' }) {
  const card = el('section', { className: 'welcome-card', 'aria-labelledby': 'welcome-title' });
  card.append(
    el('p', { className: 'welcome-kicker' }, 'M.A.G.U.S. Tactical'),
    el('h2', { id: 'welcome-title' }, 'Ynevi Küldetés-Műhely'),
    el('p', { className: 'welcome-lead' }, 'Kezdd el a kampányodat böngészőben, telepítés nélkül. A munkád a böngésződben marad meg.')
  );
  if (error) card.append(el('p', { className: 'readonly-banner', role: 'alert' }, error));
  const actions = el('div', { className: 'welcome-actions' });
  const handlers = { first: onFirst, blank: onBlank, import: onImport };
  for (const entry of WELCOME_CARDS) {
    const item = el('button', { type: 'button', className: `welcome-option welcome-${entry.id}`, 'data-welcome': entry.id });
    item.append(el('strong', {}, entry.title), el('span', {}, entry.description));
    item.addEventListener('click', () => handlers[entry.id]?.());
    actions.append(item);
  }
  card.append(actions);
  container.replaceChildren(card);
  return card;
}

export function renderProjectMenu(container, {
  projects = [],
  current = null,
  readOnly = false,
  onSwitch = () => {},
  onRename = () => {},
  onNew = () => {},
  onDelete = () => {},
  onImport = () => {},
  onExport = () => {}
}) {
  const parts = [];
  parts.push(el('h2', { className: 'project-menu-heading' }, 'Projektek'));
  if (projects.length === 0) {
    parts.push(el('p', { className: 'project-menu-empty' }, 'Még nincs projekt.'));
  }
  for (const item of projects) {
    const active = current?.id === item.id;
    const row = button(item.title || item.id, () => onSwitch(item.id), `project-item${active ? ' is-active' : ''}`);
    row.dataset.project = item.id;
    if (active) row.setAttribute('aria-current', 'true');
    const state = compatibilityState(item.compatibility);
    if (item.compatibility && item.compatibility.status !== 'ok') {
      row.append(el('span', { className: `compat-badge is-${state.tone}` }, state.label));
    }
    parts.push(row);
  }
  parts.push(el('hr'));
  const actions = el('div', { className: 'project-menu-actions' });
  const entries = [
    { label: 'Átnevezés', run: onRename, needsProject: true, writes: true },
    { label: 'Új projekt…', run: onNew, writes: true },
    { label: '.maguspack importálása', run: onImport, writes: true },
    { label: 'Exportálás (.maguspack)', run: onExport, needsProject: true },
    { label: 'Projekt törlése', run: onDelete, needsProject: true, writes: true, danger: true }
  ];
  for (const entry of entries) {
    if (entry.needsProject && current === null) continue;
    const node = button(entry.label, entry.run, `project-action${entry.danger ? ' is-danger' : ''}`);
    if (readOnly && entry.writes) {
      node.disabled = true;
      node.title = 'Ez a projekt egy másik lapon is nyitva van.';
    }
    actions.append(node);
  }
  parts.push(actions);
  container.replaceChildren(...parts);
}

export function openNewProjectSheet(ctx, { onCreate }) {
  const form = el('form', { className: 'new-form' });
  const kind = el('select');
  kind.append(
    el('option', { value: 'blank' }, 'Üres kampány'),
    el('option', { value: 'first' }, 'Első kaland (gyorstalpalóval)')
  );
  const title = el('input', { type: 'text', required: '' });
  title.value = 'Saját kampány';
  kind.addEventListener('change', () => {
    title.value = kind.value === 'first' ? 'Első kaland' : 'Saját kampány';
  });
  const error = el('p', { className: 'form-error', role: 'alert' });
  const submit = el('button', { type: 'submit', className: 'btn btn-brass' }, 'Létrehozás');
  form.append(makeField('Milyen projekt legyen?', kind), makeField('Cím', title), error, submit);
  const handle = ctx.sheet({ title: 'Új projekt', body: form });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    error.textContent = '';
    submit.disabled = true;
    try {
      await onCreate({ kind: kind.value, title: title.value.trim() || (kind.value === 'first' ? 'Első kaland' : 'Saját kampány') });
      handle.close();
    } catch (failure) {
      error.textContent = failure instanceof Error ? failure.message : 'A projekt nem hozható létre.';
      submit.disabled = false;
    }
  });
  return handle;
}
