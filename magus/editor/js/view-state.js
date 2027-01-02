import { controlName, keysOf } from './focus-key.js';

const SCROLLERS = '.pane-scroll, .map-stage, .graph-canvas-wrap, textarea';
const FOCUSABLE = 'input, select, textarea, button, summary, [tabindex]';

function keyed(container, selector, name) {
  const nodes = [...container.querySelectorAll(selector)];
  return keysOf(nodes, container, name).map((key, i) => [key, nodes[i]]);
}

const byClass = (node) => node.className;
const bySummary = (node) => node.querySelector('summary')?.textContent ?? '';

export function captureViewState(container, tracker) {
  const scrolls = new Map(keyed(container, SCROLLERS, byClass).map(([key, node]) => [key, [node.scrollTop, node.scrollLeft]]));
  const details = new Map(keyed(container, 'details', bySummary).map(([key, node]) => [key, node.open]));
  const active = document.activeElement;
  const inside = active !== container && container.contains(active);
  let focus = null;
  const kept = [];
  for (const [key, node] of keyed(container, FOCUSABLE)) {
    const entry = {
      key,
      label: controlName(node) || (node.closest('[data-key]')?.dataset.key ?? 'szöveg'),
      value: node.value,
      raw: tracker.isRaw(node),
      start: tracker.startOf(node),
      error: node.validity?.customError ? node.validationMessage : '',
      selection: typeof node.selectionStart === 'number' ? [node.selectionStart, node.selectionEnd] : null
    };
    if (node === active) focus = entry;
    if (entry.raw) kept.push(entry);
  }

  return (toast) => {
    for (const [key, node] of keyed(container, 'details', bySummary)) {
      if (details.has(key)) node.open = details.get(key);
    }
    for (const [key, node] of keyed(container, SCROLLERS, byClass)) {
      if (!scrolls.has(key)) continue;
      [node.scrollTop, node.scrollLeft] = scrolls.get(key);
    }
    const nodes = new Map(keyed(container, FOCUSABLE));
    for (const entry of kept) {
      const node = nodes.get(entry.key);
      if (node) restoreRaw(node, entry, tracker);
      else toast(`A(z) „${entry.label}” mező megszűnt, a be nem írt szöveg elveszett: ${entry.value}`, 'err');
    }
    if (!inside) return;
    const target = focus && nodes.get(focus.key);
    if (!target) {
      container.focus({ preventScroll: true });
      return;
    }
    target.focus({ preventScroll: true });
    if (focus.selection && typeof target.setSelectionRange === 'function') {
      try {
        target.setSelectionRange(...focus.selection.map((at) => Math.min(at, target.value.length)));
      } catch {
        return;
      }
    }
  };
}

function restoreRaw(node, entry, tracker) {
  if (node.value === entry.value) return;
  node.value = entry.value;
  node.setCustomValidity(entry.error);
  tracker.adopt(node, entry.start);
  node.addEventListener('blur', () => {
    if (tracker.isRaw(node) && node.isConnected) node.dispatchEvent(new Event('change', { bubbles: true }));
  }, { once: true });
}
