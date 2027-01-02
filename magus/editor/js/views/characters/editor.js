import { el, button } from '../../dom.js';
import { fieldForm } from '../../forms/index.js';
import {
  ATTRIBUTES, HM_VALUES, POOL_NAMES, ROLES, allowedSchools, attributeSum, dropSchool, formKey, needsPowers, nextSince, recommendedPools, sinceList, skillGroups, weaponChange
} from './model.js';
import { lookFields, lookValues, setLookField, setModel } from './look.js';

const HANDLED = new Set([
  'id', 'name', 'role', 'race', 'class', 'subclass', 'god', 'clan', 'level', 'handedness', 'bio', 'initial_status_effects',
  'appearance', 'attributes', 'hm', 'fp_per_level_bought', 'fp_bonus', 'skills', 'weapons', 'armor', 'shield',
  'powers', 'pool_bonus', 'pools_override', 'school_since', 'backgrounds', 'homeland', 'religion'
]);
const CHOICES = new Set(['enum', 'bool', 'ref']);

const degrees = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => ({ value: from + i, label: `${from + i}. fok` }));
const named = (records) => Object.entries(records ?? {}).map(([value, record]) => ({ value, label: record.name ?? value }));
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function put(target, name, value) {
  if (value === undefined) delete target[name];
  else target[name] = value;
}

function putNested(record, key, name, value) {
  const nested = isObject(record[key]) ? record[key] : {};
  put(nested, name, value);
  if (Object.keys(nested).length) record[key] = nested;
  else delete record[key];
}

function card(key, title, ...nodes) {
  const box = el('section', { className: 'card ch-card', 'data-key': key });
  const head = el('div', { className: 'ch-card-head' });
  head.append(el('h3', { className: 'card-title' }, title));
  box.append(head, ...nodes);
  return box;
}

function form(ctx, fields, value, apply, prefix, className = '') {
  const root = fieldForm({ fields, value, ctx, onChange: (next, name) => apply(name, next[name]) });
  for (const row of root.querySelectorAll(':scope > .f-field, :scope > .f-unknown')) row.dataset.field = `${prefix}${row.dataset.key}`;
  if (className) root.classList.add(...className.split(' '));
  return root;
}

function only(record, fields) {
  const names = new Set(fields.map((field) => field.name));
  return Object.fromEntries(Object.entries(record).filter(([key, value]) => names.has(key) && value !== null));
}

function direct(ctx, record, write, fields, className = '') {
  const types = Object.fromEntries(fields.map((field) => [field.name, field.type]));
  return form(ctx, fields, only(record, fields), (name, value) => {
    write(`${fields.find((field) => field.name === name).label} módosítása`, (target) => put(target, name, value), {
      choice: CHOICES.has(types[name]),
      redraw: ['class', 'god'].includes(name),
      preview: name === 'armor'
    });
  }, '', className);
}

