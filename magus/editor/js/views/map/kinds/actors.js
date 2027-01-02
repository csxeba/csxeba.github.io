import { facingField, fighterOptions, pickpocketBlock, positionSpec, slotFields, slotsFromForm, slotsToForm, whenField, xyFromForm, xyToForm } from './common.js';

export const guard = {
  kind: 'guard',
  label: 'Őr',
  plural: 'Őrök',
  glyph: 'Ő',
  color: '#b83f3f',
  list: 'guards',
  idKey: 'fighter',
  shape: 'xy',
  actor: true,
  refKind: 'guard',
  tools: { delete: 'delete' },
  title: (record, env) => env.fighterName(record.fighter),
  toForm: (record) => {
    const out = xyToForm(record);
    if (out.patrol) out.patrol = slotsToForm(out.patrol);
    return out;
  },
  fromForm: (form) => {
    const out = xyFromForm(form);
    if (out.patrol) out.patrol = slotsFromForm(out.patrol);
    return out;
  },
  fields: (env) => [
    { name: 'fighter', label: 'Harcos', type: 'enum', required: true, options: fighterOptions(env) },
    positionSpec,
    facingField,
    { name: 'posture', label: 'Tartás', type: 'enum', enum: 'posture', default: 'standing' },
    { name: 'alertness', label: 'Éberség', type: 'enum', enum: 'guard_alertness', default: 50 },
    { name: 'patrol_wait_ms', label: 'Várakozás a pontokon (ms)', type: 'int', min: 0 },
    whenField('Megjelenés feltétele'),
    whenField('Eszméletlenül fekszik, ha', 'initial_body_when')
  ],
  blocks: [
    {
      name: 'patrol',
      label: 'Járőrútvonal',
      list: true,
      minItems: 2,
      create: (env, record) => {
        const next = env.neighbour(record.x, record.y) ?? [record.x, record.y];
        return [{ x: record.x, y: record.y, facing: record.facing }, { x: next[0], y: next[1], facing: record.facing }];
      },
      fields: () => slotFields()
    },
    pickpocketBlock
  ],
  create: (env, x, y) => {
    const used = new Set((env.scene.guards ?? []).map((g) => g.fighter));
    const free = env.fighters.filter((f) => !used.has(f.id));
    const chosen = free.find((f) => f.id === env.options.fighter)
      ?? free.find((f) => f.role === 'enemy' || f.role === 'boss')
      ?? free[0];
    if (!chosen) throw new Error('Nincs szabad harcos ezen a pályán. Illessz be egy NPC-t a tárból.');
    return { fighter: chosen.id, x, y, facing: env.options.facing ?? 's' };
  }
};

export function normaliseHails(npc, neighbour) {
  let changed = false;
  for (const hail of npc.hails ?? []) {
    if (hail.start === 'on_enter' && hail.cells !== undefined) {
      delete hail.cells;
      changed = true;
    } else if (hail.start === 'contact' && !hail.cells?.length) {
      hail.cells = [neighbour ?? [...npc.pos]];
      changed = true;
    }
  }
  return changed;
}

export const npc = {
  kind: 'npc',
  label: 'NPC',
  plural: 'NPC-k',
  glyph: 'N',
  color: '#2f8f5b',
  list: 'npcs',
  idKey: 'id',
  shape: 'pos',
  actor: true,
  refKind: 'npc',
  tools: { rename: 'rename', delete: 'delete', duplicate: 'duplicate' },
  title: (record, env) => env.fighterName(record.id),
  fields: (env) => [
    positionSpec,
    facingField,
    { name: 'posture', label: 'Tartás', type: 'enum', enum: 'posture', default: 'standing' },
    { name: 'dialogue_id', label: 'Alap párbeszéd', type: 'ref', ref: 'dialogue' },
    {
      name: 'dialogue_overrides',
      label: 'Feltételes párbeszédek',
      type: 'list',
      addLabel: '+ Feltételes párbeszéd',
      newItem: () => ({ when: { flag: 'uj_jelzo' }, dialogue_id: Object.keys(env.dialogues)[0] ?? '' }),
      fields: [
        { ...whenField('Ha'), required: true },
        { name: 'dialogue_id', label: 'Párbeszéd', type: 'ref', ref: 'dialogue', required: true }
      ]
    },
    {
      name: 'replaces',
      label: 'Helyettesített őr',
      type: 'enum',
      options: (env.scene.guards ?? []).map((guard) => ({
        value: guard.fighter,
        label: env.fighterName ? `${env.fighterName(guard.fighter)} (${guard.fighter})` : guard.fighter
      }))
    },
    {
      name: 'hails',
      label: 'Megszólítások',
      type: 'list',
      addLabel: '+ Megszólítás',
      newItem: () => ({ id: env.freshId('megszolitas'), start: 'on_enter' }),
      title: (item) => item.id || 'Megszólítás',
      fields: [
        { name: 'id', label: 'Azonosító', type: 'string', required: true },
        { name: 'start', label: 'Kezdés', type: 'enum', enum: 'hail_start', required: true },
        { name: 'cells', label: 'Érintési mezők', type: 'positions', visibleIf: { start: 'contact' } },
        whenField()
      ]
    },
    whenField('Megjelenés feltétele'),
    {
      name: 'service',
      label: 'Szolgáltatás',
      type: 'object',
      fields: [
        { name: 'kind', label: 'Fajta', type: 'enum', enum: 'service_kind', required: true },
        { name: 'price_per_ep', label: 'Ár Ép-nként', type: 'int', min: 1 },
        { name: 'price_factor', label: 'Árszorzó', type: 'json' },
        { name: 'stock', label: 'Készlet', type: 'json' },
        {
          name: 'heroes',
          label: 'Zsoldosok',
          type: 'list',
          addLabel: '+ Zsoldos',
          newItem: () => ({ hero: '', price: 0 }),
          fields: [
            { name: 'hero', label: 'Hős', type: 'ref', ref: 'character', required: true },
            { name: 'price', label: 'Ár (ezüst)', type: 'int', min: 0, required: true }
          ]
        }
      ]
    }
  ],
  blocks: [pickpocketBlock],
  create: (env, x, y) => {
    const dialogue = env.options.dialogue && env.dialogues[env.options.dialogue] ? env.options.dialogue : Object.keys(env.dialogues)[0];
    if (!dialogue) throw new Error('Előbb hozz létre egy párbeszédet a Párbeszédek nézetben.');
    return { id: env.freshId('npc'), pos: [x, y], facing: env.options.facing ?? 's', dialogue_id: dialogue };
  }
};
