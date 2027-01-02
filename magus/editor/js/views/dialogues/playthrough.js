import { el, button } from '../../dom.js';
import { playStep } from './model.js';
import { tag } from './context.js';

export function playPanel({ dialogue, mem, api, namer }) {
  const root = el('section', { className: 'dlg-play' });
  root.append(el('h3', { className: 'dlg-subhead' }, 'Végigjátszás'));
  root.append(el('p', { className: 'f-help' }, 'Próba: a feltételeket nem ellenőrzi, a hatásokat nem futtatja.'));
  if (!mem.play || mem.play.dialogueId !== dialogue.id || !Object.hasOwn(dialogue.nodes, mem.play.current)) {
    mem.play = { dialogueId: dialogue.id, current: dialogue.start, trail: [], ended: null };
  }
  const play = mem.play;
  const restart = () => {
    mem.play = { dialogueId: dialogue.id, current: dialogue.start, trail: [], ended: null };
    api.draw();
  };
  const controls = el('div', { className: 'row-inline' });
  controls.append(
    button('Újrakezdés', restart, 'btn btn-sm btn-ghost'),
    button('Vissza', () => {
      const previous = play.trail.pop();
      if (previous === undefined) return;
      play.current = previous;
      play.ended = null;
      api.draw();
    }, 'btn btn-sm btn-ghost')
  );
  root.append(controls);

  if (play.ended !== null) {
    root.append(el('p', { className: 'dlg-play-end' }, `Vége. Eredmény: ${play.ended}`));
    return root;
  }
  const step = playStep(dialogue, play.current, namer);
  if (step.missing) {
    root.append(el('p', { className: 'dlg-problem' }, `Hiányzó csomópont: ${step.missing}`));
    return root;
  }
  root.append(el('p', { className: 'dlg-play-speaker' }, step.node.speakerName || step.node.speaker));
  root.append(el('p', { className: 'dlg-play-text' }, step.node.text || '— nincs szöveg —'));
  if (!step.options.length) {
    root.append(el('p', { className: 'dlg-problem' }, 'Ebből a csomópontból nincs kilépés.'));
    return root;
  }
  const list = el('div', { className: 'dlg-play-options' });
  for (const option of step.options) {
    const row = el('div', { className: 'dlg-play-option' });
    const choose = button(option.label || '—', () => {
      if (option.result !== null) {
        play.ended = option.result;
      } else if (option.next !== null && !option.dangling) {
        play.trail.push(play.current);
        play.current = option.next;
      } else {
        return;
      }
      api.draw();
    }, 'btn btn-sm');
    choose.disabled = option.result === null && (option.next === null || option.dangling);
    row.append(choose);
    if (option.once) row.append(tag('csak egyszer', 'tag-brass'));
    if (option.condition) row.append(el('span', { className: 'f-help' }, `Feltétel: ${option.condition}`));
    if (option.effects) row.append(el('span', { className: 'f-help' }, `${option.effects} hatás (nem fut le)`));
    if (option.result !== null) row.append(tag(`eredmény: ${option.result}`, 'tag-brass'));
    if (option.dangling) row.append(tag(`Hiányzó cél: ${option.next}`, 'tag-enemy'));
    list.append(row);
  }
  root.append(list);
  return root;
}