function baseCard({ ctx, record, write, actions }) {
  const reference = ctx.store.reference;
  const idRow = el('div', { className: 'ch-id', 'data-field': 'id' });
  idRow.append(el('span', { className: 'f-label' }, 'Azonosító'), el('code', {}, record.id), button('Átnevezés…', actions.rename, 'btn btn-sm btn-ghost'));
  const classDef = reference.classes[record.class];
  const fields = [
    { name: 'name', label: 'Név', type: 'string', required: true },
    { name: 'role', label: 'Szerep', type: 'enum', options: ROLES },
    { name: 'race', label: 'Faj', type: 'enum', options: reference.enums.race, default: 'ember' },
    { name: 'class', label: 'Kaszt', type: 'enum', options: named(reference.classes) },
    { name: 'subclass', label: 'Alkaszt', type: 'string' },
    { name: 'god', label: 'Isten', type: 'enum', options: named(reference.gods), visibleIf: () => Boolean(classDef?.gods?.length || record.god) },
    { name: 'homeland', label: 'Szülőföld', type: 'enum', options: reference.enums?.homeland ?? [] },
    { name: 'religion', label: 'Vallás', type: 'enum', options: reference.enums?.religion ?? [] },
    { name: 'clan', label: 'Klán', type: 'string' },
    { name: 'level', label: 'Szint', type: 'int', required: true, min: 1, max: reference.levels.max },
    { name: 'handedness', label: 'Kezesség', type: 'enum', options: reference.enums.handedness, required: true }
  ];
  const level = button('Szint módosítása…', actions.level, 'btn btn-sm btn-ghost ch-level');
  level.disabled = !(record.level < reference.levels.max);
  level.title = level.disabled ? 'A karakter már a legmagasabb szintű.' : 'Magasabb szintre emelés a motor javaslatával';
  const bio = direct(ctx, record, write, [{ name: 'bio', label: 'Leírás', type: 'text' }]);
  const stunned = list(record.initial_status_effects);
  const status = form(ctx, [{ name: 'stunned', label: 'Kábultan kezd', type: 'bool' }], stunned.includes('kabult') ? { stunned: true } : {}, (name, value) => {
    write('Kezdő állapot módosítása', (target) => {
      const rest = list(target.initial_status_effects).filter((effect) => effect !== 'kabult');
      const next = value ? [...rest, 'kabult'] : rest;
      put(target, 'initial_status_effects', next.length ? next : undefined);
    }, { choice: true });
  }, '');
  status.dataset.field = 'initial_status_effects';
  const appearance = form(ctx, [{ name: 'model', label: '3D modell', type: 'enum', options: Object.keys(reference.models).map((value) => ({ value, label: value })), required: true }], { model: record.appearance?.model }, (_name, value) => {
    write('3D modell módosítása', (target) => setModel(target, value, reference.looks?.[value]), { choice: true, preview: true, redraw: true });
  }, 'appearance.', 'ch-grid');
  const modelSpec = reference.looks?.[record.appearance?.model];
  const lookFormFields = lookFields(modelSpec);
  const lookEditor = lookFormFields.length ? form(ctx, lookFormFields, lookValues(record.appearance?.look, modelSpec), (name, value) => {
    write('Kinézet módosítása', (target) => setLookField(target, name, value, modelSpec), { choice: true, preview: true });
  }, 'appearance.look.', 'ch-grid') : null;
  return card('base', 'Alapok', idRow, direct(ctx, record, write, fields, 'ch-grid'), level, appearance, ...(lookEditor ? [lookEditor] : []), bio, status);
}

function list(value) {
  return Array.isArray(value) ? value : [];
}

function attributeCard({ ctx, record, write }) {
  const sum = el('span', { className: 'ch-sum' });
  const total = () => {
    sum.textContent = `Összeg: ${attributeSum(record.attributes)}`;
  };
  const fields = ATTRIBUTES.map(([name, label]) => ({ name, label, type: 'int', required: true }));
  const grid = form(ctx, fields, record.attributes ?? {}, (name, value) => {
    write('Tulajdonság módosítása', (target) => putNested(target, 'attributes', name, value));
    total();
  }, 'attributes.', 'ch-grid ch-grid-5');
  total();
  const box = card('attributes', 'Tulajdonságok', grid);
  box.dataset.field = 'attributes';
  box.firstChild.append(sum);
  return box;
}

function combatCard({ ctx, record, write }) {
  const hm = form(ctx, HM_VALUES.map(([name, label]) => ({ name, label: `${label} módosító`, type: 'int', required: true })), record.hm ?? {}, (name, value) => {
    write('Harcérték módosítása', (target) => putNested(target, 'hm', name, value));
  }, 'hm.', 'ch-grid ch-grid-4');
  const fp = direct(ctx, record, write, [
    { name: 'fp_per_level_bought', label: 'Szintenként vett Fp', type: 'int', required: true },
    { name: 'fp_bonus', label: 'Fp bónusz', type: 'int', min: 0 }
  ], 'ch-grid ch-grid-4');
  const box = card('combat', 'Harcérték és Fp', hm, fp);
  box.dataset.field = 'hm';
  return box;
}

