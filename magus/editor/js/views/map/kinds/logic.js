import { effectsField, fighterOptions, whenField } from './common.js';

const INTENTS = [
  { value: 'draw_ranged', label: 'Távolsági fegyver elővétele' },
  { value: 'ranged', label: 'Távolsági támadás' },
  { value: 'charge', label: 'Roham' }
];

const GOAL_KINDS = [
  { value: 'defeat_all', label: 'Minden ellenfél legyőzése' },
  { value: 'survive', label: 'Kitartás adott körig' },
  { value: 'reach', label: 'Mező elérése' },
  { value: 'use', label: 'Kar használata' }
];

const WAVE_SIDES = [
  { value: 'enemy', label: 'Ellenséges' },
  { value: 'ally', label: 'Szövetséges erősítés' }
];

const INTERVENER_SIDES = [
  { value: 'enemy', label: 'Ellenséges' },
  { value: 'ally', label: 'Szövetséges' }
];

const INTERVENER_KINDS = [
  { value: 'gate', label: 'Kapu nyitása' },
  { value: 'word', label: 'Szó kimondása' }
];

const npcOptions = (env) => (env.scene.npcs ?? []).map((npc) => ({
  value: npc.id,
  label: env.fighterName ? `${env.fighterName(npc.id)} (${npc.id})` : npc.id
}));

const guardOptions = (env) => (env.scene.guards ?? []).map((guard) => ({
  value: guard.fighter,
  label: env.fighterName ? env.fighterName(guard.fighter) : guard.fighter
}));

const leverOptions = (env) => (env.scene.interactables ?? [])
  .filter((item) => item.kind === 'lever' || item.kind === 'trap_lever')
  .map((item) => ({ value: item.id, label: item.name || item.id }));

const GATE_FLAGS = [
  ['block_interact', 'Interakció tiltása'],
  ['block_exit', 'Kijárat tiltása'],
  ['block_sprint', 'Futás tiltása'],
  ['block_enter_combat', 'Harcindítás tiltása'],
  ['block_attack', 'Támadás tiltása'],
  ['require_adjacent_ambush', 'Csak szomszédos rajtaütés']
];

function normaliseIntervenerValue(intervener) {
  if (!intervener || !Array.isArray(intervener.actions)) return intervener;
  let changed = false;
  const actions = intervener.actions.map((action) => {
    if (!action || typeof action !== 'object') return action;
    const keys = action.kind === 'gate'
      ? ['round', 'kind', 'label', 'cells', 'members']
      : ['round', 'kind', 'label', 'area', 'strength', 'fp'];
    if (!Object.keys(action).some((key) => !keys.includes(key))) return action;
    changed = true;
    return Object.fromEntries(keys.filter((key) => action[key] !== undefined).map((key) => [key, action[key]]));
  });
  return changed ? { ...intervener, actions } : intervener;
}

function normaliseIntervenerRecord(record) {
  if (!record || typeof record !== 'object') return record;
  const next = normaliseIntervenerValue(record.intervener);
  return next === record.intervener ? record : { ...record, intervener: next };
}

