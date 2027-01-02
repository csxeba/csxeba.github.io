import { el, button } from '../../dom.js';
import { fieldControl } from '../../forms/field-form.js';
import { focusKeyed } from '../../forms/common.js';
import { openPreview } from '../../preview.js';
import { BRIEFING_FIELDS, DEBRIEF_FIELDS, NODE_FIELDS, NODE_ON_ENTER } from './fields.js';
import { duplicatedNode, incoming, newBriefing, newDebrief, newTransition } from './model.js';
import { choice, confirmSheet, nameSheet, options, section } from './forms.js';
import { keyedMap } from './map-control.js';
import { list } from '../../scopes.js';

const nodeById = (mission, id) => list(mission?.nodes).find((n) => n.id === id);

export function canPreview(node) {
  return node?.type !== 'briefing';
}

export function nodePanel(env) {
  const { ctx, writer, scope, nodeId, redraw, select } = env;
  const { store } = ctx;
  const node = nodeById(writer.doc(), nodeId);
  const body = el('div', { className: 'graph-panel', 'data-key': `node:${nodeId}` });
  if (!node) {
    body.append(el('p', { className: 'view-placeholder' }, 'Válassz ki egy csomópontot a gráfból, vagy vegyél fel egy újat.'));
    return body;
  }
  const at = (root) => nodeById(root, nodeId);

  const head = el('div', { className: 'row-inline graph-actions' });
  head.append(el('span', { className: 'tag tag-brass' }, node.id));
  head.append(button('Átnevezés', () => nameSheet(ctx, {
    title: 'Csomópont átnevezése', label: 'Új azonosító', value: node.id,
    onSubmit: async (next) => {
      await store.run('rename', { scope, kind: 'node', old: nodeId, new: next });
      select({ tab: 'node', node: next });
    }
  }), 'btn btn-sm'));
  head.append(button('Másolat', () => {
    const copy = duplicatedNode(writer.doc(), nodeId);
    if (!copy) return;
    writer.change('Csomópont másolása', (mission) => {
      const nodes = list(mission.nodes);
      mission.nodes = nodes;
      const at = nodes.findIndex((n) => n.id === nodeId);
      if (at < 0) nodes.push(copy);
      else nodes.splice(at + 1, 0, copy);
    });
    select({ tab: 'node', node: copy.id });
  }, 'btn btn-sm'));
  head.append(button('Törlés', () => removeNode(env, node), 'btn btn-sm btn-danger'));
  body.append(head);

  const links = el('div', { className: 'row-inline graph-actions' });
  const isStart = writer.doc().start_node === nodeId;
  if (isStart) links.append(el('span', { className: 'tag' }, 'Kezdő csomópont'));
  else links.append(button('Legyen ez a kezdet', () => {
    writer.change('Kezdő csomópont', (mission) => {
      mission.start_node = nodeId;
    });
    redraw();
  }, 'btn btn-sm'));
  if (node.scene_id) {
    links.append(button('Pálya megnyitása →', () => ctx.navigate('map', { kind: 'scene', id: node.scene_id, doc: null, path: [] }), 'btn btn-sm btn-ghost'));
  }
  if (node.dialogue_id) {
    links.append(button('Párbeszéd megnyitása →', () => ctx.navigate('dialogues', { kind: 'dialogue', id: node.dialogue_id, doc: null, path: [] }), 'btn btn-sm btn-ghost'));
  }
  if (canPreview(node)) {
    const previewButton = button('Próbajáték innen', () => openPreview(ctx, { scope, node: nodeId }), 'btn btn-sm btn-ghost');
    previewButton.dataset.key = 'preview-from-node';
    links.append(previewButton);
  }
  body.append(links);

  const relevant = NODE_FIELDS.filter((f) => {
    if (f.name === 'dialogue_id') return node.type === 'dialogue' || node.dialogue_id !== undefined;
    if (f.name === 'encounter_id') return node.type === 'combat' || node.encounter_id !== undefined;
    return true;
  });
  body.append(writer.form(relevant, {
    target: at,
    label: 'Csomópont módosítása',
    ignore: ['id', 'transitions', 'on_enter', 'entry_point_by_var', 'briefing', 'debrief'],
    after: (name) => {
      if (name !== 'type' && name !== 'scene_id' && name !== 'dialogue_id') return;
      redraw();
      focusKeyed(env.host, [name, name === 'type' ? 'type' : 'value']);
    }
  }));

  body.append(transitionList(env, node));
  if (node.type === 'briefing' || node.briefing) body.append(block(env, node, 'briefing', 'Eligazítás', BRIEFING_FIELDS, newBriefing));
  if (node.type === 'debrief' || node.debrief) body.append(debriefBlock(env, node));
  body.append(entryByVar(env, node));
  const effects = fieldControl(NODE_ON_ENTER, node.on_enter, {
    ctx,
    scene: node.scene_id ?? null,
    onChange: (next) => {
      writer.edit('effects', 'Belépési hatások', at(writer.doc()).on_enter, next, (mission) => {
        if (next === undefined) delete at(mission).on_enter;
        else at(mission).on_enter = next;
      });
    }
  });
  body.append(section('on-enter', NODE_ON_ENTER.label, Boolean(node.on_enter?.length), el('p', { className: 'f-help' }, NODE_ON_ENTER.help), effects));
  return body;
}