function weaponSkillFields(record, reference) {
  const fields = [];
  const seenGroups = new Set();
  const seenWeapons = new Set();
  const addWeapon = (weapon) => {
    if (!weapon || seenWeapons.has(weapon.id)) return;
    seenWeapons.add(weapon.id);
    if (weapon.martial) {
      fields.push({
        name: `harcmuveszet:${weapon.id}`, label: `Harcművészet – ${weapon.name}`,
        type: 'enum', options: degrees(1, 5), required: false
      });
      return;
    }
    if (weapon.unarmed) {
      fields.push({
        name: 'pusztakezes_harc', label: 'Pusztakezes harc',
        type: 'enum', options: degrees(1, 5), required: false
      });
      return;
    }
    const groupId = weapon.weapon_group;
    if (!groupId) return;
    if (!seenGroups.has(groupId)) {
      seenGroups.add(groupId);
      const groupName = reference?.weapon_groups?.[groupId]?.name ?? groupId;
      fields.push({
        name: `fegyverhasznalat:${groupId}`, label: `${groupName} (csoport)`,
        type: 'enum', options: degrees(1, 2), required: false
      });
    }
    fields.push({
      name: `fegyverhasznalat:${weapon.id}`, label: `${weapon.name} (fegyver)`,
      type: 'enum', options: degrees(3, 5), required: false
    });
  };
  for (const slot of list(record.weapons)) {
    addWeapon(reference?.weapons?.[slot?.weapon]);
  }
  if (!seenWeapons.has('pusztakezes')) {
    fields.push({
      name: 'pusztakezes_harc', label: 'Pusztakezes harc',
      type: 'enum', options: degrees(1, 5), required: false
    });
  }
  return fields;
}

function skillsCard({ ctx, record, write }) {
  const reference = ctx.store.reference;
  const groups = skillGroups(reference);
  const weaponFieldsForRecord = weaponSkillFields(record, reference);
  const known = new Set([
    ...groups.flatMap((group) => group.skills.map((skill) => skill.id)),
    ...weaponFieldsForRecord.map((field) => field.name)
  ]);
  const box = card('skills', 'Képzettségek');
  box.dataset.field = 'skills';
  const apply = (name, value) => write('Képzettség módosítása', (target) => putNested(target, 'skills', name, value), { choice: reference.skills[name]?.kind !== 'percent' });
  for (const group of groups) {
    const fields = group.skills.map((skill) => (skill.kind === 'percent'
      ? { name: skill.id, label: `${skill.name} (%)`, type: 'int', min: 1, max: 100 }
      : { name: skill.id, label: skill.name, type: 'enum', options: degrees(1, 5) }));
    box.append(el('h4', { className: 'ch-sub' }, group.title), form(ctx, fields, only(record.skills ?? {}, fields), apply, 'skills.', 'ch-grid'));
  }
  box.append(el('h4', { className: 'ch-sub' }, 'Fegyverhasználat'), form(ctx, weaponFieldsForRecord, only(record.skills ?? {}, weaponFieldsForRecord), apply, 'skills.', 'ch-grid'));
  const unknown = Object.fromEntries(Object.entries(record.skills ?? {}).filter(([id]) => !known.has(id)));
  if (Object.keys(unknown).length) box.append(form(ctx, [], unknown, apply, 'skills.'));
  return box;
}

export function weaponOptions(weapons) {
  return Object.entries(weapons).map(([value, weapon]) => ({ value, label: weapon.name ?? value })).sort((a, b) => a.label.localeCompare(b.label, 'hu'));
}

export function weaponFields(weapons, options, slot) {
  const thrown = weapons[slot?.weapon]?.kind === 'thrown';
  return [
    { name: 'weapon', label: 'Fegyver', type: 'enum', options, required: true },
    {
      name: 'count', label: 'Darabszám', type: 'int', min: thrown ? 1 : 0, required: thrown,
      visibleIf: (item) => weapons[item.weapon]?.kind !== 'melee',
      help: 'Csak dobó- és lőfegyvernél.'
    }
  ];
}

function weaponsCard({ ctx, record, write, weapons }) {
  const options = weaponOptions(weapons);
  const spec = {
    name: 'weapons',
    label: 'Fegyverhelyek',
    type: 'list',
    required: true,
    minItems: 1,
    minMessage: 'Legalább egy fegyver kell.',
    addLabel: '+ Fegyver',
    title: (slot, index) => `${index + 1}. ${weapons[slot.weapon]?.name ?? slot.weapon ?? 'fegyver'}`,
    newItem: () => ({ weapon: options[0]?.value }),
    fields: (slot) => weaponFields(weapons, options, slot)
  };
  const root = form(ctx, [spec], only(record, [spec]), (_name, value) => {
    const change = weaponChange(list(record.weapons), list(value), weapons);
    write('Fegyverek módosítása', (target) => put(target, 'weapons', change.weapons), { choice: change.structural, redraw: change.structural });
  }, '', 'ch-weapons');
  for (const [index, item] of [...root.querySelectorAll('.f-item')].entries()) {
    item.dataset.field = `weapons.${index}`;
    for (const row of item.querySelectorAll('.f-field')) row.dataset.field = `weapons.${index}.${row.dataset.key}`;
  }
  return card('weapons', 'Fegyverek', root);
}

