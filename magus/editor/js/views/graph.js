import { el, button, lockBroken, makeField, placeholder } from '../dom.js';
import { focusPath } from '../forms/common.js';
import { list } from '../scopes.js';
import { createNamer, triggerText, whenText } from '../story-text.js';
import { computeLayout } from './graph/layout.js';
import { drawCanvas } from './graph/canvas.js';
import { nodePanel, connect } from './graph/node-panel.js';
import { transitionPanel } from './graph/transition-panel.js';
import { missionPanel } from './graph/mission-panel.js';
import { newNode } from './graph/model.js';
import { createWriter } from './graph/forms.js';

export { computeLayout };

const memory = new Map();
let seen = null;
let live = null;

const TABS = [['node', 'Csomópont'], ['transition', 'Átmenet'], ['mission', 'Küldetés adatai']];

function viewOf(scope) {
  if (!memory.has(scope)) memory.set(scope, { tab: 'node', transition: null, showAux: true });
  return memory.get(scope);
}

export function render(container, ctx) {
  const { store } = ctx;
  const { state } = store;
  container.replaceChildren();
  if (!state.mission) {
    container.append(placeholder('Ebben a hatókörben nincs küldetés.'));
    return undefined;
  }
  const scope = state.scope;
  const view = viewOf(scope);
  const writer = createWriter(ctx, `${scope}/mission.json`);
  const jump = state.selection !== seen ? state.selection : null;
  seen = state.selection;
  if (jump?.kind === 'node') view.tab = 'node';
  if (jump?.kind === 'transition') {
    view.tab = 'transition';
    view.transition = jump.id;
    state.selectedNodeId = jump.node ?? state.selectedNodeId;
  }
  if (jump?.kind === 'mission') view.tab = 'mission';

  const split = el('div', { className: 'split-2 graph-view' });
  const left = el('div', { className: 'pane' });
  const right = el('div', { className: 'pane pane-inspector' });
  const bar = el('div', { className: 'pane-bar' });
  bar.append(el('h2', {}, 'Küldetés gráfja'));
  const controls = el('div', { className: 'row-inline' });
  const aux = el('input', { type: 'checkbox' });
  aux.checked = view.showAux;
  const auxLabel = el('label', { className: 'check-row' });
  auxLabel.append(aux, document.createTextNode('Vereség és visszavonulás'));
  controls.append(auxLabel, button('+ Új csomópont', addNode, 'btn btn-sm btn-primary'));
  bar.append(controls);
  const wrap = el('div', { className: 'graph-canvas-wrap' });
  left.append(bar, wrap, el('p', { className: 'graph-hint' }, 'Új átmenet: húzd a csomópont jobb oldali pöttyét egy másik csomópontra.'));

  const tabs = el('div', { className: 'pane-bar', role: 'group', 'aria-label': 'Szerkesztett elem' });
  const tabRow = el('div', { className: 'row-inline' });
  const tabButtons = TABS.map(([key, label]) => {
    const node = button(label, () => select({ tab: key }), 'btn btn-sm');
    node.dataset.key = `tab-${key}`;
    return [key, node];
  });
  tabRow.append(...tabButtons.map(([, node]) => node));
  tabs.append(tabRow);
  const inspector = el('div', { className: 'pane-scroll' });
  right.append(tabs, inspector);
  split.append(left, right);
  container.append(split);

  const typeLabel = (type) => store.reference.enums?.node_type?.find((o) => o.value === type)?.label ?? type;
  const titleOf = (id) => list(writer.doc()?.nodes).find((n) => n.id === id)?.title || id;

  function describe(node, transition) {
    const namer = createNamer(store.docs(), store.reference, scope);
    const parts = [`${triggerText(transition.trigger, namer, node.scene_id)} → ${titleOf(transition.to)}`];
    const when = whenText(transition.when, namer);
    if (when) parts.push(when);
    return parts.join(' · ');
  }

  const env = { ctx, writer, scope, redraw: () => drawInspector(), select: (target) => live.select(target), describe, host: inspector, get nodeId() { return state.selectedNodeId; }, get transitionId() { return view.transition; } };

  function drawGraph() {
    const mission = writer.doc();
    if (!mission) return;
    wrap.replaceChildren(drawCanvas({
      mission,
      showAux: view.showAux,
      selectedNode: state.selectedNodeId,
      selectedTransition: view.tab === 'transition' ? view.transition : null,
      nodeTitle: titleOf,
      typeLabel,
      onNode: (id) => select({ tab: 'node', node: id }),
      onEdge: (from, id) => select({ tab: 'transition', node: from, transition: id }),
      onConnect: (from, to) => connect(env, from, to)
    }));
  }

  function drawInspector() {
    for (const [key, node] of tabButtons) {
      node.classList.toggle('btn-brass', key === view.tab);
      node.classList.toggle('btn-ghost', key !== view.tab);
      node.setAttribute('aria-pressed', String(key === view.tab));
    }
    const panel = view.tab === 'mission' ? missionPanel(env) : view.tab === 'transition' ? transitionPanel(env) : nodePanel(env);
    const keep = inspector.dataset.shown === panel.dataset.key ? inspector.scrollTop : 0;
    const open = new Map([...inspector.querySelectorAll('details[data-key]')].map((d) => [d.dataset.key, d.open]));
    if (inspector.dataset.shown === panel.dataset.key) {
      for (const details of panel.querySelectorAll('details[data-key]')) {
        if (open.has(details.dataset.key)) details.open = open.get(details.dataset.key);
      }
    }
    inspector.dataset.shown = panel.dataset.key;
    inspector.replaceChildren(panel);
    inspector.scrollTop = keep;
  }

  function select({ tab, node, transition }) {
    view.tab = tab;
    if (node !== undefined) state.selectedNodeId = node;
    if (transition !== undefined) view.transition = transition;
    const path = tab === 'transition'
      ? ['nodes', `#${state.selectedNodeId}`, 'transitions', `#${view.transition}`]
      : tab === 'node' ? ['nodes', `#${state.selectedNodeId}`] : [];
    const id = tab === 'transition' ? view.transition : tab === 'node' ? state.selectedNodeId : 'mission';
    store.select({ kind: tab, id, doc: writer.docId, path });
    seen = state.selection;
    drawGraph();
    drawInspector();
  }

  function addNode() {
    const form = el('form', { className: 'new-form' });
    const type = el('select');
    for (const option of store.reference.enums?.node_type ?? []) type.append(el('option', { value: option.value }, option.label));
    type.value = 'scene';
    const title = el('input', { type: 'text', required: '' });
    form.append(makeField('Típus', type), makeField('Cím', title), el('button', { type: 'submit', className: 'btn btn-brass' }, 'Felvétel'));
    const handle = ctx.sheet({ title: 'Új csomópont', body: form });
    title.focus();
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const node = newNode(writer.doc(), type.value, title.value.trim());
      writer.change('Új csomópont', (mission) => {
        const nodes = list(mission.nodes);
        mission.nodes = nodes;
        nodes.push(node);
      });
      handle.close();
      select({ tab: 'node', node: node.id });
    });
  }

  aux.addEventListener('change', () => {
    view.showAux = aux.checked;
    drawGraph();
  });

  live = { select };
  drawGraph();
  drawInspector();
  if (jump?.kind === 'mission') {
    const topKey = jump.path?.[0] ?? jump.id;
    const sectionKey = ['id', 'title', 'subtitle', 'teaser', 'summary', 'start_node', 'schemaVersion'].includes(topKey)
      ? 'mission-basics'
      : `mission-${topKey}`;
    const target = inspector.querySelector?.(`details[data-key="${sectionKey}"]`)
      ?? [...(inspector.children?.[0]?.children ?? [])].find((n) => n.dataset?.key === sectionKey);
    if (target) target.open = true;
    const subpath = jump.path?.length ? [sectionKey, ...jump.path.slice(sectionKey === 'mission-basics' ? 0 : 1)] : [sectionKey];
    const aliases = { main_hand: 'main' };
    if (!focusPath(inspector, subpath, { aliases }) && target) target.scrollIntoView?.({ block: 'start' });
  } else if (jump?.kind === 'node' && jump.path?.length > 2) {
    focusPath(inspector, jump.path.slice(2), { aliases: { on_enter: 'on-enter', entry_point_by_var: 'entry-var' } });
  } else if (jump?.kind === 'transition') {
    const trAt = jump.path?.indexOf('transitions') ?? -1;
    if (trAt >= 0 && jump.path.length > trAt + 2) {
      focusPath(inspector, jump.path.slice(trAt + 2), { aliases: { entry_point: 'entry' } });
    }
  }
  if (jump && view.tab !== 'mission') {
    queueMicrotask(() => wrap.querySelector?.(`[data-node="${CSS.escape(state.selectedNodeId ?? '')}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }));
  }
  const banner = lockBroken(store, writer.docId, left, right);
  if (banner) container.prepend(banner);
  return store.subscribe((_, reason) => {
    if (reason === 'dirty' && state.scope === scope) drawGraph();
  });
}
