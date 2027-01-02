const CHOICES = new Set(['enum', 'bool', 'ref']);

export function shapeOf(value) {
  if (Array.isArray(value)) return `[${value.map(shapeOf).join(',')}]`;
  if (value === undefined) return 'none';
  if (value !== null && typeof value === 'object') {
    return `{${Object.entries(value).map(([key, inner]) => `${key}:${shapeOf(inner)}`).join(',')}}`;
  }
  return value === null ? 'null' : typeof value;
}

const TYPED = new Set(['string', 'text', 'int', 'scalar']);

export function isStructural(type, before, after) {
  if (CHOICES.has(type)) return true;
  return !TYPED.has(type) && shapeOf(before) !== shapeOf(after);
}

export function setKey(target, key, value) {
  if (value === undefined) delete target[key];
  else target[key] = value;
}
