const field = (name, type, label, extra = {}) => ({ name, type, label, ...extra });
const text = (name, label, extra) => field(name, 'string', label, extra);
const long = (name, label, extra) => field(name, 'text', label, extra);
const int = (name, label, extra) => field(name, 'int', label, extra);
const ref = (name, kind, label, extra) => field(name, 'ref', label, { ref: kind, ...extra });
const flag = (name, label, extra) => field(name, 'bool', label, extra);

export const NODE_FIELDS = [
  field('type', 'enum', 'Típus', { enum: 'node_type', required: true }),
  text('title', 'Cím', { required: true }),
  text('phase', 'Fázis'),
  long('summary', 'Összefoglaló'),
  flag('unfinished', 'Még nincs kész'),
  ref('scene_id', 'scene', 'Jelenet'),
  ref('dialogue_id', 'dialogue', 'Párbeszéd'),
  ref('encounter_id', 'encounter', 'Harci esemény', { scene: (value) => value.scene_id })
];

export const NODE_ON_ENTER = field('on_enter', 'effects', 'Belépési hatások', {
  help: 'A motor a csomópont belépési hatásait nem hajtja végre; tedd őket a jelenetbe vagy egy átmenetre.'
});

export const BRIEFING_FIELDS = [
  text('patron', 'Megbízó', { required: true }),
  text('patron_speaker', 'Megbízó hangja (beszélő azonosító)'),
  long('hook', 'Bevezető szöveg', { required: true }),
  long('objective', 'Célkitűzés', { required: true }),
  int('reward_gold', 'Alapjutalom (arany)', { required: true, min: 0 }),
  long('night_warning', 'Éjszakai figyelmeztetés', { required: true }),
  flag('scout_selection', 'Felderítő választása induláskor'),
  text('tts_line_id', 'Hangfájl azonosítója', { required: true }),
  field('cover', 'image', 'Borítókép', { imageKind: 'cover' }),
  text('cover_alt', 'Borítókép leírása')
];

export const DEBRIEF_FIELDS = [
  field('outcome', 'enum', 'Kimenetel', { enum: 'debrief_outcome', required: true }),
  text('headline', 'Címsor', { required: true }),
  long('base_text', 'Alap epilógus', { required: true }),
  field('conditional_texts', 'list', 'Feltételes szövegek', {
    keepEmpty: true,
    addLabel: '+ Szöveg',
    title: (item, i) => `${i + 1}. feltételes szöveg`,
    newItem: () => ({ when: { always: true }, text: '' }),
    fields: [
      field('when', 'condition', 'Feltétel', { required: true }),
      long('text', 'Szöveg', { required: true })
    ]
  }),
  int('reward_gold', 'Jutalom (arany)', { required: true, min: 0 }),
  text('tts_line_id', 'Hangfájl azonosítója', { required: true })
];

export const TRANSITION_FIELDS = [
  text('label', 'Felirat', { required: true }),
  field('kind', 'enum', 'Fajta', { enum: 'transition_kind', default: 'forward' }),
  ref('confirm_dialogue', 'dialogue', 'Megerősítő párbeszéd')
];

export const SETTING_FIELDS = [
  text('region', 'Vidék', { required: true }),
  text('location', 'Helyszín', { required: true }),
  text('year', 'Év', { required: true }),
  field('time_of_day', 'enum', 'Napszak', {
    required: true,
    options: [{ value: 'day', label: 'Nappal' }, { value: 'dusk', label: 'Alkonyat' }, { value: 'night', label: 'Éjszaka' }]
  })
];

export const MISSION_FIELDS = [
  field('kind', 'enum', 'Fajta', { enum: 'mission_kind', default: 'mission' }),
  text('title', 'Cím', { required: true }),
  text('subtitle', 'Alcím', { required: true }),
  long('teaser', 'Kedvcsináló'),
  int('order', 'Sorrend a küldetéslistában'),
  text('tone', 'Hangnem')
];

