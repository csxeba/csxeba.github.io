import { el, button } from '../../dom.js';
import { follow } from './jump.js';
import { outline } from './outline.js';

const OPEN_DEPTH = 2;

export function createOutline(body, ctx, { scope }) {
  const { store } = ctx;
  const holder = el('div', { className: 'pane-scroll' });
  body.append(holder);
  const node = (entry, depth) => {
    const jump = entry.jump
      ? button(entry.text, (event) => {
        event.preventDefault();
        follow(ctx, entry.jump);
      }, 'story-link')
      : el('span', {}, entry.text);
    if (entry.jump) jump.title = 'Ugrás ide';
    if (!entry.children.length && !entry.note) {
      const leaf = el('li', { className: 'story-leaf', 'data-key': entry.key });
      leaf.append(jump);
      return leaf;
    }
    const item = el('li', {});
    const details = el('details', { 'data-key': entry.key });
    details.open = depth < OPEN_DEPTH;
    const summary = el('summary', {});
    summary.append(jump);
    const children = el('ul', { className: 'story-tree' });
    for (const child of entry.children) children.append(node(child, depth + 1));
    details.append(summary, children);
    if (entry.note) details.append(el('p', { className: 'story-note' }, entry.note));
    item.append(details);
    return item;
  };
  try {
    const tree = el('ul', { className: 'story-tree story-root' });
    tree.append(node(outline(store.docs(), store.reference, scope), 0));
    const actions = el('div', { className: 'row-inline' });
    const all = (open) => () => holder.querySelectorAll('details').forEach((d) => {
      d.open = open;
    });
    actions.append(button('Mind kinyitása', all(true)), button('Mind becsukása', all(false)));
    holder.append(actions, tree);
  } catch (error) {
    console.error(error);
    holder.append(el('p', { className: 'view-placeholder' }, `Az áttekintés nem állítható össze: ${error.message}`));
  }
}
