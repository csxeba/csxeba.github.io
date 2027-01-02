import { el, button, makeField } from '../../dom.js';
import { fieldControl } from '../../forms/field-form.js';
import {
  CAMPAIGN_BLOCK_FIELDS, INVENTORY_FIELD, MISSION_FIELDS, MODIFIER_FIELDS, PARTY_FIELDS, SETTING_FIELDS, VOICE_FIELDS
} from './fields.js';
import { setKey } from './write.js';
import { choice, createWriter, options, readonly, section } from './forms.js';
import { keyedMap } from './map-control.js';

export function missionPanel(env) {
  const { writer } = env;
  const mission = writer.doc();
  const body = el('div', { className: 'graph-panel', 'data-key': 'mission' });
  body.append(
    named('basics', basics(env, mission), true),
    named('setting', setting(env, mission), false),
    named('party', party(env, mission), false),
    named('initial_state', initialState(env, mission), false),
    named('debrief_modifiers', modifiers(env, mission), false),
    named('campaign', campaign(env, mission), false),
    named('on_alert', alerts(env, mission), false),
    named('voice_casting', voices(env), false),
    named('resources', resources(mission), false)
  );
  return body;
}

function named(key, { title, nodes }, open) {
  return section(`mission-${key}`, title, open, ...nodes);
}

const control = (env, spec, value, onChange) => fieldControl({ label: spec.name, ...spec }, value, { ctx: env.ctx, onChange });

function mapField(env, { value, label, addLabel, keys, nameOf, fresh, leaf, apply }) {
  const { writer } = env;
  return keyedMap({
    value,
    label,
    addLabel,
    keys,
    nameOf,
    fresh,
    valueControl: leaf,
    onChange: (next, structural) => {
      if (structural) writer.change(label, (mission) => apply(mission, next));
      else writer.typed((mission) => apply(mission, next));
    }
  });
}

function basics(env, mission) {
  const { writer } = env;
  return {
    title: 'Alapadatok',
    nodes: [
      readonly('Azonosító (a mappa neve)', mission.id),
      writer.form(MISSION_FIELDS, {
        target: (root) => root,
        label: 'Küldetés adatai',
        ignore: ['schemaVersion', 'id', 'setting', 'party', 'resources', 'initial_state', 'start_node', 'nodes', 'debrief_modifiers', 'campaign', 'on_alert']
      }),
      readonly('Séma verziója', mission.schemaVersion)
    ]
  };
}

function setting(env, mission) {
  const { ctx, writer } = env;
  const visibility = mission.setting?.visibility ?? {};
  const sight = control(env, { name: 'default_sight_range', type: 'int', required: true, min: 1, label: 'Alap látótáv' }, visibility.default_sight_range, (next) => {
    if (next !== undefined) writer.typed((root) => { root.setting.visibility.default_sight_range = next; });
  });
  const races = () => (ctx.store.reference.enums?.race ?? []).map((o) => ({ id: o.value, label: o.label }));
  const overrides = mapField(env, {
    value: visibility.race_overrides,
    label: 'Fajonkénti látótáv',
    addLabel: '+ Faj',
    keys: races,
    nameOf: (key) => races().find((r) => r.id === key)?.label ?? key,
    fresh: () => visibility.default_sight_range ?? 6,
    leaf: (value, set, key, name) => {
      const box = el('div', { className: 'row-inline' });
      const unlimited = el('input', { type: 'checkbox' });
      unlimited.checked = value === null;
      const number = el('input', { type: 'number', min: 1, 'aria-label': `${name} látótáv`, className: 'story-number' });
      number.value = value ?? '';
      number.disabled = value === null;
      unlimited.addEventListener('change', () => {
        number.disabled = unlimited.checked;
        number.value = unlimited.checked ? '' : String(visibility.default_sight_range ?? 6);
        set(unlimited.checked ? null : Number(number.value), true);
      });
      number.addEventListener('input', () => {
        const n = Number(number.value);
        if (Number.isInteger(n) && n >= 1) set(n);
      });
      const label = el('label', { className: 'check-row' });
      label.append(unlimited, document.createTextNode('korlátlan'));
      box.append(number, label);
      return box;
    },
    apply: (root, next) => { root.setting.visibility.race_overrides = next; }
  });
  const sightRow = el('div', { 'data-key': 'default_sight_range' });
  sightRow.append(makeField('Alap látótáv', sight));
  const overridesBox = el('div', { 'data-key': 'race_overrides' });
  overridesBox.append(el('p', { className: 'f-section-title' }, 'Fajonkénti látótáv'), overrides);
  return {
    title: 'Helyszín és látás',
    nodes: [
      writer.form(SETTING_FIELDS, { target: (root) => root.setting, label: 'Helyszín', ignore: ['visibility'] }),
      sightRow,
      overridesBox
    ]
  };
}

