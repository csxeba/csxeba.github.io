import { list } from '../../scopes.js';

export function computeLayout(mission, showAuxEdges) {
  const nodes = list(mission?.nodes);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const depth = new Map();
  const start = mission?.start_node;
  if (byId.has(start)) {
    const q = [start];
    depth.set(start, 0);
    while (q.length) {
      const id = q.shift();
      const d = depth.get(id);
      const n = byId.get(id);
      for (const tr of list(n.transitions)) {
        if (!byId.has(tr.to)) continue;
        if (tr.kind === 'retreat_confirm' || tr.kind === 'combat_defeat' || tr.kind === 'revisit') continue;
        const prev = depth.get(tr.to);
        if (prev === undefined || Math.min(d + 1, 14) > prev) {
          depth.set(tr.to, Math.min(d + 1, 14));
          q.push(tr.to);
        }
      }
    }
  }
  let maxDepth = 0;
  for (const d of depth.values()) maxDepth = Math.max(maxDepth, d);
  for (const n of nodes) {
    if (!depth.has(n.id)) depth.set(n.id, n.type === 'debrief' ? maxDepth : maxDepth + 1);
  }

  const columns = new Map();
  for (const n of nodes) {
    const col = depth.get(n.id);
    if (!columns.has(col)) columns.set(col, []);
    columns.get(col).push(n);
  }

  const nodeW = 190;
  const nodeH = 62;
  const colGap = 240;
  const rowGap = 96;
  const padX = 28;
  const padY = 30;
  const pos = new Map();
  let maxRows = 1;
  const sortedCols = Array.from(columns.keys()).sort((a, b) => a - b);
  for (const col of sortedCols) {
    const list = columns.get(col);
    maxRows = Math.max(maxRows, list.length);
  }
  const totalH = Math.max(460, padY * 2 + maxRows * rowGap);
  for (const col of sortedCols) {
    const list = columns.get(col);
    const blockH = (list.length - 1) * rowGap + nodeH;
    const startY = Math.max(padY, (totalH - blockH) / 2);
    list.forEach((n, idx) => {
      pos.set(n.id, {
        x: padX + col * colGap,
        y: startY + idx * rowGap,
        w: nodeW,
        h: nodeH
      });
    });
  }
  const totalW = padX * 2 + (sortedCols.length) * colGap;
  const edges = [];
  for (const n of nodes) {
    for (const tr of list(n.transitions)) {
      const isAux = tr.kind === 'retreat_confirm' || tr.kind === 'combat_defeat';
      if (isAux && !showAuxEdges) continue;
      if (pos.has(n.id) && pos.has(tr.to)) {
        edges.push({ from: n.id, to: tr.to, tr, isAux });
      }
    }
  }
  return { pos, edges, width: Math.max(820, totalW), height: totalH };
}
