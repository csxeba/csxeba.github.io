export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function same(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function copy(value) {
  return value === undefined ? undefined : structuredClone(value);
}

export function setKey(record, key, value, order = []) {
  const next = { ...record };
  if (value === undefined) {
    delete next[key];
    return next;
  }
  if (Object.hasOwn(record, key)) {
    next[key] = value;
    return next;
  }
  const rank = order.indexOf(key);
  const entries = Object.entries(record);
  let at = entries.length;
  if (rank >= 0) {
    const later = entries.findIndex(([name]) => order.indexOf(name) > rank);
    if (later >= 0) at = later;
  }
  entries.splice(at, 0, [key, value]);
  return Object.fromEntries(entries);
}

export function parseInteger(text, min = null, max = null) {
  const trimmed = String(text).trim();
  if (trimmed === '') return { empty: true };
  if (!/^-?\d+$/.test(trimmed)) return { error: 'Egész számot adj meg.' };
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value)) return { error: 'Túl nagy szám.' };
  if (min !== null && min !== undefined && value < min) return { error: `Legalább ${min} lehet.` };
  if (max !== null && max !== undefined && value > max) return { error: `Legfeljebb ${max} lehet.` };
  return { value };
}

export function scalarType(value) {
  if (typeof value === 'boolean') return 'bool';
  if (typeof value === 'number') return 'int';
  return 'string';
}

export function convertScalar(value, type) {
  if (type === 'bool') return !(value === false || value === 0 || value === 'false' || value === '' || value === undefined);
  if (type === 'int') {
    const parsed = parseInteger(value === true ? 1 : value === false ? 0 : (value ?? ''));
    return parsed.value ?? 0;
  }
  return value === undefined || value === null ? '' : String(value);
}

export function moveItem(list, index, delta) {
  const to = index + delta;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(to, 0, item);
  return next;
}
