import { el, button, makeField } from '../../dom.js';
import { fieldControl } from '../../forms/field-form.js';
import { refPicker } from '../../forms/ref-picker.js';
import { focusKeyed } from '../../forms/common.js';
import { TRANSITION_FIELDS } from './fields.js';
import { joinTrigger, splitTrigger, transitionIds } from './model.js';
import { choice, confirmSheet, options } from './forms.js';
import { list, removeById } from '../../scopes.js';

const nodeById = (mission, id) => list(mission?.nodes).find((n) => n.id === id);
const find = (mission, nodeId, id) => list(nodeById(mission, nodeId)?.transitions).find((t) => t.id === id);

function interactOptions(ctx, scene) {
  return ['interactable', 'npc', 'door'].flatMap((kind) => options(ctx, kind, scene).filter((o) => o.scene === scene));
}

function triggerEditor(env, node, transition) {
  const { ctx, writer, redraw } = env;
  const { reference } = ctx.store;
  const box = el('div', { className: 'graph-trigger', 'data-key': 'trigger' });
  const { prefix, value } = splitTrigger(transition.trigger, reference);
  const set = (next) => writer.change('Kiváltó módosítása', (mission) => {
    find(mission, node.id, transition.id).trigger = next;
  });
  const kinds = (reference.triggers ?? []).map((t) => ({ id: t.prefix, label: t.label }));
  const select = el('select', { 'data-key': 'trigger-kind' });
  for (const entry of kinds) select.append(el('option', { value: entry.id }, entry.label));
  if (prefix === null) select.append(el('option', { value: '' }, value ? `Ismeretlen: ${value}` : '— válassz —'));
  select.value = prefix ?? '';
  select.addEventListener('change', () => {
    if (!select.value) return;
    set(joinTrigger(select.value, ''));
    redraw();
    focusKeyed(env.host, ['trigger', 'trigger-kind']);
  });
  box.append(makeField('Kiváltó', select));
  const onValue = (next) => set(joinTrigger(prefix, next ?? ''));
  if (prefix === 'exit:') {
    box.append(makeField('Kijárat', refPicker({ kind: 'exit', value: value || undefined, ctx, scene: node.scene_id, onChange: onValue, key: 'trigger-target' })));
  } else if (prefix === 'dialogue:') {
    box.append(makeField('Párbeszéd-eredmény', refPicker({ kind: 'dialogue_result', value: value || undefined, ctx, onChange: onValue, key: 'trigger-target' })));
  } else if (prefix === 'interact:') {
    box.append(makeField('Mivel', choice('Mivel', interactOptions(ctx, node.scene_id), value, onValue, { empty: '— válassz —', key: 'trigger-target' })));
    if (!node.scene_id) box.append(el('p', { className: 'f-note' }, 'A csomópontnak nincs jelenete.'));
  }
  return box;
}

export function transitionPanel(env) {
  const { ctx, writer, nodeId, transitionId, redraw, select } = env;
  const mission = writer.doc();
  const node = nodeById(mission, nodeId);
  const transition = find(mission, nodeId, transitionId);
  const body = el('div', { className: 'graph-panel', 'data-key': `transition:${nodeId}:${transitionId}` });
  if (!transition) {
    body.append(el('p', { className: 'view-placeholder' }, 'Kattints egy nyílra a gráfban, vagy válassz átmenetet a csomópontnál.'));
    return body;
  }
  const at = (root) => find(root, nodeId, transitionId);

  const head = el('div', { className: 'row-inline graph-actions' });
  head.append(button('← Csomópont', () => select({ tab: 'node', node: nodeId }), 'btn btn-sm btn-ghost'));
  head.append(button('Törlés', () => confirmSheet(ctx, {
    title: 'Átmenet törlése',
    lines: [`„${transition.label || transition.id}” törlődik.`],
    onConfirm: async () => {
      if (!at(writer.doc())) {
        ctx.toast('Ezt közben más már törölte.', 'err');
        return;
      }
      writer.change('Átmenet törlése', (root) => {
        removeById(list(nodeById(root, nodeId)?.transitions), transitionId);
      });
      select({ tab: 'node', node: nodeId });
    }
  }), 'btn btn-sm btn-danger'));
  body.append(head);

  const nodes = list(mission?.nodes).map((n) => ({ id: n.id, label: n.title || n.id }));
  body.append(el('p', { className: 'graph-route' }, `${node.title} → ${nodeById(mission, transition.to)?.title ?? transition.to}`));

  const idInput = el('input', { type: 'text', 'data-key': 'id' });
  idInput.value = transition.id;
  idInput.addEventListener('change', () => {
    const next = idInput.value.trim();
    if (!next || next === transitionId) {
      idInput.value = transitionId;
      return;
    }
    if (transitionIds(writer.doc()).includes(next)) {
      ctx.toast(`Már van ilyen átmenet: ${next}`, 'err');
      idInput.value = transitionId;
      return;
    }
    writer.change('Átmenet azonosítója', (root) => {
      at(root).id = next;
    });
    select({ tab: 'transition', node: nodeId, transition: next });
  });
  body.append(makeField('Azonosító', idInput));
  body.append(writer.form(TRANSITION_FIELDS, {
    target: at,
    label: 'Átmenet módosítása',
    scene: node.scene_id ?? null,
    ignore: ['id', 'trigger', 'to', 'entry_point', 'when', 'effects']
  }));

  body.append(triggerEditor(env, node, transition));
  const target = choice('Cél csomópont', nodes, transition.to, (to) => {
    writer.change('Átmenet célja', (root) => {
      at(root).to = to;
    });
    redraw();
    focusKeyed(env.host, ['to', 'to']);
  }, { key: 'to' });
  const targetRow = el('div', { 'data-key': 'to' });
  targetRow.append(makeField('Cél', target));
  body.append(targetRow);

  const targetScene = nodeById(mission, transition.to)?.scene_id;
  const entry = choice('Belépési pont', options(ctx, 'entry_point', targetScene).filter((o) => o.scene === targetScene), transition.entry_point, (next) => {
    writer.change('Belépési pont', (root) => {
      if (next) at(root).entry_point = next;
      else delete at(root).entry_point;
    });
  }, { empty: 'alapértelmezett', key: 'entry' });
  const entryRow = el('div', { 'data-key': 'entry_point' });
  entryRow.append(makeField('Belépési pont a célban', entry));
  body.append(entryRow);

  for (const spec of [
    { name: 'when', type: 'condition', label: 'Csak akkor, ha', required: false },
    { name: 'effects', type: 'effects', label: 'Hatások az átmenetkor', required: false }
  ]) {
    const control = fieldControl(spec, transition[spec.name], {
      ctx,
      scene: node.scene_id ?? null,
      onChange: (next) => {
        const apply = (root) => {
          if (next === undefined) delete at(root)[spec.name];
          else at(root)[spec.name] = next;
        };
        writer.edit(spec.type, spec.label, at(writer.doc())?.[spec.name], next, apply);
      }
    });
    const box = el('div', { 'data-key': spec.name });
    box.append(el('p', { className: 'f-section-title' }, spec.label), control);
    body.append(box);
  }
  return body;
}
