import { list } from '../../scopes.js';
import { computeLayout } from './layout.js';
import { deadEnds, reachable } from './model.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svg(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== null && value !== undefined) node.setAttribute(key, String(value));
  }
  if (text !== null) node.textContent = text;
  return node;
}

const COLORS = {
  briefing: { fill: '#1d3238', stroke: '#4ca6a8' },
  scene: { fill: '#1e2738', stroke: '#5c7fb0' },
  dialogue: { fill: '#2c253d', stroke: '#9575cd' },
  combat: { fill: '#3a1f24', stroke: '#d15858' },
  choice: { fill: '#332c1d', stroke: '#d4a24c' },
  debrief: { fill: '#1c3124', stroke: '#5ea873' }
};

const short = (text, length) => (text.length > length ? `${text.slice(0, length - 1)}…` : text);

function edgePath(a, b) {
  const y1 = a.y + a.h / 2;
  const y2 = b.y + b.h / 2;
  if (b.x > a.x) {
    const x1 = a.x + a.w;
    const bend = Math.max(40, (b.x - x1) * 0.5);
    return `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${b.x - bend} ${y2}, ${b.x} ${y2}`;
  }
  const from = a.x + a.w / 2;
  const to = b.x + b.w / 2;
  const low = Math.max(a.y + a.h, b.y + b.h) + 36;
  return `M ${from} ${a.y + a.h} C ${from} ${low}, ${to} ${low}, ${to} ${b.y + b.h}`;
}

function markers() {
  const defs = svg('defs');
  for (const [id, color] of [['main', '#8aa0c4'], ['branch', '#d4a24c'], ['aux', '#a4606a'], ['picked', '#f2d377']]) {
    const marker = svg('marker', { id: `arrow-${id}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' });
    marker.append(svg('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: color }));
    defs.append(marker);
  }
  return defs;
}

export function drawCanvas({ mission, showAux, selectedNode, selectedTransition, nodeTitle, typeLabel, onNode, onEdge, onConnect }) {
  const layout = computeLayout(mission, showAux);
  const found = reachable(mission);
  const dead = deadEnds(mission);
  const root = svg('svg', { class: 'graph-svg', width: layout.width, height: layout.height + 40, viewBox: `0 0 ${layout.width} ${layout.height + 40}` });
  root.append(markers());
  const edges = svg('g');
  for (const edge of layout.edges) {
    const a = layout.pos.get(edge.from);
    const b = layout.pos.get(edge.to);
    const picked = edge.from === selectedNode && edge.tr.id === selectedTransition;
    const tone = picked ? 'picked' : edge.isAux ? 'aux' : edge.tr.kind === 'branch' ? 'branch' : 'main';
    const d = edgePath(a, b);
    const group = svg('g', { class: `graph-edge is-${tone}`, 'data-key': `${edge.from}/${edge.tr.id}`, tabindex: 0, role: 'button', 'aria-label': `Átmenet: ${nodeTitle(edge.from)} → ${nodeTitle(edge.to)}` });
    group.append(svg('title', {}, edge.tr.label || edge.tr.id));
    group.append(svg('path', { d, class: 'graph-edge-hit', fill: 'none' }));
    group.append(svg('path', { d, class: 'graph-edge-line', fill: 'none', 'marker-end': `url(#arrow-${tone})` }));
    const open = () => onEdge(edge.from, edge.tr.id);
    group.addEventListener('click', open);
    group.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    });
    edges.append(group);
  }
  root.append(edges);

  const nodes = svg('g');
  for (const node of list(mission.nodes)) {
    const box = layout.pos.get(node.id);
    const palette = COLORS[node.type] ?? COLORS.scene;
    const flags = [];
    if (node.id === mission.start_node) flags.push('kezdet');
    if (!found.has(node.id)) flags.push('elérhetetlen');
    if (dead.has(node.id)) flags.push('zsákutca');
    const classes = ['graph-node'];
    if (node.id === selectedNode) classes.push('is-selected');
    if (!found.has(node.id) || dead.has(node.id)) classes.push('is-broken');
    const group = svg('g', { class: classes.join(' '), 'data-node': node.id, 'data-key': node.id, tabindex: 0, role: 'button', 'aria-label': `${node.title}, ${typeLabel(node.type)}${flags.length ? `, ${flags.join(', ')}` : ''}` });
    group.append(svg('rect', { x: box.x, y: box.y, width: box.w, height: box.h, rx: 7, fill: palette.fill, stroke: palette.stroke }));
    group.append(svg('text', { x: box.x + 10, y: box.y + 17, class: 'graph-kind' }, typeLabel(node.type)));
    group.append(svg('text', { x: box.x + 10, y: box.y + 36, class: 'graph-title' }, short(node.title || node.id, 24)));
    group.append(svg('text', { x: box.x + 10, y: box.y + 53, class: 'graph-id' }, short(node.id, 28)));
    if (flags.length) group.append(svg('text', { x: box.x + box.w - 8, y: box.y - 5, class: 'graph-flag' }, flags.join(' · ')));
    group.addEventListener('click', () => onNode(node.id));
    group.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onNode(node.id);
      }
    });
    const handle = svg('circle', { cx: box.x + box.w, cy: box.y + box.h / 2, r: 7, class: 'graph-handle' });
    handle.append(svg('title', {}, 'Húzd egy másik csomópontra az új átmenethez'));
    handle.addEventListener('click', (event) => event.stopPropagation());
    handle.addEventListener('pointerdown', (event) => drag(event, root, node.id, box, onConnect));
    group.append(handle);
    nodes.append(group);
  }
  root.append(nodes);
  return root;
}

function drag(event, root, from, box, onConnect) {
  event.preventDefault();
  event.stopPropagation();
  const line = svg('path', { class: 'graph-drag', fill: 'none' });
  root.append(line);
  const point = (e) => {
    const at = root.getBoundingClientRect();
    return [e.clientX - at.left, e.clientY - at.top];
  };
  const target = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-node]')?.dataset.node ?? null;
  const move = (e) => {
    const [x, y] = point(e);
    line.setAttribute('d', `M ${box.x + box.w} ${box.y + box.h / 2} L ${x} ${y}`);
  };
  const stop = (e) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', stop);
    window.removeEventListener('pointercancel', stop);
    line.remove();
    const to = e.type === 'pointerup' ? target(e) : null;
    if (to && to !== from) onConnect(from, to);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', stop);
  window.addEventListener('pointercancel', stop);
}
