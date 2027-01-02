function chain(node, root) {
  const parts = [];
  for (let parent = node.parentElement; parent && parent !== root; parent = parent.parentElement) {
    if (parent.dataset?.key) parts.unshift(parent.dataset.key);
  }
  return parts;
}

export function controlName(node) {
  return node.getAttribute('name')
    ?? node.getAttribute('aria-label')
    ?? node.labels?.[0]?.textContent
    ?? (node.tagName === 'BUTTON' || node.tagName === 'SUMMARY' ? node.textContent : '');
}

export function keysOf(nodes, root, name = controlName) {
  const counts = new Map();
  return nodes.map((node) => {
    const own = node.dataset?.key ?? name(node);
    const key = [...chain(node, root), `${node.tagName}:${own}`].join('/');
    const nth = counts.get(key) ?? 0;
    counts.set(key, nth + 1);
    return `${key}#${nth}`;
  });
}

export function createRawTracker() {
  const starts = new WeakMap();
  const raw = new WeakMap();
  let current = null;
  const unfinished = (node) => node.type === 'number' && (node.value === '' || Boolean(node.validity?.badInput));
  const isRaw = (node) => raw.has(node) && (unfinished(node) || node.value !== raw.get(node));
  return {
    focus(node) {
      if (!isRaw(node)) starts.set(node, node.value);
    },
    input(node) {
      current = node;
      if (!raw.has(node)) raw.set(node, starts.get(node) ?? node.defaultValue);
    },
    idle() {
      current = null;
    },
    stored() {
      if (current && !unfinished(current)) {
        raw.delete(current);
        starts.set(current, current.value);
      }
    },
    isRaw,
    startOf: (node) => raw.get(node) ?? node.value,
    adopt(node, original) {
      raw.set(node, original);
    }
  };
}