export const PARTY_FIELDS = [
  int('min_size', 'Legkisebb létszám', { required: true, min: 1 }),
  int('max_size', 'Legnagyobb létszám', { required: true, min: 1 }),
  field('required_races', 'list', 'Kötelező fajok', {
    keepEmpty: true,
    addLabel: '+ Faj',
    title: (item, i) => `${i + 1}. kötelező faj`,
    newItem: () => ({ race: 'ember', min: 1 }),
    fields: [field('race', 'enum', 'Faj', { enum: 'race', required: true }), int('min', 'Legalább', { required: true, min: 1 })]
  }),
  field('roster', 'strings', 'Választható hősök', { ref: 'character', required: true, addLabel: '+ Hős' }),
  field('default_selection', 'strings', 'Alapcsapat', { ref: 'character', required: true, addLabel: '+ Hős' }),
  field('companions', 'strings', 'Útitársak', { ref: 'fighter', addLabel: '+ Útitárs' })
];

export const INVENTORY_FIELD = field('inventory', 'strings', 'Kezdő tárgyak', { ref: 'item', keepEmpty: true, addLabel: '+ Tárgy' });

export const MODIFIER_FIELDS = [
  text('id', 'Azonosító', { required: true }),
  text('title', 'Cím', { required: true }),
  field('when', 'condition', 'Feltétel', { required: true }),
  long('text', 'Szöveg', { required: true }),
  int('bonus_silver', 'Ezüst bónusz', { min: 0 })
];

export const CAMPAIGN_BLOCK_FIELDS = [
  text('id', 'Azonosító a kampányban', { required: true }),
  int('chapter', 'Fejezet', { required: true, min: 1 }),
  int('initial_tp', 'Kezdő Tp', { min: 0 }),
  int('completion_tp', 'Tp a teljesítésért', { min: 0, max: 1000 }),
  field('alignment_loss', 'enum', 'Jellemvesztés kezelése', { enum: 'alignment_loss' }),
  field('tp_rewards', 'object', 'Tp jutalmak', {
    fields: [
      int('combat_victory', 'Harci győzelem', { min: 0 }),
      int('stealth', 'Lopakodás', { min: 0 }),
      int('lockpick', 'Zárfeltörés', { min: 0 }),
      int('pickpocket', 'Zsebtolvajlás', { min: 0 }),
      int('interrogation', 'Kihallgatás', { min: 0 })
    ]
  }),
  field('exports', 'strings', 'Továbbvitt jelzők', { ref: 'flag', addLabel: '+ Jelző' }),
  field('imports', 'strings', 'Átvett jelzők', { ref: 'flag', addLabel: '+ Jelző' }),
  field('recruits', 'list', 'Toborzható társak', {
    addLabel: '+ Toborzás',
    title: (item) => item.hero || 'Új társ',
    newItem: () => ({ hero: '' }),
    fields: [ref('hero', 'character', 'Hős', { required: true }), field('when', 'condition', 'Feltétel')]
  }),
  flag('level_up_on_debrief', 'Szintlépés a lezáráskor'),
  flag('save_on_debrief', 'Mentés a lezáráskor')
];

export const VOICE_FIELDS = [text('voice', 'Hang'), long('style', 'Stílus')];

export const HANDLED = {
  mission: [
    'schemaVersion', 'id', 'kind', 'title', 'subtitle', 'teaser', 'order', 'tone', 'setting', 'party', 'resources', 'initial_state',
    'start_node', 'nodes', 'debrief_modifiers', 'campaign', 'on_alert'
  ],
  setting: ['region', 'location', 'year', 'time_of_day', 'visibility'],
  visibility: ['default_sight_range', 'race_overrides'],
  party: [...PARTY_FIELDS.map((f) => f.name), 'starting_potions_per_hero', 'loadout'],
  loadout: ['weapons', 'armors', 'default'],
  hero_loadout: ['weapons', 'armor', 'main_hand', 'off_hand', 'shield'],
  initial_state: ['flags', 'vars', 'inventory'],
  node: [...NODE_FIELDS.map((f) => f.name), 'id', 'entry_point_by_var', 'on_enter', 'briefing', 'debrief', 'transitions'],
  briefing: BRIEFING_FIELDS.map((f) => f.name),
  debrief: [...DEBRIEF_FIELDS.map((f) => f.name), 'route_epilogues'],
  transition: [...TRANSITION_FIELDS.map((f) => f.name), 'id', 'trigger', 'to', 'entry_point', 'when', 'effects'],
  campaign: CAMPAIGN_BLOCK_FIELDS.map((f) => f.name),
  modifier: MODIFIER_FIELDS.map((f) => f.name)
};
