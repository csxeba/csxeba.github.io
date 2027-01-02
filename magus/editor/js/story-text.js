import { list, missionDocs } from './scopes.js';

const record = (value) => (value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {});

const SCENE_KEYS = {
  door: 'doors',
  interactable: 'interactables',
  exit: 'exits',
  npc: 'npcs',
  secret_wall: 'secret_walls',
  trap: 'traps',
  trigger: 'triggers',
  encounter: 'encounters'
};

const KARMA = { order_chaos: 'Rend–Káosz', life_death: 'Élet–Halál' };

export const quote = (text) => `„${text}”`;

const cut = (text, length = 70) => (text.length > length ? `${text.slice(0, length - 1)}…` : text);

const titleOf = (item) => item?.name || item?.title || item?.label || null;

export function createNamer(docs, reference, scope) {
  const files = scope ? missionDocs(docs, scope) : null;
  const itemDocs = files?.items ? record(docs[files.items]) : {};
  const items = new Map(list(itemDocs.items).map((i) => [i.id, i.name]));
  const statuses = new Map(Object.entries(record(itemDocs.status_effects)).map(([id, s]) => [id, s?.name]));
  const fighters = new Map();
  for (const id of ['characters/npcs.json', 'characters/heroes.json', files?.fighters]) {
    for (const f of list(docs[id])) fighters.set(f.id, f.name);
  }
  const scenes = new Map(Object.entries(files?.scenes ?? {}).map(([id, docId]) => [id, record(docs[docId])]));
  const elements = new Map();
  for (const [sceneId, scene] of scenes) {
    for (const [kind, key] of Object.entries(SCENE_KEYS)) {
      for (const item of list(scene[key])) {
        const name = titleOf(item) ?? item.id;
        elements.set(`${kind}:${sceneId}/${item.id}`, name);
        if (!elements.has(`${kind}:${item.id}`)) elements.set(`${kind}:${item.id}`, name);
      }
    }
  }
  const results = new Map();
  const dialogues = record(record(docs[files?.dialogues]).dialogues);
  for (const dialogue of Object.values(dialogues)) {
    for (const node of Object.values(record(dialogue?.nodes))) {
      for (const choice of list(node?.choices)) {
        if (choice.result && !results.has(choice.result)) results.set(choice.result, choice.label);
      }
    }
  }
  const missions = new Map();
  for (const [id, doc] of Object.entries(docs)) {
    if (!id.endsWith('/mission.json')) continue;
    const folder = id.slice(0, -'/mission.json'.length).split('/').pop();
    if (!missions.has(folder) || (scope && id.startsWith(`${scope.split('/').slice(0, -1).join('/')}/`))) {
      missions.set(folder, doc?.title || folder);
    }
  }
  const enumLabel = (name, value) => list(reference?.enums?.[name]).find((o) => o.value === value)?.label ?? null;

  function name(kind, id, scene = null) {
    if (id === undefined || id === null || id === '') return '(nincs megadva)';
    if (kind === 'item') return items.get(id) || id;
    if (kind === 'fighter' || kind === 'character') return fighters.get(id) || (id === 'sajat_hos' ? 'Saját hős' : id);
    if (kind === 'mission') return missions.get(id) || id;
    if (kind === 'status') return statuses.get(id) || enumLabel('status', id) || id;
    if (kind === 'result') return results.get(id) || id;
    if (kind === 'class') return reference?.classes?.[id]?.name || id;
    if (kind === 'dialogue') return dialogues[id]?.title || id;
    if (kind === 'scene') return scenes.get(id)?.name || id;
    if (SCENE_KEYS[kind]) return elements.get(`${kind}:${scene}/${id}`) ?? elements.get(`${kind}:${id}`) ?? id;
    return String(id);
  }

  function interactTarget(id, scene) {
    for (const kind of ['interactable', 'npc', 'door']) {
      const found = elements.get(`${kind}:${scene}/${id}`);
      if (found !== undefined) return found;
    }
    return name('interactable', id, scene);
  }

  return { name, enumLabel, interactTarget, reference };
}

const valueText = (value) => {
  if (value === true) return 'igen';
  if (value === false) return 'nem';
  return value === undefined || value === null ? '(nincs megadva)' : String(value);
};

const signed = (n) => (n > 0 ? `+${n}` : String(n));

function group(items, namer, joiner, empty, nested) {
  const parts = list(items).map((c) => conditionText(c, namer, true)).filter(Boolean);
  if (!parts.length) return empty;
  if (parts.length === 1) return parts[0];
  const text = parts.join(joiner);
  return nested ? `(${text})` : text;
}