function party(env, mission) {
  const { ctx, writer } = env;
  const data = mission.party ?? {};
  const fighterName = (id) => options(ctx, 'character').find((o) => o.id === id)?.label ?? id;
  const tiers = ctx.store.reference.enums?.potion_tier ?? [];
  const potions = mapField(env, {
    value: data.starting_potions_per_hero,
    label: 'Kezdő italok hősönként',
    addLabel: '+ Hős',
    keys: () => options(ctx, 'character'),
    nameOf: fighterName,
    fresh: () => ({}),
    leaf: (value, set) => keyedMap({
      value,
      label: 'Italok',
      addLabel: '+ Ital',
      keys: () => tiers.map((t) => ({ id: t.value, label: t.label })),
      nameOf: (key) => tiers.find((t) => t.value === key)?.label ?? key,
      fresh: () => 1,
      valueControl: (count, change, key, name) => control(env, { name: key, type: 'int', min: 0, required: true, label: name }, count, (next) => next !== undefined && change(next)),
      onChange: set
    }),
    apply: (root, next) => {
      if (Object.keys(next).length) root.party.starting_potions_per_hero = next;
      else delete root.party.starting_potions_per_hero;
    }
  });
  const potionsBox = el('div', { 'data-key': 'starting_potions_per_hero' });
  potionsBox.append(el('p', { className: 'f-section-title' }, 'Kezdő italok'), potions);
  return {
    title: 'Csapat',
    nodes: [
      writer.form(PARTY_FIELDS, { target: (root) => root.party, label: 'Csapat', ignore: ['starting_potions_per_hero', 'loadout'] }),
      potionsBox,
      el('p', { className: 'f-section-title' }, 'Felszerelés választéka'),
      loadout(env, data.loadout, fighterName)
    ]
  };
}

