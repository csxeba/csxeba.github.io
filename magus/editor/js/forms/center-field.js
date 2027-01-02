import { el } from '../dom.js';
import { positionControl } from './inputs.js';

export function centerControl(spec, value, { onChange, ctx, scene, id }) {
  const nearest = value === 'nearest_hero';
  const box = el('div', { className: 'f-control' });
  const select = el('select', { id, 'data-key': spec.name ?? 'value' });
  for (const [key, label] of [['nearest_hero', 'A legközelebbi hőshöz'], ['cell', 'Megadott mező']]) {
    select.append(el('option', { value: key }, label));
  }
  select.value = nearest ? 'nearest_hero' : 'cell';
  const cellBox = el('div');
  const cell = positionControl(
    { label: spec.label, required: true },
    Array.isArray(value) ? value : [0, 0],
    { onChange, ctx, scene }
  );
  cellBox.append(cell);
  cellBox.hidden = nearest;
  select.addEventListener('change', () => {
    const isNearest = select.value === 'nearest_hero';
    cellBox.hidden = isNearest;
    onChange(isNearest ? 'nearest_hero' : Array.isArray(value) ? value : [0, 0]);
  });
  box.append(select, cellBox);
  return box;
}
