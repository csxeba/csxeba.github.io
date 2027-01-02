import { el, button } from '../dom.js';
import { authorName } from '../store.js';

export function render(container, ctx) {
  const { store, toast } = ctx;
  let request = 0;
  let disposed = false;

  const bar = el('div', { className: 'pane-bar' });
  const scroll = el('div', { className: 'pane-scroll' });
  const undo = button('Visszavonás', () => act(() => store.undo()), 'btn btn-sm btn-ghost');
  const redo = button('Újra', () => act(() => store.redo()), 'btn btn-sm btn-ghost');
  bar.append(el('h2', {}, 'Előzmények'), undo, redo);
  container.replaceChildren(bar, scroll);

  async function act(task) {
    try {
      await task();
    } catch (error) {
      toast(error.message, 'err');
    }
    load();
  }

  function row(entry) {
    const node = el('div', { className: `issue-row history-row${entry.undone ? ' is-undone' : ''}` });
    node.dataset.key = entry.group;
    const text = el('div');
    const time = entry.time ? new Date(entry.time * 1000).toLocaleTimeString('hu-HU') : '';
    text.append(
      el('div', { className: 'list-item-title' }, entry.label),
      el('div', { className: 'list-item-meta' }, `${authorName(entry.author)} · ${time} · ${(entry.docs ?? []).join(', ')}`)
    );
    node.append(text);
    if (entry.undone) node.append(el('span', { className: 'tag' }, 'visszavonva'));
    else node.append(button('Visszavonás', () => act(() => store.undo(entry.group)), 'btn btn-sm btn-ghost'));
    return node;
  }

  async function load() {
    const current = (request += 1);
    let entries;
    try {
      ({ entries } = await store.history());
    } catch (error) {
      if (current === request && !disposed) scroll.replaceChildren(el('p', { className: 'view-placeholder' }, error.message));
      return;
    }
    if (current !== request || disposed) return;
    scroll.replaceChildren(...(entries.length ? entries.map(row) : [el('p', { className: 'view-placeholder' }, 'Még nincs módosítás.')]));
  }

  load();
  const unsubscribe = store.subscribe((_state, reason) => {
    if (reason === 'transaction' || reason === 'remote' || reason === 'sync') load();
  });
  return () => {
    disposed = true;
    unsubscribe();
  };
}
