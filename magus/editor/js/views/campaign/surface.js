import { el } from '../../dom.js';
import { list } from '../../scopes.js';
import { clampPosition, positionOf } from './model.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const W = 1600;
const H = 900;
const THRESHOLD = 4;

function svg(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text !== null) node.textContent = text;
  return node;
}

function drawArrows(layer, locations, links) {
  layer.replaceChildren();
  const at = new Map(locations.map((l) => [l.id, [l.pos[0] * W / 100, l.pos[1] * H / 100]]));
  if (locations.length > 1) {
    layer.append(svg('path', { d: locations.map((l, i) => `${i ? 'L' : 'M'} ${at.get(l.id).join(' ')}`).join(' '), class: 'campaign-road' }));
  }
  for (const link of links) {
    const from = at.get(link.from);
    const to = at.get(link.to);
    if (!from || !to) continue;
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const length = Math.hypot(dx, dy) || 1;
    const side = link.negated ? -1 : 1;
    const bend = [(from[0] + to[0]) / 2 - side * dy / length * 90, (from[1] + to[1]) / 2 + side * dx / length * 90];
    const first = [(from[0] + bend[0]) / 2, (from[1] + bend[1]) / 2];
    const second = [(to[0] + bend[0]) / 2, (to[1] + bend[1]) / 2];
    const middle = [(first[0] + second[0]) / 2, (first[1] + second[1]) / 2];
    const tone = link.negated ? 'blocks' : 'opens';
    layer.append(svg('path', {
      d: `M ${from.join(' ')} Q ${first.join(' ')} ${middle.join(' ')} Q ${second.join(' ')} ${to.join(' ')}`,
      class: `campaign-arrow is-${tone}`,
      'marker-mid': `url(#campaign-${tone})`
    }));
    if (link.labels.length) layer.append(svg('text', { x: middle[0], y: middle[1] - 24, class: 'campaign-arrow-label' }, link.labels.join(', ')));
  }
}

export function mapSurface({ theme, locations, links, selected, finalMission, onSelect, onMove }) {
  const surface = el('div', { className: `campaign-surface theme-${theme}`, role: 'group', 'aria-label': 'A kampány helyszínei' });
  const drawing = svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'campaign-drawing' });
  const defs = svg('defs');
  for (const [id, color] of [['opens', '#5a3d14'], ['blocks', '#9c2f2f']]) {
    const marker = svg('marker', { id: `campaign-${id}`, viewBox: '0 0 10 10', refX: 5, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' });
    marker.append(svg('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: color }));
    defs.append(marker);
  }
  const layer = svg('g');
  drawing.append(defs, layer);
  surface.append(drawing);
  const items = list(locations);
  const places = items.map((l) => ({ id: l.id, pos: [...positionOf(l.pos)] }));
  drawArrows(layer, places, links);
  items.forEach((location) => {
    const pin = el('button', {
      type: 'button',
      className: `campaign-pin${location.id === selected ? ' is-selected' : ''}${location.mission === finalMission ? ' is-final' : ''}`,
      'data-key': location.id,
      'aria-pressed': String(location.id === selected),
      title: 'Húzd a helyére; nyilakkal is mozgatható'
    }, location.name);
    const place = places.find((p) => p.id === location.id);
    const put = ([x, y]) => {
      pin.style.left = `${x}%`;
      pin.style.top = `${y}%`;
    };
    put(place.pos);
    let moved = false;
    pin.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      moved = false;
      const box = surface.getBoundingClientRect();
      const from = [event.clientX, event.clientY];
      const origin = [...place.pos];
      pin.setPointerCapture(event.pointerId);
      const move = (e) => {
        if (!moved && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < THRESHOLD) return;
        moved = true;
        place.pos = clampPosition(origin[0] + (e.clientX - from[0]) * 100 / box.width, origin[1] + (e.clientY - from[1]) * 100 / box.height);
        put(place.pos);
        drawArrows(layer, places, links);
      };
      const stop = (e) => {
        pin.removeEventListener('pointermove', move);
        pin.removeEventListener('pointerup', stop);
        pin.removeEventListener('pointercancel', stop);
        if (moved && e.type === 'pointerup') onMove(location.id, place.pos);
        else if (moved) {
          place.pos = origin;
          put(origin);
          drawArrows(layer, places, links);
        }
      };
      pin.addEventListener('pointermove', move);
      pin.addEventListener('pointerup', stop);
      pin.addEventListener('pointercancel', stop);
    });
    pin.addEventListener('click', () => {
      if (!moved) onSelect(location.id);
      moved = false;
    });
    pin.addEventListener('keydown', (event) => {
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!step) return;
      event.preventDefault();
      place.pos = clampPosition(place.pos[0] + step[0], place.pos[1] + step[1]);
      put(place.pos);
      drawArrows(layer, places, links);
      onMove(location.id, place.pos);
    });
    surface.append(pin);
  });
  return surface;
}
