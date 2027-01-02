import { el, button, makeField } from '../../dom.js';
import { fieldForm } from '../../forms/index.js';
import { refCandidates } from '../../forms/candidates.js';
import { follow } from '../story/jump.js';
import { isStructural, setKey } from './write.js';

export function createWriter(ctx, docId) {
  const { store } = ctx;
  const doc = () => store.doc(docId);
  const typed = (fn) => {
    const target = doc();
    if (!target) return;
    fn(target);
    store.markDirty(docId);
  };
  const change = (label, fn) => store.mutate(docId, label, fn).catch((error) => ctx.toast(error.message, 'err'));
  const edit = (type, label, before, after, apply) => {
    if (isStructural(type, before, after)) change(label, apply);
    else typed(apply);
  };
  const form = (fields, { target, label, after, scene = null, ignore = [] }) => {
    const current = () => target(doc()) ?? {};
    return fieldForm({
      fields,
      value: current(),
      ignore: [...ignore, ...Object.keys(current()).filter((key) => !fields.some((f) => f.name === key))],
      ctx,
      scene,
      onChange: (next, name) => {
        const spec = fields.find((f) => f.name === name);
        const value = next[name] === undefined && spec?.keepEmpty ? [] : next[name];
        const apply = (root) => setKey(target(root), name, value);
        edit(spec?.type, label, current()[name], value, apply);
        after?.(name);
      }
    });
  };
  return { doc, typed, change, edit, form, docId };
}

export function section(key, title, open, ...children) {
  const box = el('details', { className: 'story-section', 'data-key': key });
  box.open = open;
  box.append(el('summary', {}, title), ...children);
  return box;
}

export function readonly(label, value) {
  const row = el('div', { className: 'field' });
  row.append(el('span', { className: 'f-label' }, label), el('p', { className: 'story-readonly' }, value));
  return row;
}

export function confirmSheet(ctx, { title, lines = [], usages = [], confirmLabel = 'Törlés', onConfirm }) {
  const body = el('div', { className: 'confirm-sheet' });
  for (const line of lines) body.append(el('p', {}, line));
  let handle = null;
  if (usages.length) {
    const list = el('ul', { className: 'usage-list' });
    for (const usage of usages) {
      const item = el('li', {});
      item.append(button(usage.label, () => {
        handle.close();
        follow(ctx, usage);
      }, 'btn btn-sm btn-ghost usage-link'));
      list.append(item);
    }
    body.append(list);
  }
  const actions = el('div', { className: 'row-inline' });
  actions.append(
    button(confirmLabel, async () => {
      handle.close();
      try {
        await onConfirm();
      } catch (error) {
        ctx.toast(error.message, 'err');
      }
    }, 'btn btn-sm btn-danger'),
    button('Mégse', () => handle.close(), 'btn btn-sm')
  );
  body.append(actions);
  handle = ctx.sheet({ title, body });
}

export function nameSheet(ctx, { title, label, value = '', submit = 'Mentés', onSubmit }) {
  const form = el('form', { className: 'new-form' });
  const input = el('input', { type: 'text', required: '' });
  input.value = value;
  const error = el('p', { className: 'form-error', role: 'alert' });
  form.append(makeField(label, input), error, el('button', { type: 'submit', className: 'btn btn-brass' }, submit));
  const handle = ctx.sheet({ title, body: form });
  input.select();
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    error.textContent = '';
    try {
      await onSubmit(input.value.trim());
    } catch (failure) {
      error.textContent = failure.message;
      return;
    }
    handle.close();
  });
}

export function options(ctx, kind, scene = null) {
  const { store } = ctx;
  return refCandidates({ docs: store.docs(), scope: store.state.scope, reference: store.reference, kind, scene });
}

export function choice(label, entries, value, onPick, { empty = null, key = 'value', ids = true } = {}) {
  const select = el('select', { 'data-key': key, 'aria-label': label });
  if (empty !== null) select.append(el('option', { value: '' }, empty));
  for (const entry of entries) select.append(el('option', { value: entry.id }, !ids || entry.label === entry.id ? entry.label : `${entry.label} (${entry.id})`));
  if (value && !entries.some((e) => e.id === value)) select.append(el('option', { value }, `Nincs ilyen: ${value}`));
  select.value = value ?? '';
  select.addEventListener('change', () => onPick(select.value));
  return select;
}