function loadout(env, data, fighterName) {
  const { ctx, writer, redraw } = env;
  const box = el('div', { className: 'graph-loadout', 'data-key': 'loadout' });
  if (!data) {
    box.append(el('p', { className: 'f-help' }, 'Ebben a küldetésben nem lehet felszerelést választani.'), button('+ Felszerelésválasztás', () => {
      writer.change('Felszerelésválasztás', (root) => {
        const weapon = options(ctx, 'weapon')[0]?.id ?? '';
        root.party.loadout = { weapons: [{ weapon, max: 1 }], armors: [null], default: {} };
      });
      redraw();
    }, 'btn btn-sm'));
    return box;
  }
  const armors = () => options(ctx, 'armor');
  const nullableChoice = (label, entries, value, onPick) => choice(label, entries, value ?? '', (next) => onPick(next || null), { empty: 'nincs' });
  box.append(writer.form([{
    name: 'weapons', type: 'list', label: 'Választható fegyverek', required: true, addLabel: '+ Fegyver',
    title: (item) => options(ctx, 'weapon').find((o) => o.id === item.weapon)?.label ?? 'Új fegyver',
    newItem: () => ({ weapon: options(ctx, 'weapon')[0]?.id ?? '', max: 1 }),
    fields: [{ name: 'weapon', type: 'ref', ref: 'weapon', label: 'Fegyver', required: true }, { name: 'max', type: 'int', label: 'Legfeljebb', required: true, min: 1 }]
  }], { target: (root) => root.party.loadout, label: 'Választható fegyverek', ignore: ['armors', 'default'] }));

  const armorList = el('div', { className: 'story-map', 'data-key': 'armors' });
  data.armors.forEach((armor, i) => {
    const row = el('div', { className: 'story-map-row', 'data-key': String(i) });
    row.append(el('span', { className: 'story-map-key' }, `${i + 1}. páncél`), nullableChoice('Páncél', armors(), armor, (next) => {
      writer.change('Választható páncél', (root) => { root.party.loadout.armors[i] = next; });
    }), button('✕', () => {
      writer.change('Páncél törlése', (root) => { root.party.loadout.armors.splice(i, 1); });
      redraw();
    }, 'btn-icon'));
    row.lastChild.setAttribute('aria-label', `${i + 1}. páncél törlése`);
    armorList.append(row);
  });
  armorList.append(button('+ Páncél', () => {
    writer.change('Páncél hozzáadása', (root) => { root.party.loadout.armors.push(null); });
    redraw();
  }, 'btn btn-sm'));
  box.append(el('p', { className: 'f-section-title' }, 'Választható páncélok'), armorList);

  const weaponName = (id) => options(ctx, 'weapon').find((o) => o.id === id)?.label ?? id;
  const defaults = mapField(env, {
    value: data.default,
    label: 'Alapfelszerelés',
    addLabel: '+ Hős',
    keys: () => options(ctx, 'character'),
    nameOf: fighterName,
    fresh: () => {
      const weapon = data.weapons[0]?.weapon ?? '';
      return { weapons: { [weapon]: 1 }, armor: null, main_hand: weapon, off_hand: null };
    },
    leaf: (value, set) => {
      let current = structuredClone(value);
      const update = (key, next, structural) => {
        current = { ...current, [key]: next };
        set(current, structural);
      };
      const inner = el('div', { className: 'graph-hero-loadout' });
      inner.append(
        keyedMap({
          value: current.weapons,
          label: 'Fegyverek',
          addLabel: '+ Fegyver',
          keys: () => options(ctx, 'weapon'),
          nameOf: weaponName,
          fresh: () => 1,
          valueControl: (count, change, key, name) => control(env, { name: key, type: 'int', min: 1, required: true, label: name }, count, (next) => next !== undefined && change(next)),
          onChange: (next, structural) => update('weapons', next, structural)
        }),
        makeField('Páncél', nullableChoice('Páncél', armors(), current.armor, (next) => update('armor', next, true))),
        makeField('Fő kéz', choice('Fő kéz', options(ctx, 'weapon'), current.main_hand, (next) => update('main_hand', next, true), { key: 'main' })),
        makeField('Másik kéz', nullableChoice('Másik kéz', options(ctx, 'weapon'), current.off_hand, (next) => update('off_hand', next, true)))
      );
      return inner;
    },
    apply: (root, next) => { root.party.loadout.default = next; }
  });
  box.append(el('p', { className: 'f-section-title' }, 'Alapfelszerelés hősönként'), defaults, button('Felszerelésválasztás kikapcsolása', () => {
    writer.change('Felszerelésválasztás kikapcsolása', (root) => { delete root.party.loadout; });
    redraw();
  }, 'btn btn-sm btn-danger'));
  return box;
}

function initialState(env, mission) {
  const { writer } = env;
  const state = mission.initial_state ?? {};
  const flags = mapField(env, {
    value: state.flags,
    label: 'Kezdő jelzők',
    addLabel: '+ Jelző',
    fresh: () => true,
    leaf: (value, set, key, name) => control(env, { name: key, type: 'bool', required: true, label: name }, value, (next) => set(next, true)),
    apply: (root, next) => { root.initial_state.flags = next; }
  });
  const vars = mapField(env, {
    value: state.vars,
    label: 'Kezdő változók',
    addLabel: '+ Változó',
    fresh: () => 0,
    leaf: (value, set, key, name) => control(env, { name: key, type: 'scalar', required: true, label: name }, value, (next) => next !== undefined && set(next)),
    apply: (root, next) => { root.initial_state.vars = next; }
  });
  const flagsBox = el('div', { 'data-key': 'flags' });
  flagsBox.append(el('p', { className: 'f-section-title' }, 'Jelzők'), flags);
  const varsBox = el('div', { 'data-key': 'vars' });
  varsBox.append(el('p', { className: 'f-section-title' }, 'Változók'), vars);
  return {
    title: 'Induló állapot',
    nodes: [
      flagsBox,
      varsBox,
      writer.form([INVENTORY_FIELD], { target: (root) => root.initial_state, label: 'Kezdő tárgyak', ignore: ['flags', 'vars'] })
    ]
  };
}

