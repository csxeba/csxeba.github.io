import { el, button } from '../dom.js';
import { issueTarget } from '../scopes.js';

const LABELS = { error: 'Hiba', warning: 'Figyelmeztetés', info: 'Megjegyzés' };
const TONES = { error: 'is-error', warning: 'is-warn', info: 'is-info' };

export function render(container, ctx) {
  const { store } = ctx;

  function draw() {
    const { issues, broken, scope } = store.state;
    const bar = el('div', { className: 'pane-bar' });
    bar.append(el('h2', {}, `Ellenőrzés (${issues.length})`));
    const scroll = el('div', { className: 'pane-scroll' });
    for (const [id, message] of Object.entries(broken)) {
      const row = el('div', { className: 'issue-row is-error' });
      row.append(el('div', {}, `Hibás fájl, a lemezen lévő változatot nem írjuk felül: ${id} (${message})`));
      scroll.append(row);
    }
    if (!issues.length) {
      const row = el('div', { className: 'issue-row is-ok' });
      row.append(el('div', {}, scope ? 'Nincs ismert hiba ebben a hatókörben.' : 'Nincs kiválasztott hatókör.'));
      scroll.append(row);
    }
    for (const issue of issues) {
      const row = el('div', { className: `issue-row ${TONES[issue.severity] ?? ''}` });
      row.dataset.key = `${issue.code}:${issue.doc}:${(issue.path ?? []).join('/')}`;
      const text = el('div');
      const source = issue.doc ?? issue.scope ?? '';
      const path = issue.scope && source.startsWith(`${issue.scope}/`) ? source.slice(issue.scope.length + 1) : source;
      text.append(
        el('div', { className: 'list-item-title' }, issue.message),
        el('div', { className: 'list-item-meta' }, `${LABELS[issue.severity] ?? issue.severity} · ${path}`)
      );
      row.append(text);
      const target = issueTarget(issue, store.docs());
      if (target) {
        row.append(button('Ugrás →', () => ctx.navigate(target.view, target.selection, target.scope), 'btn btn-sm btn-ghost'));
      }
      scroll.append(row);
    }
    container.replaceChildren(bar, scroll);
  }

  draw();
  return store.subscribe((_state, reason) => {
    if (reason === 'issues' || reason === 'broken' || reason === 'remote') draw();
  });
}
