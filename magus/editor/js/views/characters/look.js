import { lookColorLabel, lookOptionLabel, lookPartLabel, normalizeAppearance, normalizeColor, withColor, withModel, withPart } from '../../../../src/look-model.js';

const PART_PREFIX = 'parts.';
const COLOR_PREFIX = 'colors.';
const GROUP = 'Kinézet';
const EMPTY_CHOICE = 'alap';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function partNames(spec) {
  return isObject(spec?.parts) ? Object.keys(spec.parts) : [];
}

function colorNames(spec) {
  return Array.isArray(spec?.colors) ? spec.colors.filter((name) => typeof name === 'string' && name) : [];
}

function withoutEntry(appearance, section, name) {
  const entries = { ...(appearance.look?.[section] ?? {}) };
  delete entries[name];
  return normalizeAppearance({
    model: appearance.model,
    look: { ...(appearance.look ?? {}), [section]: entries }
  });
}

export function lookFields(spec) {
  if (!isObject(spec)) return [];
  const fields = [];
  for (const name of partNames(spec)) {
    const part = spec.parts[name];
    const options = isObject(part?.options) ? Object.keys(part.options) : [];
    fields.push({
      name: `${PART_PREFIX}${name}`,
      label: lookPartLabel(name),
      type: 'enum',
      options: options.map((value) => ({ value, label: lookOptionLabel(name, value) })),
      required: false,
      emptyLabel: EMPTY_CHOICE,
      group: GROUP
    });
  }
  for (const name of colorNames(spec)) {
    fields.push({
      name: `${COLOR_PREFIX}${name}`,
      label: lookColorLabel(name),
      type: 'color',
      default: normalizeColor(spec.defaults?.[name]) ?? undefined,
      group: GROUP
    });
  }
  return fields;
}

export function lookValues(look, spec) {
  const values = {};
  const parts = isObject(look?.parts) ? look.parts : {};
  const colors = isObject(look?.colors) ? look.colors : {};
  for (const name of partNames(spec)) {
    const value = parts[name];
    if (typeof value === 'string' && value) values[`${PART_PREFIX}${name}`] = value;
  }
  for (const name of colorNames(spec)) {
    const color = normalizeColor(colors[name]);
    if (color) values[`${COLOR_PREFIX}${name}`] = color;
  }
  return values;
}

export function setModel(record, model, spec) {
  const next = withModel(new Map([[model, spec]]), record.appearance, model);
  if (model === undefined) delete next.model;
  record.appearance = next;
}

export function setLookPart(record, name, value, spec) {
  const appearance = normalizeAppearance(record.appearance);
  if (typeof value !== 'string' || value === '') {
    record.appearance = withoutEntry(appearance, 'parts', name);
    return;
  }
  record.appearance = withPart(spec, appearance, name, value);
}

export function setLookColor(record, name, value, spec) {
  const appearance = normalizeAppearance(record.appearance);
  const color = normalizeColor(value);
  if (color === null) {
    record.appearance = withoutEntry(appearance, 'colors', name);
    return;
  }
  record.appearance = withColor(spec, appearance, name, color);
}

export function setLookField(record, field, value, spec) {
  if (typeof field !== 'string') return;
  if (field.startsWith(PART_PREFIX)) setLookPart(record, field.slice(PART_PREFIX.length), value, spec);
  else if (field.startsWith(COLOR_PREFIX)) setLookColor(record, field.slice(COLOR_PREFIX.length), value, spec);
}
