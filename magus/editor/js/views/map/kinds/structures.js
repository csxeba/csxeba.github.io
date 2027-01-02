import { cellsField, hiddenBlock, lockBlock, whenField } from './common.js';

export const door = {
  kind: 'door',
  label: 'Ajtó',
  plural: 'Ajtók',
  glyph: 'A',
  color: '#c07a2a',
  list: 'doors',
  idKey: 'id',
  shape: 'cells',
  refKind: 'door',
  tools: { rename: 'rename', delete: 'delete' },
  tile: () => ({ put: 'd', keep: ['d', 'o'], clear: '#' }),
  title: (record) => record.name || record.id,
  fields: () => [
    { name: 'name', label: 'Név', type: 'string', required: true },
    cellsField(),
    { name: 'requires_flag', label: 'Szükséges jelző', type: 'ref', ref: 'flag', allowNew: true },
    { name: 'locked_bark', label: 'Üzenet, ha nem nyílik', type: 'string' }
  ],
  blocks: [lockBlock, hiddenBlock],
  create: (env, x, y) => ({ id: env.freshId('ajto'), name: 'Új ajtó', cells: [[x, y]] })
};

export const secretWall = {
  kind: 'secret_wall',
  label: 'Titkos fal',
  plural: 'Titkos falak',
  glyph: 'T',
  color: '#3fa3a3',
  list: 'secret_walls',
  idKey: 'id',
  shape: 'cells',
  refKind: 'secret_wall',
  tools: { rename: 'rename', delete: 'delete' },
  tile: () => ({ put: 's', keep: ['s'], clear: '#' }),
  title: (record) => record.id,
  fields: () => [
    cellsField(),
    { name: 'starts_open', label: 'Nyitva indul', type: 'bool', default: false },
    whenField('Nyitva indul, ha', 'starts_open_when')
  ],
  blocks: [],
  create: (env, x, y) => ({ id: env.freshId('titkos_fal'), cells: [[x, y]] })
};

export const trap = {
  kind: 'trap',
  label: 'Csapda',
  plural: 'Csapdák',
  glyph: 'C',
  color: '#9a55b0',
  list: 'traps',
  idKey: 'id',
  shape: 'cells',
  refKind: 'trap',
  tools: { rename: 'rename', delete: 'delete' },
  tile: (record) => (record.damage || record.hidden ? { put: null, keep: ['.', 'r'], clear: '.' } : { put: 'r', keep: ['r'], clear: '.' }),
  title: (record) => record.name || record.id,
  fields: () => [
    { name: 'name', label: 'Név', type: 'string' },
    cellsField(),
    { name: 'lever_interactable', label: 'Kioldó kar (interaktív elem)', type: 'ref', ref: 'interactable' },
    { name: 'damage', label: 'Sebzés (pl. 2k6)', type: 'string' },
    { name: 'effect', label: 'Hatás neve', type: 'string' },
    { name: 'visual_closed', label: 'Kinézet zárva', type: 'string' },
    { name: 'visual_open', label: 'Kinézet nyitva', type: 'string' }
  ],
  blocks: [hiddenBlock],
  create: (env, x, y) => ({ id: env.freshId('csapda'), name: 'Csapda', cells: [[x, y]] })
};