function modifiers(env) {
  const { writer } = env;
  const field = {
    name: 'debrief_modifiers', type: 'list', label: 'Lezárás módosítók', keepEmpty: true, addLabel: '+ Módosító',
    title: (item) => item.title || item.id || 'Új módosító',
    newItem: () => ({ id: `modosito_${(writer.doc().debrief_modifiers?.length ?? 0) + 1}`, title: '', when: { always: true }, text: '' }),
    fields: MODIFIER_FIELDS
  };
  return {
    title: 'Lezárás módosítók',
    nodes: [writer.form([field], { target: (root) => root, label: 'Lezárás módosítók', ignore: Object.keys(writer.doc()).filter((k) => k !== 'debrief_modifiers') })]
  };
}

function campaign(env, mission) {
  const { writer, redraw, scope } = env;
  const block = mission.campaign;
  const nodes = [];
  if (!block) {
    nodes.push(el('p', { className: 'f-help' }, 'Ez a küldetés nem kampány része, vagy nincs kampányblokkja.'), button('+ Kampányblokk', () => {
      writer.change('Kampányblokk', (root) => { root.campaign = { id: scope.split('/').pop(), chapter: 1 }; });
      redraw();
    }, 'btn btn-sm'));
  } else {
    nodes.push(
      writer.form(CAMPAIGN_BLOCK_FIELDS, { target: (root) => root.campaign, label: 'Kampányblokk' }),
      button('Kampányblokk eltávolítása', () => {
        writer.change('Kampányblokk eltávolítása', (root) => { delete root.campaign; });
        redraw();
      }, 'btn btn-sm btn-danger')
    );
  }
  return { title: 'Kampányblokk (továbbvitel, toborzás, Tp)', nodes };
}

function alerts(env, mission) {
  const { writer } = env;
  const effects = control(env, { name: 'on_alert', type: 'effects', label: 'Riasztáskor' }, mission.on_alert, (next) => {
    writer.edit('effects', 'Riasztás hatásai', writer.doc().on_alert, next, (root) => setKey(root, 'on_alert', next));
  });
  return { title: 'Riasztás hatásai', nodes: [effects] };
}

function voices(env) {
  const { ctx, redraw, scope } = env;
  const docId = `${scope}/${writerFile(env, 'dialogues')}`;
  const title = 'Hangkiosztás';
  if (!ctx.store.doc(docId)) return { title, nodes: [el('p', { className: 'f-help' }, 'A párbeszédfájl nem olvasható.')] };
  const writer = createWriter(ctx, docId);
  const casting = writer.doc().voice_casting ?? {};
  const speakers = new Set(Object.values(writer.doc().dialogues ?? {}).flatMap((d) => Object.values(d.nodes ?? {}).map((n) => n.speaker)));
  const map = keyedMap({
    value: casting,
    label: 'Beszélők hangja',
    addLabel: '+ Beszélő',
    fresh: () => ({ voice: '', style: '' }),
    valueControl: (value, set) => {
      let current = { ...value };
      const box = el('div', { className: 'graph-voice' });
      for (const spec of VOICE_FIELDS) {
        const field = fieldControl({ ...spec, required: false }, current[spec.name], {
          ctx,
          onChange: (next) => {
            current = { ...current };
            setKey(current, spec.name, next);
            set(current);
          }
        });
        box.append(makeField(spec.label, field));
      }
      return box;
    },
    onChange: (next, structural) => {
      const apply = (root) => { root.voice_casting = next; };
      if (structural) {
        writer.change('Hangkiosztás', apply);
        redraw();
      } else writer.typed(apply);
    }
  });
  const missing = [...speakers].filter((s) => s && !casting[s]);
  const nodes = [map];
  if (missing.length) nodes.push(el('p', { className: 'f-note' }, `Hang nélküli beszélők: ${missing.join(', ')}`));
  return { title, nodes };
}

const writerFile = (env, key) => env.writer.doc().resources?.[key] ?? `${key}.json`;

function resources(mission) {
  const nodes = [el('p', { className: 'f-help' }, 'A fájlokat a szerkesztő kezeli; jelenetet a Pályák nézetben vehetsz fel.')];
  const entries = mission.resources ?? {};
  for (const [key, value] of Object.entries(entries)) {
    if (key !== 'scenes') nodes.push(readonly(key === 'fighters' ? 'Harcosok' : key === 'weapons' ? 'Fegyverek' : key === 'items' ? 'Tárgyak' : 'Párbeszédek', value));
  }
  for (const [id, path] of Object.entries(entries.scenes ?? {})) nodes.push(readonly(`Jelenet: ${id}`, path));
  return { title: 'Fájlok (csak olvasható)', nodes };
}
