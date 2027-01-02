import { el, button, lockBroken, placeholder } from '../dom.js';
import { createOutline } from './story/outline-view.js';
import { createFlow } from './story/flow-view.js';
import { createNarrative } from './story/narrative-view.js';

const memory = new Map();

const TABS = [['outline', 'Áttekintés'], ['flow', 'Jelzőtérkép'], ['narrative', 'Elbeszélés']];

export function render(container, ctx) {
  const { store } = ctx;
  const { state } = store;
  const scope = state.scope;
  container.replaceChildren();
  if (!scope || state.kind === 'characters') {
    container.append(placeholder('Válassz kampányt vagy küldetést.'));
    return undefined;
  }
  if (!memory.has(scope)) memory.set(scope, { tab: 'outline', filter: { kind: '', problem: false, query: '' } });
  const view = memory.get(scope);
  const pane = el('div', { className: 'pane story-view' });
  const bar = el('div', { className: 'pane-bar', role: 'group', 'aria-label': 'Történet részei' });
  const tabRow = el('div', { className: 'row-inline' });
  const body = el('div', { className: 'story-body' });
  let destroy = null;
  const show = () => {
    destroy?.();
    for (const node of tabRow.children) {
      const active = node.dataset.key === view.tab;
      node.classList.toggle('btn-brass', active);
      node.classList.toggle('btn-ghost', !active);
      node.setAttribute('aria-pressed', String(active));
    }
    const make = view.tab === 'flow' ? createFlow : view.tab === 'narrative' ? createNarrative : createOutline;
    body.replaceChildren();
    destroy = make(body, ctx, { scope, view }) ?? null;
  };
  for (const [key, label] of TABS) {
    const node = button(label, () => {
      view.tab = key;
      show();
    }, 'btn btn-sm');
    node.dataset.key = key;
    tabRow.append(node);
  }
  bar.append(el('h2', {}, 'Történet'), tabRow);
  pane.append(bar, body);
  container.append(pane);
  show();
  const banner = lockBroken(store, `${scope}/${state.kind === 'campaign' ? 'campaign' : 'mission'}.json`, pane);
  if (banner) container.prepend(banner);
  return () => destroy?.();
}
