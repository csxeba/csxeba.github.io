import { button, el, makeField, nextId } from '../../dom.js';
import { fieldForm } from '../../forms/index.js';
import { issueTarget, slugify } from '../../scopes.js';
import { openPreview } from '../../preview.js';

const NPC_DOC = 'characters/npcs.json';

export function guarded(ctx, task) {
  return Promise.resolve().then(task).catch((error) => ctx.toast(error.message, 'err'));
}

export function formDialog(ctx, { title, fields, value = {}, submit, intro = null, onSubmit }) {
  let current = { ...value };
  const body = el('div', { className: 'map-dialog' });
  if (intro) body.append(el('p', {}, intro));
  const error = el('p', { className: 'map-error', role: 'alert', hidden: '' });
  const form = fieldForm({ fields, value: current, ctx, onChange: (next) => (current = next) });
  const row = el('div', { className: 'map-actions' });
  let sheet = null;
  const confirm = button(submit, async () => {
    const missing = fields.find((f) => f.required && (current[f.name] === undefined || current[f.name] === ''));
    if (missing) {
      error.hidden = false;
      error.textContent = `Töltsd ki: ${missing.label}.`;
      return;
    }
    confirm.disabled = true;
    try {
      await onSubmit(current);
      sheet.close();
    } catch (failure) {
      error.hidden = false;
      error.textContent = failure.message;
      confirm.disabled = false;
    }
  }, 'btn btn-primary');
  row.append(button('Mégse', () => sheet.close(), 'btn'), confirm);
  body.append(form, error, row);
  body.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target.matches('input:not([role="combobox"])')) {
      event.preventDefault();
      confirm.click();
    }
  });
  sheet = ctx.sheet({ title, body });
  return sheet;
}

export function confirmDialog(ctx, { title, lines, confirm, onConfirm }) {
  const body = el('div', { className: 'map-dialog' });
  const list = el('ul', { className: 'map-lines' });
  for (const line of lines) list.append(el('li', {}, line));
  const row = el('div', { className: 'map-actions' });
  let sheet = null;
  row.append(button('Mégse', () => sheet.close(), 'btn'), button(confirm, () => {
    sheet.close();
    guarded(ctx, onConfirm);
  }, 'btn btn-danger'));
  body.append(list, row);
  sheet = ctx.sheet({ title, body });
}

export function usagesDialog(ctx, { name, usages, onConfirm }) {
  const body = el('div', { className: 'map-dialog' });
  body.append(el('p', {}, `A(z) „${name}” elemre még hivatkoznak. Törlés után ezeket ki kell javítanod:`));
  const list = el('ul', { className: 'map-lines' });
  let sheet = null;
  for (const usage of usages) {
    const item = el('li');
    const target = issueTarget(usage, ctx.store.docs());
    item.append(target ? button(usage.label, () => {
      sheet.close();
      ctx.navigate(target.view, target.selection, target.scope);
    }, 'map-link') : el('span', {}, usage.label));
    list.append(item);
  }
  const row = el('div', { className: 'map-actions' });
  row.append(button('Mégse', () => sheet.close(), 'btn'), button('Törlés mégis', () => {
    sheet.close();
    guarded(ctx, onConfirm);
  }, 'btn btn-danger'));
  body.append(list, row);
  sheet = ctx.sheet({ title: 'Törlés', body });
}

export function sceneDialog(ctx, { scope, onCreated }) {
  formDialog(ctx, {
    title: 'Új jelenet',
    submit: 'Létrehozás',
    value: { width: 12, height: 10 },
    fields: [
      { name: 'name', label: 'Név', type: 'string', required: true },
      { name: 'id', label: 'Azonosító (üresen: a névből)', type: 'string' },
      { name: 'width', label: 'Szélesség', type: 'int', min: 4, max: 64, required: true },
      { name: 'height', label: 'Magasság', type: 'int', min: 4, max: 64, required: true }
    ],
    onSubmit: async (value) => {
      const id = value.id || slugify(value.name);
      await ctx.store.run('create_scene', { scope, id, name: value.name, width: value.width, height: value.height });
      onCreated(id);
    }
  });
}

export function idDialog(ctx, { title, label, value, submit, onSubmit }) {
  formDialog(ctx, {
    title,
    submit,
    value: { id: value },
    fields: [{ name: 'id', label, type: 'string', required: true }],
    onSubmit: (next) => onSubmit(next.id.trim())
  });
}

export function insertNpcDialog(ctx, { scope, taken, onInserted }) {
  const library = ctx.store.doc(NPC_DOC) ?? [];
  if (!library.length) {
    ctx.toast('A közös NPC-tár üres.', 'err');
    return;
  }
  const body = el('div', { className: 'map-dialog' });
  const select = el('select');
  for (const npc of library) select.append(el('option', { value: npc.id }, `${npc.name || npc.id} – ${npc.level ?? '?'}. szint`));
  const free = (id) => {
    const base = id.replace(/^npc_/, '');
    for (let n = 1; ; n += 1) {
      const next = n === 1 ? base : `${base}_${n}`;
      if (!taken.has(next)) return next;
    }
  };
  const input = el('input', { type: 'text', id: nextId('npc-id') });
  input.value = free(library[0].id);
  select.addEventListener('change', () => (input.value = free(select.value)));
  const error = el('p', { className: 'map-error', role: 'alert', hidden: '' });
  const row = el('div', { className: 'map-actions' });
  let sheet = null;
  const confirm = button('Beillesztés', async () => {
    confirm.disabled = true;
    try {
      const id = input.value.trim();
      await ctx.store.run('insert_npc', { scope, npc: select.value, id });
      sheet.close();
      onInserted(id);
    } catch (failure) {
      error.hidden = false;
      error.textContent = failure.message;
      confirm.disabled = false;
    }
  }, 'btn btn-primary');
  row.append(button('Mégse', () => sheet.close(), 'btn'), confirm);
  body.append(makeField('NPC a tárból', select), makeField('Azonosító a küldetésben', input), error, row);
  sheet = ctx.sheet({ title: 'NPC beillesztése a tárból', body });
}

export function previewFrom(ctx, { scope, sceneId }) {
  const nodes = (ctx.store.state.mission?.nodes ?? []).filter((node) => node.scene_id === sceneId);
  if (!nodes.length) {
    ctx.toast('Egyik csomópont sem ezt a jelenetet játssza. A Gráf nézetben kösd be.', 'err');
    return;
  }
  const start = (node) => guarded(ctx, () => openPreview(ctx, { scope, node: node.id }));
  if (nodes.length === 1) {
    start(nodes[0]);
    return;
  }
  const body = el('div', { className: 'map-dialog' });
  body.append(el('p', {}, 'Több csomópont is ezt a jelenetet használja. Honnan indulj?'));
  let sheet = null;
  for (const node of nodes) {
    body.append(button(`${node.title || node.id} (${node.id})`, () => {
      sheet.close();
      start(node);
    }, 'btn map-choice'));
  }
  sheet = ctx.sheet({ title: 'Próbajáték innen', body });
}
