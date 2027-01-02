import { el } from '../dom.js';
import { helpButton, helpEntry } from '../help-content.js';
import { copy, isPlainObject, moveItem, same } from './values.js';
import { addableEffects, changeEffectOp, effectProblem, newEffect } from './effect-model.js';
import { campaignEnabled } from './candidates.js';
import { addButton, focusKeyed, iconButton, note, rawValue } from './common.js';
import { fieldForm } from './field-form.js';

export function effectListEditor({ value, onChange, ctx, scene = null }) {
  if (value !== undefined && value !== null && !Array.isArray(value)) return rawValue(value);
  const reference = ctx.store.reference;
  const root = el('div', { className: 'f-effects' });
  let items = copy(value ?? []);
  let last = copy(items);

  const options = () => addableEffects(reference, {
    campaign: campaignEnabled(ctx.store.docs(), ctx.store.state.scope)
  });

  function emit() {
    if (same(items, last)) return;
    last = copy(items);
    onChange(items.length ? copy(items) : undefined);
  }

  function commit(next, ...focus) {
    items = next;
    emit();
    build();
    focusKeyed(root, ...focus);
  }

  function opSelect(effect, index) {
    const select = el('select', { className: 'f-type-select', 'aria-label': `${index + 1}. hatás fajtája` });
    const available = options();
    for (const option of available) select.append(el('option', { value: option.value }, option.label));
    if (!available.some((o) => o.value === effect.op)) {
      const label = reference.effects?.[effect.op]?.label ?? `Ismeretlen hatás: ${effect.op}`;
      select.append(el('option', { value: effect.op ?? '' }, label));
    }
    select.value = effect.op ?? '';
    select.dataset.key = 'type';
    select.addEventListener('change', () => {
      commit(items.map((e, i) => (i === index ? changeEffectOp(e, select.value, reference) : e)), [String(index), 'type']);
    });
    return select;
  }

  function card(effect, index) {
    const box = el('div', { className: 'f-effect' });
    box.dataset.key = String(index);
    const head = el('div', { className: 'f-head' });
    const tools = el('span', { className: 'f-tools' });
    const up = iconButton('↑', 'Feljebb', () => commit(moveItem(items, index, -1), [String(index - 1), 'up'], [String(index - 1), 'down']), 'up');
    const down = iconButton('↓', 'Lejjebb', () => commit(moveItem(items, index, 1), [String(index + 1), 'down'], [String(index + 1), 'up']), 'down');
    up.disabled = index === 0;
    down.disabled = index === items.length - 1;
    const remove = iconButton('✕', 'Hatás törlése', () => {
      commit(items.filter((_, i) => i !== index), [String(index), 'remove'], [String(index - 1), 'remove'], ['', 'add']);
    }, 'remove');
    tools.append(up, down, remove);
    if (!isPlainObject(effect)) {
      head.append(el('span', { className: 'f-title' }, 'Nem értelmezhető hatás'), tools);
      box.append(head, rawValue(effect));
      return box;
    }
    head.append(opSelect(effect, index));
    if (helpEntry(`effect:${effect.op}`)) head.append(helpButton(`effect:${effect.op}`));
    head.append(tools);
    const problem = note(null);
    problem.set(effectProblem(effect));
    const params = reference.effects?.[effect.op]?.params ?? [];
    box.append(head, fieldForm({
      fields: params,
      value: effect,
      ignore: ['op'],
      ctx,
      scene,
      onChange: (next) => {
        items[index] = next;
        problem.set(effectProblem(next));
        emit();
      }
    }), problem.node);
    return box;
  }

  function build() {
    root.replaceChildren(...items.map(card));
    const add = addButton('+ Hatás', () => {
      const first = options()[0]?.value;
      if (first) commit([...items, newEffect(first, reference)], [String(items.length), 'type']);
    });
    root.append(add);
  }

  build();
  return root;
}
