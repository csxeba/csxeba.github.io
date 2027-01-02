import { el, button, nextId } from '../dom.js';

export function pretty(value) {
  return value === undefined ? '—' : JSON.stringify(value, null, 2);
}

export function rawValue(value) {
  return el('pre', { className: 'form-readonly' }, pretty(value));
}

export function note(control) {
  const node = el('p', { className: 'f-note', id: nextId('note'), hidden: '' });
  return {
    node,
    set(message, tone = 'error') {
      node.hidden = !message;
      node.textContent = message ?? '';
      node.dataset.tone = tone;
      if (!control) return;
      if (message && tone === 'error') control.setAttribute('aria-invalid', 'true');
      else control.removeAttribute('aria-invalid');
      if (message) control.setAttribute('aria-describedby', node.id);
      else control.removeAttribute('aria-describedby');
    }
  };
}

export function iconButton(symbol, label, onClick, key) {
  const node = button(symbol, onClick, 'btn-icon f-icon');
  node.setAttribute('aria-label', label);
  node.title = label;
  node.dataset.key = key;
  return node;
}

export function addButton(label, onClick, key = 'add') {
  const node = button(label, onClick, 'btn btn-sm f-add');
  node.dataset.key = key;
  return node;
}

export function ownerKey(node, root) {
  for (let up = node.parentElement; up && up !== root; up = up.parentElement) {
    if (up.dataset.key !== undefined) return up.dataset.key;
  }
  return '';
}

export function keyChain(node) {
  const chain = [];
  for (let at = node; at; at = at.parentElement) {
    if (at.dataset.key !== undefined) chain.unshift(at.dataset.key);
  }
  return JSON.stringify(chain);
}

export function originOf(node) {
  const identities = [];
  for (let at = node; at; at = at.parentElement) {
    if (at.dataset.identity !== undefined) identities.unshift(at.dataset.identity);
  }
  return identities.length ? JSON.stringify([keyChain(node), identities]) : null;
}

export function focusKeyed(root, ...targets) {
  const controls = [...root.querySelectorAll('input[data-key], select[data-key], textarea[data-key], button[data-key]')];
  for (const [owner, key] of targets) {
    const node = controls.find((n) => n.dataset.key === key && ownerKey(n, root) === owner);
    if (node && !node.disabled) {
      node.focus();
      return;
    }
  }
}

export function sceneOf(scene, value) {
  return typeof scene === 'function' ? scene(value) : scene;
}

const FOCUSABLE = new Set(['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON']);
const INDEXED_CLASSES = ['f-item', 'f-row', 'story-map-row', 'dlg-choice'];

function classListOf(node) {
  return String(node?.className ?? '').split(/\s+/).filter(Boolean);
}

function findDescendants(root, predicate) {
  const result = [];
  const visit = (node) => {
    for (const child of node?.children ?? []) {
      if (!child || typeof child !== 'object') continue;
      if (predicate(child)) result.push(child);
      visit(child);
    }
  };
  visit(root);
  return result;
}

function findStep(current, rawStep, aliases) {
  const stripped = String(rawStep).replace(/^#/, '');
  const key = aliases[stripped] ?? stripped;
  const keyed = findDescendants(current, (node) => node.dataset?.key === key);
  if (keyed.length) return keyed[0];
  if (typeof rawStep === 'number' || /^\d+$/.test(stripped)) {
    const index = Number(stripped);
    const items = findDescendants(current, (node) => {
      const classes = classListOf(node);
      return INDEXED_CLASSES.some((cls) => classes.includes(cls));
    });
    if (index >= 0 && index < items.length) return items[index];
  }
  return null;
}

export function findTargetByPath(root, path, aliases = {}) {
  if (!root || !Array.isArray(path) || !path.length) return null;
  let current = root;
  for (const step of path) {
    const next = findStep(current, step, aliases);
    if (next) current = next;
  }
  return current === root ? null : current;
}

export function focusElement(root, target, { timers = globalThis } = {}) {
  if (!target) return null;
  if (target.tagName === 'DETAILS') target.open = true;
  for (let node = target; node && node !== root; node = node.parentElement) {
    if (node.tagName === 'DETAILS') node.open = true;
  }
  target.scrollIntoView?.({ block: 'center' });
  const control = FOCUSABLE.has(target.tagName)
    ? target
    : findDescendants(target, (node) => FOCUSABLE.has(node.tagName) && !node.disabled)[0];
  control?.focus?.({ preventScroll: true });
  target.classList?.add('is-flashed');
  if (target.classList && typeof timers?.setTimeout === 'function') {
    timers.setTimeout(() => target.classList.remove('is-flashed'), 1600);
  }
  return target;
}

export function focusPath(root, path, { aliases = {}, timers = globalThis } = {}) {
  return focusElement(root, findTargetByPath(root, path, aliases), { timers });
}