const CONDITIONS = {
  always: (v) => (v === false ? 'soha' : 'mindig'),
  flag: (v) => `be van állítva a(z) ${quote(v)} jelző`,
  not_flag: (v) => `nincs beállítva a(z) ${quote(v)} jelző`,
  var_eq: (v) => `a(z) ${quote(record(v).name)} változó értéke ${valueText(record(v).value)}`,
  var_gte: (v) => `a(z) ${quote(record(v).name)} változó legalább ${valueText(record(v).value)}`,
  has_item: (v, n) => `a csapatnál van: ${n.name('item', v)}`,
  not_has_item: (v, n) => `a csapatnál nincs: ${n.name('item', v)}`,
  party_has_race: (v, n) => `van a csapatban ${n.enumLabel('race', v)?.toLowerCase() ?? v}`,
  party_low_hp: (v) => (v === false ? 'senki sem sebesült súlyosan' : 'valaki súlyosan sebesült'),
  party_at_least: (v) => `legalább ${v} hős van a csapatban`,
  party_level_gte: (v) => `a csapat szintje legalább ${v}`,
  not_in_combat: (v) => (v === false ? 'harc folyik' : 'nincs harc'),
  in_combat: (v) => (v === false ? 'nincs harc' : 'harc folyik'),
  guard_defeated: (v, n) => `${n.name('fighter', v)} le van győzve`,
  not_guard_defeated: (v, n) => `${n.name('fighter', v)} még talpon van`,
  guard_dead: (v, n) => `${n.name('fighter', v)} halott`,
  guard_trapped: (v, n) => `${n.name('fighter', v)} csapdába esett`,
  sensed: (v, n) => `${n.name('fighter', v)} észlelve van`,
  conscious: (v, n) => `${n.name('fighter', v)} magánál van`,
  completed: (v, n) => `teljesült a(z) ${quote(n.name('mission', v))} küldetés`,
  not_completed: (v, n) => `még nem teljesült a(z) ${quote(n.name('mission', v))} küldetés`,
  completed_count: (v, n) => {
    const data = record(v);
    const names = list(data.of).map((id) => quote(n.name('mission', id)));
    return `legalább ${valueText(data.min)} teljesült ezekből: ${names.join(', ') || '(nincs megadva)'}`;
  },
  roster_has: (v, n) => `${n.name('character', v)} a hősök között van`,
  hero_class_in: (v, n) => `a főhős kasztja ${list(v).map((c) => n.name('class', c)).join(' vagy ') || '(nincs megadva)'}`,
  alignment_first: (v, n) => `az első jellemkomponens ${n.enumLabel('alignment', v) ?? v}`,
  alignment_has: (v, n) => `a jellem tartalmazza: ${n.enumLabel('alignment', v) ?? v}`,
  karma_gte: (v) => `a ${KARMA[record(v).axis] ?? 'ismeretlen'} jellem legalább ${valueText(record(v).value)}`,
  karma_lte: (v) => `a ${KARMA[record(v).axis] ?? 'ismeretlen'} jellem legfeljebb ${valueText(record(v).value)}`
};

export function conditionText(condition, namer, nested = false) {
  if (condition === undefined || condition === null) return '';
  if (typeof condition !== 'object' || Array.isArray(condition)) return 'nem értelmezhető feltétel';
  const parts = Object.entries(condition).map(([key, value]) => {
    if (key === 'all') return group(value, namer, ' és ', 'mindig', true);
    if (key === 'any') return group(value, namer, ' vagy ', 'soha', true);
    if (Object.hasOwn(CONDITIONS, key)) return CONDITIONS[key](value, namer);
    return namer.reference?.conditions?.[key]?.label ?? `ismeretlen feltétel: ${key}`;
  });
  if (!parts.length) return 'mindig';
  if (parts.length === 1) {
    const [text] = parts;
    return !nested && text.startsWith('(') && text.endsWith(')') ? text.slice(1, -1) : text;
  }
  const joined = parts.join(' és ');
  return nested ? `(${joined})` : joined;
}

export function whenText(condition, namer) {
  const text = conditionText(condition, namer);
  if (text === 'soha') return 'Soha';
  if (text === 'mindig') return '';
  return text ? `Ha ${text}` : '';
}

const karmaShift = (e) => {
  const parts = Object.entries(KARMA).filter(([axis]) => e[axis]).map(([axis, label]) => `${label} ${signed(e[axis])}`);
  const why = e.reason ? ` (${cut(e.reason, 40)})` : '';
  return `Jellem: ${parts.join(', ') || 'nem változik'}${why}`;
};