function block(env, node, key, title, fields, fresh) {
  const { writer, nodeId, redraw } = env;
  if (!node[key]) {
    return section(key, title, true, el('p', { className: 'f-help' }, `Ennek a csomópontnak még nincs ${title.toLowerCase()} része.`), button(`+ ${title}`, () => {
      writer.change(`${title} hozzáadása`, (mission) => {
        nodeById(mission, nodeId)[key] = fresh(nodeId);
      });
      redraw();
    }, 'btn btn-sm'));
  }
  const form = writer.form(fields, { target: (root) => nodeById(root, nodeId)?.[key], label: `${title} módosítása`, ignore: ['route_epilogues'] });
  const box = section(key, title, true, form);
  if (node.type !== key) {
    box.append(button(`${title} eltávolítása`, () => {
      writer.change(`${title} eltávolítása`, (mission) => {
        delete nodeById(mission, nodeId)[key];
      });
      redraw();
    }, 'btn btn-sm btn-danger'));
  }
  return box;
}

function debriefBlock(env, node) {
  const { ctx, writer, nodeId } = env;
  const box = block(env, node, 'debrief', 'Lezárás', DEBRIEF_FIELDS, newDebrief);
  if (!node.debrief) return box;
  const control = keyedMap({
    value: node.debrief.route_epilogues,
    label: 'Útvonal szerinti epilógusok',
    addLabel: '+ Útvonal',
    fresh: () => '',
    valueControl: (value, set, key) => fieldControl({ name: key, type: 'text', label: key, required: true }, value, { ctx, onChange: (next) => set(next ?? '') }),
    onChange: (next, structural) => {
      const apply = (mission) => {
        const debrief = nodeById(mission, nodeId).debrief;
        if (Object.keys(next).length) debrief.route_epilogues = next;
        else delete debrief.route_epilogues;
      };
      if (structural) writer.change('Útvonal epilógus', apply);
      else writer.typed(apply);
    }
  });
  box.append(el('p', { className: 'f-section-title' }, 'Útvonal szerinti epilógusok'), control);
  return box;
}

function entryByVar(env, node) {
  const { ctx, writer, nodeId, redraw } = env;
  const current = node.entry_point_by_var;
  if (!current) {
    return section('entry-var', 'Belépési pont változó szerint', false,
      el('p', { className: 'f-help' }, 'Egy változó értéke alapján más belépési pontról indulhat a jelenet.'),
      button('+ Bekapcsolás', () => {
        writer.change('Belépési pont változó szerint', (mission) => {
          nodeById(mission, nodeId).entry_point_by_var = { var: 'route', mapping: {} };
        });
        redraw();
      }, 'btn btn-sm'));
  }
  const variable = fieldControl({ name: 'var', type: 'ref', ref: 'var', label: 'Változó', required: true, allowNew: true }, current.var, {
    ctx,
    onChange: (next) => writer.edit('string', 'Belépési változó', current.var, next ?? '', (mission) => {
      nodeById(mission, nodeId).entry_point_by_var.var = next ?? '';
    })
  });
  const mapping = keyedMap({
    value: current.mapping,
    label: 'Érték és belépési pont',
    addLabel: '+ Érték',
    fresh: () => options(ctx, 'entry_point', node.scene_id)[0]?.id ?? '',
    valueControl: (value, set) => choice('Belépési pont', options(ctx, 'entry_point', node.scene_id), value, (next) => set(next, true), { empty: '—' }),
    onChange: (next) => writer.change('Belépési pontok', (mission) => {
      nodeById(mission, nodeId).entry_point_by_var.mapping = next;
    })
  });
  return section('entry-var', 'Belépési pont változó szerint', true, variable, mapping, button('Kikapcsolás', () => {
    writer.change('Belépési pont változó kikapcsolása', (mission) => {
      delete nodeById(mission, nodeId).entry_point_by_var;
    });
    redraw();
  }, 'btn btn-sm btn-danger'));
}