export const encounter = {
  kind: 'encounter',
  label: 'Harci esemény',
  plural: 'Harci események',
  glyph: '⚔',
  color: '#d15858',
  list: 'encounters',
  idKey: 'id',
  shape: 'none',
  refKind: 'encounter',
  tools: { rename: 'rename', delete: 'delete' },
  title: (record) => record.id,
  toForm: (record) => record,
  fromForm: normaliseIntervenerRecord,
  fields: (env) => [
    { name: 'enemies', label: 'Ellenfelek', type: 'strings', required: true, addLabel: '+ Ellenfél', options: fighterOptions(env) },
    { name: 'allies', label: 'Szövetségesek', type: 'strings', addLabel: '+ Szövetséges', options: guardOptions(env) },
    {
      name: 'goals',
      label: 'Győzelmi célok',
      type: 'list',
      helpKey: 'goals',
      addLabel: '+ Cél',
      newItem: () => ({ kind: 'defeat_all' }),
      title: (item) => GOAL_KINDS.find((k) => k.value === item.kind)?.label ?? 'Cél',
      fields: (env) => [
        { name: 'kind', label: 'Cél típusa', type: 'enum', options: GOAL_KINDS, required: true, helpKey: 'goal-kinds' },
        { name: 'label', label: 'Felirat', type: 'string' },
        { name: 'rounds', label: 'Körök száma', type: 'int', min: 1, visibleIf: { kind: ['survive', 'use'] } },
        { name: 'cells', label: 'Célmezők', type: 'positions', visibleIf: { kind: 'reach' } },
        { name: 'target', label: 'Kar', type: 'enum', options: leverOptions(env), visibleIf: { kind: 'use' } },
        whenField('Megjelenés feltétele')
      ]
    },
    {
      name: 'waves',
      label: 'Hullámok',
      type: 'list',
      helpKey: 'waves',
      addLabel: '+ Hullám',
      newItem: () => ({ id: env.freshId('hullam'), round: 2, side: 'enemy', members: [] }),
      title: (item) => item.id || 'Hullám',
      fields: (env) => [
        { name: 'id', label: 'Azonosító', type: 'string', required: true },
        { name: 'round', label: 'Érkezés köre', type: 'int', min: 2, required: true },
        { name: 'side', label: 'Oldal', type: 'enum', options: WAVE_SIDES, required: true },
        { name: 'members', label: 'Tagok', type: 'strings', required: true, addLabel: '+ Tag', options: guardOptions(env) },
        { name: 'cells', label: 'Belépő mezők', type: 'positions' },
        { name: 'label', label: 'Jelzés szövege', type: 'string' }
      ]
    },
    {
      name: 'aids',
      label: 'Segítségnyújtások',
      type: 'list',
      addLabel: '+ Segítség',
      newItem: () => ({ id: env.freshId('segitseg'), round: 2, side: 'ally', heal_fp: '1k6', message: '' }),
      title: (item) => item.id || 'Segítség',
      fields: () => [
        { name: 'id', label: 'Azonosító', type: 'string', required: true },
        { name: 'round', label: 'Köre', type: 'int', min: 1, required: true },
        { name: 'side', label: 'Oldal', type: 'enum', options: WAVE_SIDES, required: true },
        { name: 'heal_fp', label: 'Gyógyítás (kocka)', type: 'string', required: true },
        { name: 'message', label: 'Üzenet', type: 'text', required: true },
        whenField('Feltétel')
      ]
    },
    { name: 'surprise_allowed', label: 'Rajtaütés lehetséges', type: 'bool', default: false },
    { name: 'start', label: 'Kezdés', type: 'enum', enum: 'encounter_start', default: 'contact' },
    { name: 'trigger', label: 'Kiváltás', type: 'enum', enum: 'encounter_trigger', default: 'any' },
    whenField(),
    effectsField('on_start', 'Kezdéskor'),
    effectsField('on_victory', 'Győzelemkor')
  ],
  blocks: [
    {
      name: 'surrender_rule',
      label: 'Megadás',
      available: (env, record) => ((record.enemies?.length ?? 0) < 2 ? 'A megadáshoz legalább két ellenfél kell.' : null),
      create: (env, record) => ({
        remaining_fighter: record.enemies?.at(-1) ?? '',
        when_ally_incapacitated: record.enemies?.[0] ?? '',
        dialogue_id: Object.keys(env.dialogues)[0] ?? ''
      }),
      fields: () => [
        { name: 'remaining_fighter', label: 'Aki megadja magát', type: 'ref', ref: 'fighter', required: true },
        { name: 'when_ally_incapacitated', label: 'Ha ez a társa kiesik', type: 'ref', ref: 'fighter', required: true },
        { name: 'dialogue_id', label: 'Párbeszéd', type: 'ref', ref: 'dialogue', required: true },
        effectsField('effects', 'Hatások')
      ]
    },
    {
      name: 'intervener',
      label: 'Beavatkozó',
      helpKey: 'intervener',
      available: (env) => ((env.scene.npcs?.length ?? 0) ? null : 'A beavatkozóhoz előbb NPC kell a jelenetben.'),
      normalise: normaliseIntervenerValue,
      create: (env) => ({
        npc: env.scene.npcs?.[0]?.id ?? '',
        side: 'enemy',
        actions: [{
          round: 2,
          kind: 'word',
          label: 'Szó a hősök ellen',
          area: { center: 'nearest_hero', radius: 1 },
          strength: 20,
          fp: '1k6'
        }],
        farewell: 'A beavatkozó eltűnik a két sík között.'
      }),
      fields: (env) => [
        { name: 'npc', label: 'NPC', type: 'enum', options: npcOptions(env), required: true },
        { name: 'side', label: 'Oldal', type: 'enum', options: INTERVENER_SIDES, required: true },
        {
          name: 'actions',
          label: 'Beavatkozások',
          type: 'list',
          required: true,
          minItems: 1,
          addLabel: '+ Beavatkozás',
          newItem: () => ({ round: 2, kind: 'gate', label: 'Kapu nyílik', cells: [], members: [] }),
          title: (item) => item.label || 'Beavatkozás',
          fields: () => [
            { name: 'round', label: 'Kör', type: 'int', min: 2, required: true },
            { name: 'kind', label: 'Fajta', type: 'enum', options: INTERVENER_KINDS, required: true },
            { name: 'label', label: 'Felirat', type: 'string', required: true },
            { name: 'cells', label: 'Kapu mezői', type: 'positions', visibleIf: { kind: 'gate' } },
            { name: 'members', label: 'Kapu tagjai', type: 'strings', addLabel: '+ Tag', options: guardOptions(env), visibleIf: { kind: 'gate' } },
            {
              name: 'area',
              label: 'Terület',
              type: 'object',
              visibleIf: { kind: 'word' },
              fields: [
                { name: 'center', label: 'Középpont', type: 'center', required: true },
                { name: 'radius', label: 'Sugár', type: 'int', min: 1, required: true }
              ]
            },
            { name: 'strength', label: 'Erősség', type: 'int', min: 1, visibleIf: { kind: 'word' } },
            { name: 'fp', label: 'Pszi-fogyás (kocka)', type: 'string', visibleIf: { kind: 'word' } }
          ]
        },
        { name: 'farewell', label: 'Búcsúszöveg', type: 'text', required: true },
        { name: 'untouchable', label: 'Miért nem célozható', type: 'string' }
      ]
    }
  ],
  create: (env) => {
    const guards = env.scene.guards ?? [];
    const covered = new Set((env.scene.encounters ?? []).flatMap((e) => [
      ...(e.enemies ?? []),
      ...(e.allies ?? []),
      ...(e.waves ?? []).flatMap((wave) => wave.members ?? []),
      ...(e.intervener?.actions ?? []).flatMap((action) => action.members ?? [])
    ]));
    if (guards.length) {
      const enemy = guards.map((g) => g.fighter).find((id) => !covered.has(id));
      if (!enemy) throw new Error('Minden őr benne van már egy harci eseményben. Előbb tegyél le új őrt.');
      return { id: env.freshId('harc'), enemies: [enemy] };
    }
    const enemy = env.fighters.find((f) => f.role === 'enemy')?.id ?? env.fighters[0]?.id;
    if (!enemy) throw new Error('Nincs harcos a küldetésben. Illessz be egy NPC-t a tárból.');
    return { id: env.freshId('harc'), enemies: [enemy] };
  }
};