const EFFECTS = {
  set_flag: (e) => (e.value === false ? `Jelző törlődik: ${e.name}` : `Jelző beáll: ${e.name}`),
  clear_flag: (e) => `Jelző törlődik: ${e.name}`,
  set_var: (e) => `Változó beáll: ${e.name} = ${valueText(e.value)}`,
  inc_var: (e) => `Változó nő: ${e.name} ${signed(e.amount ?? 1)}`,
  add_item: (e, n) => `A csapat megkapja: ${n.name('item', e.name)}`,
  remove_item: (e, n) => `A csapat elveszti: ${n.name('item', e.name)}`,
  add_potion: (e, n) => `Ital a cselekvő hősnek: ${n.enumLabel('potion_tier', e.tier) ?? e.tier} × ${e.count ?? 1}`,
  add_silver: (e) => `Ezüst: ${signed(e.amount ?? 0)}`,
  add_gold: (e) => `Arany: ${signed(e.amount ?? 0)}`,
  heal_fp: (e) => `${e.amount ?? 0} Fp gyógyulás`,
  damage_fp: (e) => `${e.amount ?? 0} Fp sebzés`,
  apply_status: (e, n) => `Státuszhatás a cselekvő hősre: ${n.name('status', e.status)}`,
  unlock_door: (e, n, s) => `Ajtó zárja kinyílik: ${n.name('door', e.target, s)}`,
  lock_door: (e, n, s) => `Ajtó bezárul: ${n.name('door', e.target, s)}`,
  open_door: (e, n, s) => `Ajtó kinyílik: ${n.name('door', e.target, s)}`,
  alert_guards: (e) => (Array.isArray(e.toward) ? `Az őrök riadót fújnak, irány: ${e.toward.join(', ')}. mező` : 'Az őrök riadót fújnak'),
  open_secret_wall: (e, n, s) => `Titkos fal nyílik: ${n.name('secret_wall', e.target, s)}`,
  open_grates: (e, n, s) => `Csapdarács nyílik: ${n.name('trap', e.target, s)}`,
  join_full_party: () => 'A teljes csapat csatlakozik',
  join_companion: (e, n) => `Útitárs csatlakozik: ${n.name('fighter', e.hero)}`,
  spawn_encounter: () => 'Harc indítása (még nem támogatott)',
  surrender_enemy: (e, n) => `${n.name('fighter', e.target)} megadja magát`,
  hint: (e) => `Súgó: ${e.title || cut(e.text ?? '')}`,
  bark: (e) => `Beszólás: ${quote(cut(String(e.text ?? '').replace(/^[„"]|[”"]$/g, '')))}`,
  shift_karma: (e) => karmaShift(e),
  add_tp: (e, n) => `${e.amount ?? 0} Tp ${e.hero ? `ennek: ${n.name('fighter', e.hero)}` : 'mindenkinek'}`,
  open_service: (e, n, s) => `Szolgáltatás megnyílik: ${n.name('npc', e.target, s)}`,
  drain_pool: (e, n) => `${n.enumLabel('pool', e.pool) ?? e.pool ?? 'Az erőforrás'} kimerül a küldetés végéig`
};

export function effectText(effect, namer, scene = null) {
  if (effect === null || typeof effect !== 'object' || Array.isArray(effect)) return 'Nem értelmezhető hatás';
  if (Object.hasOwn(EFFECTS, effect.op)) return EFFECTS[effect.op](effect, namer, scene);
  return namer.reference?.effects?.[effect.op]?.label ?? `Ismeretlen hatás: ${effect.op ?? '(nincs megadva)'}`;
}

export const effectsText = (effects, namer, scene = null) => list(effects).map((e) => effectText(e, namer, scene));

export function triggerText(trigger, namer, scene = null) {
  if (typeof trigger !== 'string' || !trigger) return 'Nincs kiváltó';
  if (trigger === 'briefing_accept') return 'Eligazítás elfogadása';
  if (trigger === 'combat:victory') return 'Harci győzelem';
  if (trigger === 'combat:defeat') return 'Harci vereség';
  const at = trigger.indexOf(':');
  const [prefix, rest] = at < 0 ? [trigger, ''] : [trigger.slice(0, at), trigger.slice(at + 1)];
  if (prefix === 'exit') return `Kijárat: ${namer.name('exit', rest, scene)}`;
  if (prefix === 'interact') return `Interakció: ${namer.interactTarget(rest, scene)}`;
  if (prefix === 'dialogue') return `Párbeszéd-eredmény: ${namer.name('result', rest)}`;
  return `Ismeretlen kiváltó: ${trigger}`;
}
