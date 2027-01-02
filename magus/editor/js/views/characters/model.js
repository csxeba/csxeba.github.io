import { slugify } from '../../scopes.js';
import { focusElement } from '../../forms/common.js';

export const ATTRIBUTES = [
  ['strength', 'Erő'],
  ['endurance', 'Állóképesség'],
  ['speed', 'Gyorsaság'],
  ['dexterity', 'Ügyesség'],
  ['health', 'Egészség'],
  ['charisma', 'Karizma'],
  ['intelligence', 'Intelligencia'],
  ['willpower', 'Akaraterő'],
  ['astral', 'Asztrál'],
  ['perception', 'Érzékelés']
];

export const HM_VALUES = [['ke', 'KÉ'], ['te', 'TÉ'], ['ve', 'VÉ'], ['ce', 'CÉ']];

export const ROLES = [
  { value: 'hero', label: 'Hős' },
  { value: 'npc', label: 'NPC' },
  { value: 'enemy', label: 'Ellenfél' },
  { value: 'boss', label: 'Főellenfél' }
];

export const POOL_NAMES = { psi: 'Pszi', mana: 'Mana', grace: 'Kegy' };

const SKILL_GROUPS = [['harci', 'Harci'], ['vilagi', 'Világi'], ['alvilagi', 'Alvilági'], ['tudomanyos', 'Tudományos'], ['misztikus', 'Misztikus']];

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const fold = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const list = (value) => (Array.isArray(value) ? value : []);

export function takenIds(docs) {
  const taken = new Set(['custom']);
  const add = (records) => list(records).forEach((record) => record?.id && taken.add(record.id));
  add(docs['characters/heroes.json']);
  add(docs['characters/npcs.json']);
  for (const [id, doc] of Object.entries(docs)) {
    if (id.startsWith('campaigns/') && /\/characters\/(heroes|npcs)\.json$/.test(id)) add(doc);
  }
  for (const [id, doc] of Object.entries(docs)) {
    if (!id.endsWith('/mission.json') || !doc?.resources?.fighters) continue;
    add(docs[`${id.slice(0, -'mission.json'.length)}${doc.resources.fighters}`]);
  }
  return taken;
}

export function proposeId(name, prefix, taken) {
  const stem = slugify(name).replace(/-/g, '_') || 'karakter';
  const base = stem.startsWith(prefix) ? stem : `${prefix}${stem}`;
  if (!taken.has(base)) return base;
  let number = 2;
  while (taken.has(`${base}_${number}`)) number += 1;
  return `${base}_${number}`;
}

export const roleLabel = (role) => ROLES.find((r) => r.value === role)?.label ?? role ?? '';

export function listRows(records, reference, { query = '', sort = 'name' } = {}) {
  const wanted = fold(query.trim());
  const rows = list(records).filter((record) => record?.id).map((record) => ({
    id: record.id,
    name: record.name || record.id,
    level: record.level,
    className: reference?.classes?.[record.class]?.name ?? record.class ?? '',
    role: roleLabel(record.role)
  }));
  const found = wanted
    ? rows.filter((row) => fold(`${row.name} ${row.id} ${row.className} ${row.role}`).includes(wanted))
    : rows;
  const byName = (a, b) => a.name.localeCompare(b.name, 'hu');
  const order = {
    name: byName,
    level: (a, b) => (b.level ?? 0) - (a.level ?? 0) || byName(a, b),
    class: (a, b) => a.className.localeCompare(b.className, 'hu') || byName(a, b)
  };
  return found.sort(order[sort] ?? byName);
}

export function summarize(findings) {
  const serious = list(findings).filter((finding) => finding.severity !== 'info');
  if (!serious.length) return { count: 0, tone: null };
  return { count: serious.length, tone: serious.some((f) => f.severity === 'error') ? 'error' : 'warning' };
}

export function fieldKeyFor(path, known) {
  for (let length = path.length; length > 0; length -= 1) {
    const key = path.slice(0, length).join('.');
    if (known.has(key)) return key;
  }
  return null;
}

export function focusField(root, path) {
  const rows = [...root.querySelectorAll('[data-field]')];
  const key = fieldKeyFor(path, new Set(rows.map((row) => row.dataset.field)));
  return focusElement(root, rows.find((row) => row.dataset.field === key));
}

export function formKey(doc, id) {
  return `form:${doc}:${id}`;
}

export function attributeSum(attributes) {
  return ATTRIBUTES.reduce((sum, [key]) => sum + (Number.isInteger(attributes?.[key]) ? attributes[key] : 0), 0);
}

export function skillGroups(reference) {
  const skills = Object.entries(reference?.skills ?? {})
    .filter(([, skill]) => skill.kind !== 'weapon_slot')
    .map(([id, skill]) => ({ id, ...skill }));
  const known = new Set(SKILL_GROUPS.map(([id]) => id));
  const groups = [...SKILL_GROUPS, ...[...new Set(skills.map((s) => s.group))].filter((g) => !known.has(g)).map((g) => [g, g])];
  return groups
    .map(([id, title]) => ({ id, title, skills: skills.filter((s) => s.group === id).sort((a, b) => a.name.localeCompare(b.name, 'hu')) }))
    .filter((group) => group.skills.length);
}

