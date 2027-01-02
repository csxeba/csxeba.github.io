import { effectsField, hiddenBlock, lockBlock, positionSpec, propFacingField, propField, whenField, xyFromForm, xyToForm } from './common.js';

export const interactable = {
  kind: 'interactable',
  label: 'Interaktív elem',
  plural: 'Interaktív elemek',
  glyph: '★',
  color: '#c9962f',
  list: 'interactables',
  idKey: 'id',
  shape: 'pos',
  refKind: 'interactable',
  tools: { rename: 'rename', delete: 'delete', duplicate: 'duplicate' },
  title: (record) => record.name || record.id,
  fields: (env) => [
    { name: 'name', label: 'Név', type: 'string', required: true },
    { name: 'kind', label: 'Fajta', type: 'enum', enum: 'interactable_kind', required: true },
    positionSpec,
    propField(env),
    propFacingField,
    { name: 'once', label: 'Csak egyszer használható', type: 'bool', default: false },
    whenField('Használhatóság feltétele'),
    { name: 'requires_flag', label: 'Szükséges jelző', type: 'ref', ref: 'flag', allowNew: true },
    { name: 'locked_bark', label: 'Üzenet, ha nem megy', type: 'string' },
    effectsField('effects', 'Hatások')
  ],
  blocks: [lockBlock, hiddenBlock],
  create: (env, x, y) => ({
    id: env.freshId('targy'),
    name: 'Új tárgy',
    kind: 'loot',
    pos: [x, y],
    prop: 'chest',
    once: true,
    effects: [{ op: 'bark', text: 'Érdekes tárgy.' }]
  })
};

export const prop = {
  kind: 'prop',
  label: 'Díszlet',
  plural: 'Díszletek',
  glyph: 'D',
  color: '#8a6d4c',
  list: 'props',
  idKey: 'id',
  shape: 'xy',
  tools: {},
  title: (record) => `${record.prop} – ${record.id}`,
  toForm: xyToForm,
  fromForm: xyFromForm,
  fields: (env) => [positionSpec, propField(env), propFacingField, whenField('Megjelenés feltétele')],
  blocks: [],
  create: (env, x, y) => ({ id: env.freshId('diszlet'), x, y, prop: 'torch_mounted' })
};