export function move(writer, nodeId, transitionId, delta) {
  writer.change('Átmenetek sorrendje', (mission) => {
    const transitions = list(nodeById(mission, nodeId)?.transitions);
    const index = transitions.findIndex((transition) => transition.id === transitionId);
    if (index < 0) return;
    const next = index + delta;
    if (next < 0 || next >= transitions.length) return;
    const [item] = transitions.splice(index, 1);
    transitions.splice(next, 0, item);
  });
}

export function connect(env, from, to) {
  const { ctx, writer, select } = env;
  const mission = writer.doc();
  const node = nodeById(mission, from);
  if (!node || !nodeById(mission, to)) {
    ctx.toast('A csomópontot közben más törölte.', 'err');
    return;
  }
  const scene = node.scene_id ? ctx.store.state.scenes[node.scene_id] : null;
  const dialogue = node.dialogue_id ? ctx.store.state.dialoguesDoc.dialogues?.[node.dialogue_id] : null;
  const transition = newTransition(mission, { node, scene, dialogue }, to);
  writer.change('Új átmenet', (root) => {
    const target = nodeById(root, from);
    const transitions = list(target.transitions);
    target.transitions = transitions;
    transitions.push(transition);
  });
  select({ tab: 'transition', node: from, transition: transition.id });
}

function transitionList(env, node) {
  const { writer, nodeId, redraw, select, describe } = env;
  const box = el('div', { className: 'graph-transitions' });
  const transitions = list(node.transitions);
  box.append(el('p', { className: 'f-section-title' }, `Átmenetek (${transitions.length}) – a sorrend a fontosság`));
  transitions.forEach((transition, i) => {
    const row = el('div', { className: 'graph-transition-row', 'data-key': transition.id });
    const open = button('', () => select({ tab: 'transition', node: nodeId, transition: transition.id }), 'btn btn-sm graph-transition-open');
    open.append(el('strong', {}, transition.label || transition.id), el('span', {}, describe(node, transition)));
    const up = button('↑', () => {
      move(writer, nodeId, transition.id, -1);
      redraw();
    }, 'btn-icon');
    up.setAttribute('aria-label', 'Előrébb');
    up.disabled = i === 0;
    const down = button('↓', () => {
      move(writer, nodeId, transition.id, 1);
      redraw();
    }, 'btn-icon');
    down.setAttribute('aria-label', 'Hátrébb');
    down.disabled = i === transitions.length - 1;
    row.append(open, up, down);
    box.append(row);
  });
  const others = list(writer.doc().nodes).map((n) => ({ id: n.id, label: n.title || n.id }));
  box.append(choice('Új átmenet célja', others, '', (to) => to && connect(env, nodeId, to), { empty: '+ Átmenet ide…', key: 'add-transition' }));
  return box;
}

function removeNode(env, node) {
  const { ctx, writer, scope, select } = env;
  const mission = writer.doc();
  if (mission.start_node === node.id) {
    ctx.toast('A kezdő csomópont nem törölhető; előbb jelölj ki másikat.', 'err');
    return;
  }
  if (mission.nodes.length <= 2) {
    ctx.toast('A küldetésnek legalább két csomópontja kell legyen.', 'err');
    return;
  }
  const uses = incoming(mission, node.id);
  confirmSheet(ctx, {
    title: `„${node.title}” törlése`,
    lines: [uses.length ? 'Ezek az átmenetek is törlődnek:' : 'Erre a csomópontra semmi sem hivatkozik.'],
    usages: uses.map(({ node: from, transition }) => ({
      label: `${from.title} → ${transition.label || transition.id}`,
      doc: writer.docId,
      path: ['nodes', `#${from.id}`, 'transitions', `#${transition.id}`]
    })),
    onConfirm: async () => {
      if (!nodeById(writer.doc(), node.id)) {
        ctx.toast('Ezt közben más már törölte.', 'err');
        return;
      }
      await ctx.store.run('delete', { scope, kind: 'node', id: node.id, confirm: true });
      select({ tab: 'node', node: writer.doc().start_node });
    }
  });
}
