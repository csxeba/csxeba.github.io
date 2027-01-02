import { el, button, nextId } from '../../dom.js';
import { iconButton } from '../../forms/common.js';
import { choice } from './forms.js';

export function keyedMap({ value, label, addLabel, keys = null, nameOf = (key) => key, fresh, valueControl, onChange }) {
  let current = { ...(value ?? {}) };
  const root = el('div', { className: 'story-map', role: 'group', 'aria-label': label });
  const emit = (structural) => onChange({ ...current }, structural);
  const redraw = () => {
    root.replaceChildren();
    for (const key of Object.keys(current)) {
      const row = el('div', { className: 'story-map-row', 'data-key': key });
      const name = nameOf(key);
      const caption = el('span', { className: 'story-map-key' }, name);
      if (name !== key) caption.append(el('small', {}, ` ${key}`));
      const control = valueControl(current[key], (next, structural = false) => {
        current[key] = next;
        emit(structural);
      }, key, name);
      row.append(caption, control, iconButton('✕', `${name} törlése`, () => {
        delete current[key];
        emit(true);
        redraw();
      }, 'remove'));
      root.append(row);
    }
    const add = el('div', { className: 'story-map-add' });
    const insert = (key) => {
      if (!key || Object.hasOwn(current, key)) return;
      current[key] = fresh();
      emit(true);
      redraw();
      root.querySelector(`[data-key="${CSS.escape(key)}"] input, [data-key="${CSS.escape(key)}"] select, [data-key="${CSS.escape(key)}"] textarea`)?.focus();
    };
    if (keys) {
      const free = keys().filter((entry) => !Object.hasOwn(current, entry.id));
      if (free.length) add.append(choice(addLabel, free, '', insert, { empty: addLabel, key: 'add' }));
    } else {
      const input = el('input', { type: 'text', id: nextId('key'), placeholder: 'Új név', 'aria-label': `${label}: új név`, 'data-key': 'add' });
      input.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        insert(input.value.trim());
      });
      add.append(input, button(addLabel, () => insert(input.value.trim()), 'btn btn-sm'));
    }
    root.append(add);
  };
  redraw();
  return root;
}
