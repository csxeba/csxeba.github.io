const field = (name, type, label, extra = {}) => ({ name, type, label, ...extra });

export const SETTING_FIELDS = [
  field('title', 'string', 'Cím', { required: true }),
  field('description', 'text', 'Bevezető szöveg', { required: true }),
  field('cover', 'string', 'Borítókép (elérési út)'),
  field('cover_alt', 'string', 'Borítókép leírása'),
  field('order', 'int', 'Sorrend a kampánylistában', { required: true }),
  field('start_level', 'int', 'Kezdőszint', {
    required: true,
    min: 1,
    max: (reference) => reference?.levels?.max ?? 15
  }),
  field('start_heroes', 'strings', 'Választható kezdőhősök', { ref: 'character', required: true, addLabel: '+ Hős' }),
  field('playable', 'object', 'Játszható karakterek', {
    required: true,
    fields: [
      field('classes', 'strings', 'Kasztok', { ref: 'class', required: true, addLabel: '+ Kaszt' }),
      field('races', 'strings', 'Fajok', { enum: 'race', keepEmpty: true, addLabel: '+ Faj' }),
      field('religions', 'strings', 'Vallások', { enum: 'religion', keepEmpty: true, addLabel: '+ Vallás' }),
      field('fixed_hero', 'ref', 'Kötött főhős', { ref: 'character' })
    ]
  }),
  field('default_roster', 'strings', 'Alapcsapat (a főhős mellé)', { ref: 'character', keepEmpty: true, addLabel: '+ Társ' }),
  field('carry', 'object', 'Átvitel küldetések között', {
    fields: [
      field('equipment', 'enum', 'Felszerelés', { enum: 'equipment_carry' }),
      field('potions', 'enum', 'Italok', { enum: 'potion_carry' })
    ]
  }),
  field('endings', 'list', 'Végkifejletek', {
    addLabel: '+ Végkifejlet',
    newItem: (items) => ({
      id: `vege_${items.length + 1}`,
      label: 'Új végkifejlet',
      when: { flag: 'jelzo' }
    }),
    fields: [
      field('id', 'string', 'Azonosító', { required: true }),
      field('label', 'string', 'Megnevezés', { required: true }),
      field('when', 'condition', 'Mikor ez a végkifejlet', { required: true, world: true })
    ]
  }),
  field('exports', 'list', 'Exportált jelzők', {
    addLabel: '+ Jelző',
    newItem: (items) => ({
      flag: `jelzo_${items.length + 1}`,
      label: 'Új jelző',
      values: [true, false]
    }),
    fields: [
      field('flag', 'string', 'Jelző', { required: true }),
      field('label', 'string', 'Emberi leírás'),
      field('values', 'json', 'Lehetséges értékek', { required: true })
    ]
  }),
  field('imports', 'list', 'Előzmény krónikák importja', {
    addLabel: '+ Import',
    newItem: (items) => ({
      campaign: `kampany_${items.length + 1}`,
      required: false,
      flags: {},
      heroes: false
    }),
    fields: [
      field('campaign', 'string', 'Forráskampány azonosítója', { required: true }),
      field('required', 'bool', 'Kötelező'),
      field('flags', 'json', 'Jelzők átképezése'),
      field('ending_as', 'string', 'Végkifejlet jelző előtagja'),
      field('ending_default', 'string', 'Alapértelmezett végkifejlet'),
      field('heroes', 'bool', 'Hősök átvétele')
    ]
  })
];

export const MANIFEST_FIELDS = [
  field('formatVersion', 'string', 'Formátumverzió', { required: true }),
  field('id', 'string', 'Azonosító', { required: true }),
  field('title', 'string', 'Cím', { required: true }),
  field('version', 'string', 'Verzió (szemantikus)', { required: true }),
  field('author', 'string', 'Szerző', { required: true }),
  field('description', 'text', 'Leírás'),
  field('engineVersion', 'string', 'Készítéskori motorverzió', { required: true }),
  field('engineMinVersion', 'string', 'Minimális motorverzió', { required: true }),
  field('engineMaxVersion', 'string', 'Legnagyobb motorverzió'),
  field('packType', 'string', 'Csomag típusa'),
  field('campaigns', 'strings', 'Kampányok sorrendben'),
  field('license', 'string', 'Licenc', { required: true }),
  field('assets_license', 'enum', 'Assetek licence', { enum: 'asset_license' }),
  field('category', 'enum', 'Kategória', { enum: 'manifest_category' }),
  field('credits', 'list', 'Kreditek', {
    addLabel: '+ Kredit',
    newItem: () => ({ file: '', source: '', author: '', license: '' }),
    fields: [
      field('file', 'string', 'Fájl', { required: true }),
      field('source', 'string', 'Forrás', { required: true }),
      field('author', 'string', 'Szerző', { required: true }),
      field('license', 'string', 'Licenc', { required: true })
    ]
  })
];

export const LOCATION_TEXT_FIELDS = [
  field('name', 'string', 'Név a térképen', { required: true }),
  field('teaser', 'text', 'Kedvcsináló', { required: true }),
  field('icon', 'string', 'Helyszín ikonja')
];

export const HANDLED = {
  campaign: [...SETTING_FIELDS.map((f) => f.name), 'id', 'map', 'locations', 'final_mission'],
  map: ['theme', 'background'],
  location: [...LOCATION_TEXT_FIELDS.map((f) => f.name), 'id', 'pos', 'mission', 'when'],
  manifest: [...MANIFEST_FIELDS.map((f) => f.name)]
};
