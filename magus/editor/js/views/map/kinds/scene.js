import { effectsField } from './common.js';

export const sceneFields = [
  { name: 'name', label: 'Jelenet neve', type: 'string', required: true },
  { name: 'lighting', label: 'Megvilágítás', type: 'enum', enum: 'lighting', default: 'day' },
  {
    name: 'lighting_when',
    label: 'Feltételes megvilágítás',
    type: 'list',
    addLabel: '+ Szabály',
    newItem: () => ({ when: { flag: '' }, lighting: 'night' }),
    title: (item) => item.lighting || 'Szabály',
    fields: () => [
      { name: 'when', label: 'Feltétel', type: 'condition', required: true },
      { name: 'lighting', label: 'Megvilágítás', type: 'enum', enum: 'lighting', required: true }
    ]
  },
  { name: 'architecture', label: 'Építészet', type: 'enum', enum: 'architecture' },
  { name: 'backdrop', label: 'Háttércsata', type: 'enum', enum: 'backdrop' },
  { name: 'terrain', label: 'Talaj (lopakodáshoz)', type: 'enum', enum: 'terrain', default: 'none' },
  { name: 'sight_range', label: 'Hősök látótávja (üres: a küldetésé)', type: 'int', min: 1 },
  { name: 'reset_on_alert', label: 'Riadónál újraindul', type: 'bool', default: false },
  effectsField('on_enter', 'Belépéskor történik')
];

export const SCENE_SPECIAL_KEYS = ['id', 'map', 'tile_legend', 'shadow_cells', 'sanctuaries', 'sanctuary'];

export function sanctuaryState(scene) {
  if (scene.sanctuary === undefined || scene.sanctuary === null) return { on: false, mode: 'none', amount: 1 };
  const refill = scene.sanctuary.pszi_refill;
  if (refill === undefined) return { on: true, mode: 'none', amount: 1 };
  return refill === 'full' ? { on: true, mode: 'full', amount: 1 } : { on: true, mode: 'number', amount: refill };
}

export function sanctuaryValue({ on, mode, amount }) {
  if (!on) return undefined;
  if (mode === 'full') return { pszi_refill: 'full' };
  return mode === 'number' ? { pszi_refill: Math.max(1, Math.trunc(amount) || 1) } : {};
}