function classSchools(record, reference) {
  const definition = reference?.classes?.[record.class];
  if (!definition) return [];
  const schools = Object.keys(definition.power_schools ?? {});
  if (record.god && list(definition.gods).includes(record.god) && reference.schools?.[record.god]) schools.push(record.god);
  return schools;
}

export function allowedSchools(record, reference) {
  return [...new Set([...classSchools(record, reference), ...Object.keys(record.powers?.schools ?? {})])];
}

export function recommendedPools(record, reference) {
  return reference.classes[record.class]?.per_level?.recommended_pools ?? {};
}

export function needsPowers(record, reference) {
  const definition = reference?.classes?.[record.class];
  return Boolean(
    record.powers || record.pool_bonus || record.school_since || record.pools_override
    || Object.keys(definition?.power_schools ?? {}).length || list(definition?.gods).length
  );
}

export function dropSchool(record, id, reference) {
  const powers = isObject(record.powers) ? record.powers : {};
  delete powers.schools?.[id];
  for (const holder of [powers, record]) {
    if (!Array.isArray(holder.school_since)) continue;
    holder.school_since = holder.school_since.filter(([school]) => school !== id);
    if (!holder.school_since.length) delete holder.school_since;
  }
  const pool = reference?.schools?.[id]?.pool;
  if (pool && !Object.keys(powers.schools ?? {}).some((other) => reference.schools[other]?.pool === pool)) {
    delete powers.pools?.[pool];
    delete record.pool_bonus?.[pool];
    if (record.pool_bonus && !Object.keys(record.pool_bonus).length) delete record.pool_bonus;
  }
  if (!Object.keys(powers.schools ?? {}).length && !Object.keys(powers.pools ?? {}).length && !powers.school_since) delete record.powers;
}

export function sinceList(record) {
  const stored = record?.school_since ?? record?.powers?.school_since;
  if (Array.isArray(stored)) return stored.map(([school, degree, level]) => ({ school, degree, level }));
  return Object.entries(record?.powers?.schools ?? {}).flatMap(([school, degree]) =>
    Array.from({ length: degree }, (_, index) => ({ school, degree: index + 1, level: 1 }))
  );
}

export function nextSince(entries, schools) {
  const used = new Set(list(entries).map((entry) => (Array.isArray(entry)
    ? `${entry[0]}\u0000${entry[1]}`
    : `${entry.school}\u0000${entry.degree}`)));
  for (const [school, degree] of Object.entries(schools ?? {})) {
    for (let value = 1; value <= degree; value += 1) {
      if (!used.has(`${school}\u0000${value}`)) return { school, degree: value, level: 1 };
    }
  }
  return null;
}

export function weaponChange(before, after, weapons) {
  const next = after.map((slot, index) => {
    const copy = { ...slot };
    const kind = weapons?.[slot.weapon]?.kind;
    if (kind === 'melee' && copy.count !== null) delete copy.count;
    if (kind === 'thrown' && before[index]?.weapon !== slot.weapon) copy.count ??= 1;
    return copy;
  });
  const shape = (slots) => JSON.stringify(slots.map((slot) => slot.weapon));
  return { weapons: next, structural: shape(before) !== shape(next) };
}

const signed = (value) => (value > 0 ? `+${value}` : String(value));

export function sheetSections(sheet) {
  const combat = {
    columns: ['Alap', 'Fegyver', 'Képz.', 'Páncél', 'Egyéb'],
    rows: HM_VALUES.filter(([key]) => sheet.combat_values?.[key]).map(([key, label]) => {
      const value = sheet.combat_values[key];
      return { label, parts: [value.base, ...[value.weapon, value.skill, value.armor_mgt, value.status].map(signed)], total: value.total };
    })
  };
  const groups = [];
  const add = (title, rows) => rows.length && groups.push({ title, rows });
  add('Életerő', [['Ép', sheet.max_ep], ['Fp', sheet.max_fp]].filter(([, value]) => value !== undefined));
  const hands = sheet.hands ?? {};
  const held = [['Fő kéz', hands.main], ['Másik kéz', hands.off]].filter(([, weapon]) => weapon).map(([label, weapon]) => [
    label, `${weapon.name}, sebzés ${weapon.damage}, ${weapon.action_cost} cselekedet`
  ]);
  if (hands.shield) held.push(['Pajzs', `${hands.shield.name}, VÉ ${signed(hands.shield.ve)}, MGT ${hands.shield.mgt}`]);
  if (sheet.armor) held.push(['Páncél', `${sheet.armor.name}, SFÉ ${sheet.armor.sfe}, MGT ${sheet.armor.mgt}`]);
  add('Felszerelés', held);
  add('Módosult tulajdonságok', list(sheet.attributes).filter((a) => a.base !== a.modified).map((a) => [a.name, `${a.base} → ${a.modified}`]));
  add('Pontkészletek', list(sheet.powers?.pools).map((pool) => [
    pool.label,
    pool.bought !== undefined
      ? `${pool.max} (fokbónusz ${pool.degree_bonus ?? 0}, vásárolt ${pool.bought})`
      : pool.max
  ]));
  add('Ismert képességek', list(sheet.powers?.known).map((power) => [power.name, power.cost_label ?? '']));
  return { combat, groups };
}

