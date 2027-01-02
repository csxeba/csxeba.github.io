import { effectsField, whenField } from './common.js';

function speakerOptions(env) {
  const options = [];
  for (const guard of env.scene.guards ?? []) {
    options.push({
      value: guard.fighter,
      label: env.fighterName ? `${env.fighterName(guard.fighter)} (${guard.fighter})` : guard.fighter
    });
  }
  for (const npc of env.scene.npcs ?? []) {
    if (options.some((option) => option.value === npc.id)) continue;
    options.push({
      value: npc.id,
      label: env.fighterName ? `${env.fighterName(npc.id)} (${npc.id})` : npc.id
    });
  }
  return options;
}

export const conversation = {
  kind: 'conversation',
  label: 'Beszélgetés',
  plural: 'Beszélgetések',
  glyph: 'B',
  color: '#7a6cc8',
  list: 'conversations',
  idKey: 'id',
  shape: 'none',
  refKind: 'conversation',
  tools: { rename: 'rename', delete: 'delete' },
  title: (record) => record.id,
  fields: (env) => [
    {
      name: 'speakers',
      label: 'Beszélők',
      type: 'strings',
      required: true,
      addLabel: '+ Beszélő',
      options: speakerOptions(env)
    },
    { name: 'radius', label: 'Hallótáv (mező)', type: 'int', min: 1, required: true, default: 6 },
    whenField('Beszélgetés feltétele'),
    {
      name: 'lines',
      label: 'Sorok',
      type: 'list',
      required: true,
      minItems: 1,
      minMessage: 'Legalább egy sor kell.',
      addLabel: '+ Sor',
      newItem: () => ({
        speaker: (env.scene.guards ?? [])[0]?.fighter ?? (env.scene.npcs ?? [])[0]?.id ?? '',
        text: 'Új sor.'
      }),
      title: (item, index) => {
        const speaker = item?.speaker ? `${item.speaker}: ` : '';
        const text = typeof item?.text === 'string' ? item.text : '';
        return `${speaker}${text}`.slice(0, 48) || `${index + 1}. sor`;
      },
      fields: () => [
        { name: 'speaker', label: 'Beszélő', type: 'enum', options: speakerOptions(env), required: true },
        { name: 'text', label: 'Szöveg', type: 'text', required: true },
        effectsField('effects', 'Hatások')
      ]
    }
  ],
  blocks: [],
  create: (env) => ({
    id: env.freshId('beszelgetes'),
    speakers: [],
    radius: 6,
    lines: []
  })
};
