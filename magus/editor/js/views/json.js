import { el, button } from '../dom.js';
import { docsOfScope } from '../scopes.js';

export function render(container, ctx) {
  const { store, toast } = ctx;
  const { state } = store;
  const ids = docsOfScope(store.docIds(), state.scope);
  if (!ids.includes(state.selectedFileKey)) state.selectedFileKey = ids[0] ?? null;

  const split = el('div', { className: 'split-list' });
  const listPane = el('div', { className: 'pane pane-list' });
  const editPane = el('div', { className: 'pane' });
  const listBar = el('div', { className: 'pane-bar' });
  listBar.append(el('h2', {}, `Dokumentumok (${ids.length})`));
  const list = el('div', { className: 'pane-scroll flush' });
  listPane.append(listBar, list);

  const editBar = el('div', { className: 'pane-bar' });
  const title = el('h2');
  const area = el('textarea', { className: 'code-area', 'aria-label': 'Dokumentum tartalma (csak olvasható)' });
  area.readOnly = true;
  const copy = button('Másolás', async () => {
    try {
      await navigator.clipboard.writeText(area.value);
      toast('A tartalom a vágólapra került.', 'ok');
    } catch {
      area.select();
      toast('A másolás nem sikerült, jelöld ki és másold kézzel.', 'err');
    }
  }, 'btn btn-sm btn-ghost');
  editBar.append(title, copy);
  const wrap = el('div', { className: 'pane-scroll' });
  wrap.append(area);
  editPane.append(editBar, wrap);
  split.append(listPane, editPane);
  container.replaceChildren(split);

  function show() {
    const id = state.selectedFileKey;
    title.textContent = id ?? 'Nincs dokumentum';
    const doc = id ? store.doc(id) : null;
    area.value = typeof doc === 'string' ? doc : JSON.stringify(doc, null, 2);
    for (const item of list.children) item.classList.toggle('is-selected', item.dataset.doc === id);
  }

  for (const id of ids) {
    const item = button('', () => {
      state.selectedFileKey = id;
      store.select({ kind: 'document', id, doc: id, path: [] });
      show();
    }, 'list-item');
    item.dataset.doc = id;
    item.dataset.key = id;
    item.append(el('span', { className: 'list-item-title' }, id.slice(state.scope.length + 1)));
    list.append(item);
  }
  show();
}
