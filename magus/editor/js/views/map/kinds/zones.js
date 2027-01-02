import { cellsField, effectsField, slotFields, slotFresh, slotsFromForm, slotsToForm, whenField } from './common.js';

export const exit = {
  kind: 'exit',
  label: 'Kijárat',
  plural: 'Kijáratok',
  glyph: '➔',
  color: '#3f9fd0',
  list: 'exits',
  idKey: 'id',
  shape: 'cells',
  refKind: 'exit',
  tools: { rename: 'rename', delete: 'delete' },
  title: (record) => record.label || record.id,
  fields: () => [
    { name: 'label', label: 'Felirat', type: 'string', required: true },
    cellsField(),
    { name: 'kind', label: 'Fajta', type: 'enum', enum: 'exit_kind', default: 'exit' },
    whenField('Használhatóság feltétele')
  ],
  blocks: [],
  create: (env, x, y) => ({ id: env.freshId('kijarat'), label: 'Kijárat', cells: [[x, y]] })
};

export const entryPoint = {
  kind: 'entry_point',
  label: 'Belépési pont',
  plural: 'Belépési pontok',
  glyph: 'B',
  color: '#6f86e0',
  list: 'entry_points',
  idKey: null,
  map: true,
  shape: 'slots',
  refKind: 'entry_point',
  tools: { rename: 'rename', delete: 'delete' },
  title: (record, env, key) => key,
  toForm: (record) => {
    const out = { ...record, slots: slotsToForm(record.slots) };
    if (record.join_slots) out.join_slots = slotsToForm(record.join_slots);
    return out;
  },
  fromForm: (form) => {
    const out = { ...form, slots: slotsFromForm(form.slots) };
    if (form.join_slots) out.join_slots = slotsFromForm(form.join_slots);
    return out;
  },
  fields: (env, record) => [
    { name: 'mode', label: 'Mód', type: 'string' },
    { name: 'slots', label: 'Hősök helyei', type: 'list', required: true, addLabel: '+ Hely', fields: slotFields(), newItem: slotFresh(record) },
    { name: 'join_slots', label: 'Csatlakozók helyei', type: 'list', addLabel: '+ Hely', fields: slotFields(), newItem: slotFresh(record) }
  ],
  blocks: [],
  create: (env, x, y) => ({ slots: [{ x, y, facing: env.options.facing ?? 's' }] })
};

export const trigger = {
  kind: 'trigger',
  label: 'Kiváltó mező',
  plural: 'Kiváltó mezők',
  glyph: 'K',
  color: '#d0c04a',
  list: 'triggers',
  idKey: 'id',
  shape: 'cells',
  refKind: 'trigger',
  tools: { rename: 'rename', delete: 'delete' },
  title: (record) => record.id,
  fields: () => [cellsField(), whenField(), effectsField('effects', 'Hatások')],
  blocks: [],
  create: (env, x, y) => ({ id: env.freshId('kivalto'), cells: [[x, y]] })
};

export const hazard = {
  kind: 'hazard',
  label: 'Veszélyes mező',
  plural: 'Veszélyes mezők',
  glyph: 'V',
  color: '#e0642a',
  list: 'hazards',
  idKey: 'id',
  shape: 'cells',
  tools: {},
  title: (record) => record.id,
  fields: () => [
    cellsField(),
    { name: 'element', label: 'Elem', type: 'enum', enum: 'hazard_element', required: true },
    { name: 'dice', label: 'Kockák száma (1–3)', type: 'int', min: 1, max: 3, required: true, default: 1 }
  ],
  blocks: [],
  create: (env, x, y) => ({ id: env.freshId('veszely'), cells: [[x, y]], element: 'fire', dice: 1 })
};

export const heatSource = {
  kind: 'heat_source',
  label: 'Hőforrás',
  plural: 'Hőforrások',
  glyph: 'H',
  color: '#d04f6a',
  list: 'heat_sources',
  idKey: null,
  shape: 'cells',
  tools: {},
  title: (record, env, key) => `${Number(key.slice(1)) + 1}. hőforrás`,
  fields: () => [
    cellsField(),
    { name: 'intensity', label: 'Erősség (1–5)', type: 'int', min: 1, max: 5, required: true, default: 2 }
  ],
  blocks: [],
  create: (env, x, y) => ({ cells: [[x, y]], intensity: 2 })
};