const FIELD_NAMES = {
  level: 'Szint', fp_per_level_bought: 'Szintenként vett Fp', fp_bonus: 'Fp bónusz', subclass: 'Alkaszt', school_since: 'Iskolák tanulási szintje'
};

export function changeLines(changes, reference) {
  const lines = [];
  const shown = (value) => (value === undefined || value === null || value === '' ? '—' : value);
  const compare = (label, old, next) => {
    if (JSON.stringify(old) !== JSON.stringify(next)) lines.push(`${label}: ${shown(old)} → ${shown(next)}`);
  };
  const each = (old, next, label) => {
    const before = isObject(old) ? old : {};
    const after = isObject(next) ? next : {};
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) compare(label(key), before[key], after[key]);
  };
  const sinceEntries = (value) => new Map(list(value).map((entry) => {
    const [school, degree, level] = Array.isArray(entry) ? entry : [entry.school, entry.degree, entry.level];
    return [`${school}\u0000${degree}`, { school, degree, level }];
  }));
  const sinceLines = (old, next) => {
    const before = sinceEntries(old);
    const after = sinceEntries(next);
    for (const key of new Set([...before.keys(), ...after.keys()])) {
      const from = before.get(key)?.level;
      const to = after.get(key)?.level;
      if (from === to) continue;
      const entry = before.get(key) ?? after.get(key);
      const name = reference?.schools?.[entry.school]?.name ?? entry.school;
      lines.push(`${name} ${entry.degree}. fok: ${shown(to ?? from)}. szinttől`);
    }
  };
  const slotFields = { weapon: 'fegyvere', count: 'darabszáma' };
  const attributes = Object.fromEntries(ATTRIBUTES);
  const hm = Object.fromEntries(HM_VALUES);
  const skillLabel = (key) => {
    const [prefix, suffix] = String(key).split(':');
    if (prefix === 'fegyverhasznalat') {
      const weapon = reference?.weapons?.[suffix];
      if (weapon) return `${weapon.name} fegyverfoka`;
      const group = reference?.weapon_groups?.[suffix];
      if (group) return `${group.name} (csoport)`;
    }
    if (prefix === 'harcmuveszet') {
      const weapon = reference?.weapons?.[suffix];
      return `${weapon?.name ?? suffix} harcművészete`;
    }
    if (key === 'pusztakezes_harc') return 'Pusztakezes harc';
    return reference?.skills?.[key]?.name ?? key;
  };
  for (const { field, old, new: next } of changes) {
    if (field === 'attributes') each(old, next, (key) => attributes[key] ?? key);
    else if (field === 'hm') each(old, next, (key) => `${hm[key] ?? key} módosító`);
    else if (field === 'skills') each(old, next, skillLabel);
    else if (field === 'pool_bonus') each(old, next, (key) => `${POOL_NAMES[key] ?? key} többlet`);
    else if (field === 'powers') {
      each(old?.schools, next?.schools, (key) => `${reference?.schools?.[key]?.name ?? key} iskola foka`);
      each(old?.pools, next?.pools, (key) => `${POOL_NAMES[key] ?? key} pontok`);
      sinceLines(old?.school_since, next?.school_since);
    } else if (field === 'weapons') {
      const before = list(old);
      const after = list(next);
      for (let index = 0; index < Math.max(before.length, after.length); index += 1) {
        const oldSlot = isObject(before[index]) ? before[index] : {};
        const newSlot = isObject(after[index]) ? after[index] : {};
        const weaponId = newSlot.weapon ?? oldSlot.weapon;
        const name = reference?.weapons?.[weaponId]?.name ?? weaponId ?? `${index + 1}. fegyver`;
        for (const key of new Set([...Object.keys(oldSlot), ...Object.keys(newSlot)])) {
          if (JSON.stringify(oldSlot[key]) === JSON.stringify(newSlot[key])) continue;
          const value = (item) => (key === 'weapon' ? reference?.weapons?.[item]?.name ?? item : shown(item));
          lines.push(`${name} ${slotFields[key] ?? key}: ${value(oldSlot[key])} → ${value(newSlot[key])}`);
        }
      }
    } else if (field === 'school_since') sinceLines(old, next);
    else compare(FIELD_NAMES[field] ?? field, old, next);
  }
  return lines;
}
