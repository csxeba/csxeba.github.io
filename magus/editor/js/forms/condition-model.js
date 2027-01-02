import { copy, isPlainObject, moveItem } from './values.js';
import { requiredDefaults } from './effect-model.js';

export const GROUP_KEYS = new Set(['all', 'any']);

export function isGroupEntry(entry) {
  return Array.isArray(entry.items);
}

export function parseCondition(value) {
  if (!isPlainObject(value)) return { raw: copy(value) };
  return {
    entries: Object.entries(value).map(([key, inner]) =>
      GROUP_KEYS.has(key) && Array.isArray(inner)
        ? { key, items: inner.map(parseCondition) }
        : { key, value: copy(inner), complete: { key, value: copy(inner) } }
    )
  };
}

export function emitCondition(node) {
  if (!node) return undefined;
  if (!node.entries) return copy(node.raw);
  return Object.fromEntries(
    node.entries.map((entry) => [entry.key, isGroupEntry(entry) ? entry.items.map(emitCondition) : copy(entry.value)])
  );
}

export function defaultValue(key, reference) {
  const spec = reference?.conditions?.[key];
  if (!spec) return '';
  const param = spec.params[0];
  if (spec.shape === 'bool') return true;
  if (spec.shape === 'strings') return [];
  if (spec.shape === 'object') return requiredDefaults(spec.params, reference);
  if (param?.type === 'enum') return reference.enums?.[param.enum]?.[0]?.value ?? '';
  if (spec.shape === 'int') return param?.min ?? 0;
  return '';
}

export function newEntry(key, reference, inner = null) {
  if (GROUP_KEYS.has(key)) return { key, items: inner ? [{ entries: [inner] }] : [] };
  return { key, value: defaultValue(key, reference) };
}

export function addableConditions(reference, { world, campaign }) {
  return Object.entries(reference?.conditions ?? {})
    .filter(([, spec]) => (world ? spec.world : campaign || !spec.campaign_only))
    .map(([key, spec]) => ({ value: key, label: spec.label }));
}

export function firstKey(options, taken = []) {
  const values = options.map((o) => o.value);
  const preferred = ['flag', 'not_flag', 'completed', 'has_item'];
  return preferred.find((k) => values.includes(k) && !taken.includes(k))
    ?? values.find((k) => !taken.includes(k) && !GROUP_KEYS.has(k))
    ?? values[0];
}

function explicitAll(entries) {
  return [{ key: 'all', items: entries.map((entry) => ({ entries: [entry] })) }];
}

export function replaceEntry(node, index, entry) {
  const clash = node.entries.some((other, i) => i !== index && other.key === entry.key);
  node.entries[index] = entry;
  if (clash) node.entries = explicitAll(node.entries);
}

const NON_EMPTY_STRINGS = new Set(['completed', 'not_completed', 'roster_has', 'alignment_first', 'alignment_has']);
const NON_EMPTY_LISTS = new Set(['hero_class_in']);

function cleanValue(key, value) {
  return NON_EMPTY_LISTS.has(key) && Array.isArray(value) ? value.filter((item) => item !== '') : value;
}

function isIncomplete(key, value) {
  if (NON_EMPTY_STRINGS.has(key)) return value === '';
  return NON_EMPTY_LISTS.has(key) && Array.isArray(value) && value.length === 0;
}

const HOLD = Symbol('hold');

function committed(node) {
  if (!node.entries) return copy(node.raw);
  const out = new Map();
  for (const entry of node.entries) {
    let pair;
    if (isGroupEntry(entry)) {
      const children = entry.items.map(committed);
      if (children.includes(HOLD)) return HOLD;
      const written = children.filter((child) => child !== null);
      if (entry.items.length && !written.length) continue;
      pair = [entry.key, written];
    } else {
      const value = cleanValue(entry.key, entry.value);
      if (!isIncomplete(entry.key, value)) {
        entry.complete = { key: entry.key, value: copy(value) };
        pair = [entry.key, copy(value)];
      } else if (entry.complete) {
        pair = [entry.complete.key, copy(entry.complete.value)];
      } else {
        continue;
      }
    }
    if (out.has(pair[0])) return HOLD;
    out.set(...pair);
  }
  return node.entries.length && !out.size ? null : Object.fromEntries(out);
}

export function committedCondition(node) {
  if (!node) return { value: undefined };
  const value = committed(node);
  return value === HOLD || value === null ? { hold: true } : { value };
}

function keepParams(value, before, after, reference) {
  const next = requiredDefaults(after.params, reference);
  for (const param of after.params) {
    const old = before.params.find((p) => p.name === param.name);
    const kept = value?.[param.name];
    if (!old || kept === undefined) continue;
    const alike = old.type === param.type && old.ref === param.ref && old.enum === param.enum;
    const fits = (param.type === 'int' && Number.isInteger(kept)) || (param.type === 'scalar' && typeof kept !== 'object');
    if (alike || fits) next[param.name] = kept;
  }
  return next;
}

export function changeKey(node, index, key, reference) {
  const old = node.entries[index];
  if (GROUP_KEYS.has(key)) {
    replaceEntry(node, index, isGroupEntry(old) ? { key, items: old.items } : newEntry(key, reference, old));
    return;
  }
  const before = reference?.conditions?.[old.key];
  const after = reference?.conditions?.[key];
  let entry = newEntry(key, reference);
  if (before && after && !isGroupEntry(old) && before.shape === after.shape) {
    const signature = (spec) => spec.params.map((p) => `${p.name}:${p.ref ?? p.enum ?? p.type}`).join();
    if (signature(before) === signature(after)) entry = { key, value: old.value };
    else if (after.shape === 'object') entry = { key, value: keepParams(old.value, before, after, reference) };
  }
  if (old.complete) entry.complete = old.complete;
  replaceEntry(node, index, entry);
}

export function addClause(node, options, reference) {
  const [first] = node.entries;
  if (node.entries.length === 1 && isGroupEntry(first)) {
    first.items.push({ entries: [newEntry(firstKey(options), reference)] });
  } else if (node.entries.length === 1) {
    const added = newEntry(firstKey(options), reference);
    node.entries = [{ key: 'all', items: [{ entries: [first] }, { entries: [added] }] }];
  } else {
    const taken = node.entries.map((e) => e.key);
    const entry = newEntry(firstKey(options, taken), reference);
    node.entries.push(entry);
    if (taken.includes(entry.key)) node.entries = explicitAll(node.entries);
  }
}

export function addToGroup(entry, options, reference) {
  entry.items.push({ entries: [newEntry(firstKey(options), reference)] });
}

export function moveChild(entry, index, delta) {
  entry.items = moveItem(entry.items, index, delta);
}

export function anyOfImplicit(node) {
  node.entries = [{ key: 'any', items: node.entries.map((entry) => ({ entries: [entry] })) }];
}

export function canUnwrap(node, index) {
  const entry = node.entries[index];
  if (!isGroupEntry(entry) || entry.items.length !== 1 || !entry.items[0].entries) return false;
  const others = node.entries.filter((_, i) => i !== index).map((e) => e.key);
  return entry.items[0].entries.every((inner) => !others.includes(inner.key));
}

export function unwrapGroup(node, index) {
  if (!canUnwrap(node, index)) return;
  node.entries.splice(index, 1, ...node.entries[index].items[0].entries);
}