function armorCard({ ctx, record, write }) {
  const reference = ctx.store.reference;
  const armors = Object.entries(reference.armors).map(([value, armor]) => ({ value, label: `${armor.name} (SFÉ ${armor.sfe}, MGT ${armor.mgt})` }));
  const shields = Object.entries(reference.shields).map(([value, shield]) => ({ value, label: `${shield.name} (VÉ ${shield.ve}, MGT ${shield.mgt})` }));
  return card('armor', 'Páncél és pajzs', direct(ctx, record, write, [
    { name: 'armor', label: 'Páncél', type: 'enum', options: armors },
    { name: 'shield', label: 'Pajzs', type: 'enum', options: shields }
  ], 'ch-grid'));
}

function powersCard({ ctx, record, write, view, redraw }) {
  const reference = ctx.store.reference;
  if (!needsPowers(record, reference) && !view.showPowers) {
    const show = button('Erők megadása…', () => {
      view.showPowers = true;
      redraw();
    }, 'btn btn-sm btn-ghost');
    return card('powers', 'Erők', el('p', { className: 'ch-muted' }, 'Ennek a kasztnak nincs varázsereje.'), show);
  }
  const putPower = (section, name, value) => write('Erők módosítása', (target) => {
    if (section === 'schools' && value === undefined) {
      dropSchool(target, name, reference);
      return;
    }
    const powers = isObject(target.powers) ? target.powers : {};
    powers.schools ??= {};
    powers.pools ??= {};
    put(powers[section], name, value);
    if (!Object.keys(powers.schools).length && !Object.keys(powers.pools).length && !powers.school_since) delete target.powers;
    else target.powers = powers;
  }, { choice: section === 'schools', redraw: section === 'schools' });

  const schoolIds = [...new Set([...allowedSchools(record, reference), ...(view.extraSchools ?? [])])];
  const schoolFields = schoolIds.map((id) => ({ name: id, label: reference.schools[id]?.name ?? id, type: 'enum', options: degrees(1, 5) }));
  const schools = form(ctx, schoolFields, record.powers?.schools ?? {}, (name, value) => putPower('schools', name, value), 'powers.schools.', 'ch-grid');

  const more = el('select', { 'aria-label': 'Más iskola hozzáadása', 'data-key': 'more-school' });
  more.append(el('option', { value: '' }, '+ Más iskola…'));
  for (const [id, school] of Object.entries(reference.schools)) {
    if (!schoolIds.includes(id)) more.append(el('option', { value: id }, school.name));
  }
  more.addEventListener('change', () => {
    view.extraSchools = [...(view.extraSchools ?? []), more.value];
    redraw();
  });

  const poolIds = [...new Set([
    ...schoolIds.filter((id) => record.powers?.schools?.[id]).map((id) => reference.schools[id]?.pool),
    ...Object.keys(record.powers?.pools ?? {}),
    ...Object.keys(record.pool_bonus ?? {})
  ])].filter(Boolean);
  const nodes = [el('h4', { className: 'ch-sub' }, 'Iskolák'), schools, more];
  if (poolIds.length) {
    const recommended = recommendedPools(record, reference);
    const pools = form(ctx, poolIds.map((id) => ({ name: id, label: `${POOL_NAMES[id] ?? id} maximum`, type: 'int', min: 0 })), record.powers?.pools ?? {}, (name, value) => putPower('pools', name, value), 'powers.pools.', 'ch-grid ch-grid-4');
    const bonus = form(ctx, poolIds.map((id) => ({
      name: id,
      label: Number.isFinite(recommended[id]) && recommended[id] > 0
        ? `${POOL_NAMES[id] ?? id} vásárolt pont (ajánlott ${recommended[id]}/szint)`
        : `${POOL_NAMES[id] ?? id} vásárolt pont`,
      type: 'int',
      min: 0
    })), record.pool_bonus ?? {}, (name, value) => {
      write('Vásárolt pontok módosítása', (target) => putNested(target, 'pool_bonus', name, value));
    }, 'pool_bonus.', 'ch-grid ch-grid-4');
    nodes.push(el('h4', { className: 'ch-sub' }, 'Pontkészletek'), pools, bonus);
  }
  nodes.push(direct(ctx, record, write, [{ name: 'pools_override', label: 'A készletek túlléphetik a szabályos maximumot', type: 'bool' }]));

  const schoolsNow = record.powers?.schools ?? {};
  const since = {
    name: 'since',
    label: 'Mikor tanulta az iskolák fokait',
    type: 'list',
    addLabel: '+ Bejegyzés',
    canAdd: (items) => Boolean(nextSince(items, schoolsNow)),
    title: (item, index) => `${index + 1}. ${reference.schools[item.school]?.name ?? item.school ?? ''}`,
    newItem: (items) => nextSince(items, schoolsNow),
    fields: [
      { name: 'school', label: 'Iskola', type: 'enum', options: named(reference.schools), required: true },
      { name: 'degree', label: 'Fok', type: 'int', min: 1, max: 5, required: true },
      { name: 'level', label: 'Szint', type: 'int', min: 1, required: true }
    ]
  };
  const sinceForm = form(ctx, [since], { since: sinceList(record) }, (_name, value) => {
    write('Tanulási szintek módosítása', (target) => {
      const rows = list(value).map((item) => [item.school, item.degree, item.level]);
      if (target.school_since !== undefined) put(target, 'school_since', rows.length ? rows : undefined);
      else if (isObject(target.powers) || rows.length) {
        target.powers ??= { schools: {}, pools: {} };
        put(target.powers, 'school_since', rows.length ? rows : undefined);
      }
    });
  }, 'school_since.');
  const details = el('details');
  details.append(el('summary', {}, 'Tanulási szintek'), sinceForm);
  nodes.push(details, el('h4', { className: 'ch-sub' }, 'Ismert képességek'), el('p', { className: 'ch-muted ch-known' }, '…'));
  const box = card('powers', 'Erők', ...nodes);
  box.dataset.field = 'powers';
  return box;
}