export const guide = {
  kind: 'guide',
  label: 'Útmutató lépés',
  plural: 'Útmutató lépések',
  glyph: '?',
  color: '#8fb8c8',
  list: 'guides',
  idKey: 'id',
  shape: 'none',
  tools: {},
  title: (record) => record.title || record.id,
  fields: (env) => [
    { name: 'title', label: 'Cím', type: 'string', required: true },
    { name: 'text', label: 'Szöveg', type: 'text', required: true },
    {
      name: 'complete_on',
      label: 'Teljesül, ha',
      type: 'object',
      required: true,
      fields: [
        { name: 'event', label: 'Esemény', type: 'enum', enum: 'guide_event', required: true },
        { name: 'target', label: 'Célpont (azonosító)', type: 'string' },
        { name: 'weapon', label: 'Fegyver', type: 'ref', ref: 'weapon' },
        { name: 'hero', label: 'Hős', type: 'ref', ref: 'fighter' },
        { name: 'name', label: 'Jelző neve', type: 'string' },
        { name: 'tier', label: 'Fokozat', type: 'enum', enum: 'potion_tier' }
      ]
    },
    { name: 'optional', label: 'Kihagyható', type: 'bool', default: false },
    whenField(),
    {
      name: 'highlight',
      label: 'Kiemelés',
      type: 'object',
      fields: [
        { name: 'ui', label: 'Felületi elemek', type: 'strings', options: env.reference?.enums?.guide_ui ?? [], addLabel: '+ Elem' },
        { name: 'cells', label: 'Mezők', type: 'positions' },
        { name: 'fighter', label: 'Harcos', type: 'ref', ref: 'fighter' }
      ]
    }
  ],
  blocks: [
    {
      name: 'gate',
      label: 'Korlátozás a lépés alatt',
      create: () => ({ reason: 'Előbb teljesítsd az útmutató lépését.' }),
      fields: () => [
        { name: 'reason', label: 'Indoklás a játékosnak', type: 'string', required: true },
        ...GATE_FLAGS.map(([name, label]) => ({ name, label, type: 'bool', default: false })),
        { name: 'combat_intent', label: 'Kötelező harci szándék', type: 'enum', options: INTENTS }
      ]
    }
  ],
  create: (env) => ({ id: env.freshId('lepes'), title: 'Új lépés', text: 'Ide kerül az útmutatás.', complete_on: { event: 'ack' } })
};
