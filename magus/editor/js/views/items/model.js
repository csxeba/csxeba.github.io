export const ITEM_KINDS = [
  { value: 'note', label: 'Jegyzet' },
  { value: 'quest', label: 'Küldetéstárgy' },
  { value: 'key', label: 'Kulcs' },
  { value: 'tool', label: 'Eszköz' },
  { value: 'food', label: 'Étel' },
  { value: 'drink', label: 'Ital' },
  { value: 'trophy', label: 'Trófea' },
  { value: 'weapon', label: 'Fegyver' }
];

export const WEAPON_KINDS = [
  { value: 'melee', label: 'Közelharci' },
  { value: 'ranged', label: 'Távolsági' },
  { value: 'thrown', label: 'Dobott' }
];

export const DAMAGE_TYPES = [
  { value: 'slash', label: 'Vágó' },
  { value: 'pierce', label: 'Szúró' },
  { value: 'blunt', label: 'Zúzó' }
];

export const STATUS_SCOPES = [
  { value: 'mission', label: 'Küldetés' },
  { value: 'combat', label: 'Harc' },
  { value: 'combat_or_mission', label: 'Harc vagy küldetés' }
];

export const MODIFIER_KEYS = ['ke', 'te', 've', 'ce', 'strength', 'endurance'];

const DICE = /^\p{Nd}+k\p{Nd}+(?:[+-]\p{Nd}+)?(?![\s\S])/u;

export function slugId(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function proposeId(base, taken) {
  const stem = slugId(base) || 'uj';
  let candidate = stem;
  let n = 2;
  while (taken.has(candidate)) {
    candidate = `${stem}_${n}`;
    n += 1;
  }
  return candidate;
}

export function damageText({ count, sides, bonus }) {
  const tail = bonus > 0 ? `+${bonus}` : bonus < 0 ? `${bonus}` : '';
  return `${count}k${sides}${tail}`;
}

export function weaponFromTemplate(ref, id) {
  const record = {
    id,
    name: ref.name,
    action_cost: ref.action_cost,
    damage: damageText(ref.damage),
    ke: ref.ke,
    te: ref.te,
    ve: ref.ve,
    damage_type: ref.damage_type,
    kind: ref.kind,
    source: ref.source
  };
  if (ref.size_category !== null && ref.size_category !== undefined) record.size_category = ref.size_category;
  if (ref.ce) record.ce = ref.ce;
  if (ref.range !== null && ref.range !== undefined) record.range = ref.range;
  if (ref.exploding) record.exploding = true;
  if (ref.falloff) record.falloff = true;
  if (ref.on_hit_status) record.on_hit_effect = { status: ref.on_hit_status, trigger: 'any_damage', description: '' };
  if (ref.hands && ref.hands !== 1) record.hands = ref.hands;
  if (ref.anat_akhan_only) record.anat_akhan_only = true;
  if (ref.one_hand_strength !== null && ref.one_hand_strength !== undefined) record.one_hand_strength = ref.one_hand_strength;
  if (ref.unarmed) record.unarmed = true;
  if (ref.martial) record.martial = true;
  if (ref.weapon_group) record.weapon_group = ref.weapon_group;
  return record;
}

export function isDiceText(text) {
  return DICE.test(text);
}

export function weaponTemplates(reference) {
  return Object.entries(reference?.weapons ?? {})
    .map(([id, weapon]) => ({ id, name: weapon.name, label: `Alap: ${capital(weapon.name)}`, weapon }))
    .sort((a, b) => a.name.localeCompare(b.name, 'hu'));
}

function capital(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}