function backgroundCard({ ctx, record, write }) {
  const reference = ctx.store.reference;
  const options = named(reference.backgrounds);
  const spec = {
    name: 'backgrounds',
    label: 'Hátterek',
    type: 'list',
    addLabel: '+ Háttér',
    title: (item) => reference.backgrounds?.[item.id]?.name ?? item.id ?? '',
    newItem: () => ({ id: options[0]?.value, points: 1 }),
    fields: (item) => {
      const def = reference.backgrounds?.[item.id];
      const costs = Array.isArray(def?.costs) ? def.costs : [1];
      const choices = [...new Set(costs)].map((value) => ({ value, label: `${value} KAP` }));
      const hasAttribute = Array.isArray(def?.effects) && def.effects.some((effect) => effect.kind === 'attribute');
      return [
        { name: 'id', label: 'Háttér', type: 'enum', options, required: true },
        { name: 'points', label: 'Pont', type: 'enum', options: choices, required: true },
        hasAttribute
          ? { name: 'attribute', label: 'Tulajdonság', type: 'enum', options: ATTRIBUTES.map(([value, label]) => ({ value, label })), required: true }
          : { name: 'attribute', label: 'Tulajdonság', type: 'string', visibleIf: () => false }
      ];
    }
  };
  const root = form(ctx, [spec], { backgrounds: list(record.backgrounds) }, (_name, value) => {
    write('Hátterek módosítása', (target) => {
      const rows = list(value).map((item) => {
        const row = { id: item.id, points: Number(item.points) };
        if (typeof item.attribute === 'string' && item.attribute !== '') row.attribute = item.attribute;
        return row;
      });
      put(target, 'backgrounds', rows.length ? rows : undefined);
    }, { redraw: true });
  }, '');
  return card('background', 'Hátterek', root);
}

function otherCard({ ctx, record, write }) {
  const unknown = Object.fromEntries(Object.entries(record).filter(([key]) => !HANDLED.has(key)));
  if (!Object.keys(unknown).length) return null;
  return card('other', 'Egyéb mezők', form(ctx, [], unknown, (name, value) => {
    write('Mező törlése', (target) => put(target, name, value), { choice: true });
  }, ''));
}

export function buildEditor(options) {
  const root = el('div', { className: 'ch-form', 'data-key': formKey(options.doc, options.record.id) });
  const cards = [baseCard, attributeCard, combatCard, skillsCard, weaponsCard, armorCard, powersCard, backgroundCard, otherCard];
  root.append(...cards.map((build) => build(options)).filter(Boolean));
  return root;
}
