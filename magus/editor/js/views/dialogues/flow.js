import { el, button } from '../../dom.js';
import { readingOrder, reachable, targetsOf } from './model.js';
import { excerpt, tag } from './context.js';

export function flowList({ dialogue, selected, onSelect, onJump }) {
  const root = el('div', { className: 'dlg-flow' });
  const nodes = dialogue.nodes ?? {};
  const live = reachable(dialogue);
  for (const id of readingOrder(dialogue)) {
    const node = nodes[id];
    const card = el('article', { className: `dlg-card${selected === id ? ' is-selected' : ''}`, 'data-key': id });
    card.tabIndex = 0;
    const head = el('div', { className: 'dlg-card-head' });
    head.append(el('code', { className: 'dlg-card-id' }, id));
    if (dialogue.start === id) head.append(tag('KEZDŐ', 'tag-brass'));
    if (!live.has(id)) head.append(tag('Nem érhető el', 'tag-enemy'));
    card.append(head);
    card.append(el('div', { className: 'dlg-card-speaker' }, `${node.speaker_name || node.speaker}`));
    card.append(el('p', { className: 'dlg-card-text' }, excerpt(node.text) || '— nincs szöveg —'));
    const exits = el('ul', { className: 'dlg-exits' });
    const choices = Array.isArray(node.choices) ? node.choices : [];
    if (typeof node.next === 'string') {
      exits.append(exitRow('Tovább', node.next, `${id}:next`, nodes, onJump));
    }
    choices.forEach((choice, index) => {
      const label = `${choice.label}${choice.once === true ? ' (csak egyszer)' : ''}`;
      if (typeof choice.next === 'string') {
        exits.append(exitRow(label, choice.next, `${id}:${index}`, nodes, onJump));
      } else if (typeof choice.result === 'string' && choice.result) {
        exits.append(el('li', { className: 'dlg-exit' }, `${label} → eredmény: ${choice.result}`));
      } else {
        exits.append(el('li', { className: 'dlg-exit is-bad' }, `${label} → nincs cél`));
      }
    });
    if (!targetsOf(node).length && !choices.length) exits.append(el('li', { className: 'dlg-exit is-bad' }, 'Nincs kilépés.'));
    card.append(exits);
    card.addEventListener('click', (event) => {
      if (event.target.closest('button')) return;
      onSelect(id);
    });
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.target === card) onSelect(id);
    });
    root.append(card);
  }
  if (!Object.keys(nodes).length) root.append(el('p', { className: 'view-placeholder' }, 'Ebben a párbeszédben még nincs csomópont. Az „Új csomópont” gombbal kezdd.'));
  return root;
}

function exitRow(label, target, key, nodes, onJump) {
  const row = el('li', { className: 'dlg-exit', 'data-key': key });
  row.append(el('span', { className: 'dlg-exit-label' }, `${label} →`));
  if (Object.hasOwn(nodes, target)) {
    row.append(button(target, () => onJump(target), 'btn btn-sm btn-ghost dlg-jump'));
  } else {
    row.classList.add('is-bad');
    row.append(el('span', { className: 'tag tag-enemy' }, `Hiányzó cél: ${target}`));
  }
  return row;
}
