import { missionDocs, scopeKind, CHARACTERS_SCOPE } from '../scopes.js';
import { isPlainObject } from './values.js';

const HEROES_DOC = 'characters/heroes.json';
const CUSTOM_HERO_ID = 'sajat_hos';
const ENGINE_VARS = ['route'];

const SCENE_LISTS = {
  door: 'doors',
  interactable: 'interactables',
  exit: 'exits',
  npc: 'npcs',
  secret_wall: 'secret_walls',
  trap: 'traps',
  trigger: 'triggers',
  encounter: 'encounters',
  guard: 'guards'
};

export const SCENE_KINDS = new Set([...Object.keys(SCENE_LISTS), 'entry_point']);
export const NEW_KINDS = new Set(['flag', 'var']);

const REFERENCE_KINDS = {
  class: 'classes',
  god: 'gods',
  armor: 'armors',
  shield: 'shields',
  skill: 'skills',
  school: 'schools',
  power: 'powers',
  weapon_group: 'weapon_groups'
};

const list = (value) => (Array.isArray(value) ? value : []);
const record = (value) => (isPlainObject(value) ? value : {});
const titleOf = (doc, fallback) => doc?.title || doc?.name || fallback;
const lastSegment = (scope) => scope.slice(scope.lastIndexOf('/') + 1);

function missionScopes(docs) {
  return Object.keys(docs).filter((id) => id.endsWith('/mission.json')).map((id) => id.slice(0, -'/mission.json'.length));
}

function parentCampaign(docs, scope) {
  const parts = scope.split('/');
  if (parts[0] !== 'campaigns' || parts.length < 2) return null;
  const campaign = parts.slice(0, 2).join('/');
  return docs[`${campaign}/campaign.json`] !== undefined ? campaign : null;
}

export function campaignEnabled(docs, scope) {
  if (!scope || scope === CHARACTERS_SCOPE) return false;
  if (scopeKind(docs, scope) === 'campaign') return true;
  return isPlainObject(docs[`${scope}/mission.json`]?.campaign);
}

function scopedMissions(docs, scope) {
  if (!scope || scope === CHARACTERS_SCOPE) return [];
  if (scopeKind(docs, scope) === 'campaign') return missionScopes(docs).filter((m) => m.startsWith(`${scope}/`)).sort();
  return docs[`${scope}/mission.json`] === undefined ? [] : [scope];
}

function viewOf(docs, mission) {
  const files = missionDocs(docs, mission);
  return {
    scope: mission,
    title: titleOf(docs[files.mission], lastSegment(mission)),
    mission: docs[files.mission],
    fighters: list(docs[files.fighters]),
    weapons: list(docs[files.weapons]),
    items: record(docs[files.items]),
    dialogues: record(record(docs[files.dialogues]).dialogues),
    scenes: Object.entries(files.scenes).map(([id, docId]) => ({ id, doc: docs[docId] })),
    documents: [files.mission, files.items, files.dialogues, ...Object.values(files.scenes)].map((id) => docs[id])
  };
}

function campaignOf(docs, scope) {
  if (!scope || scope === CHARACTERS_SCOPE) return null;
  return parentCampaign(docs, scope) ?? (scopeKind(docs, scope) === 'campaign' ? scope : null);
}

function campaignChain(docs, campaign) {
  const chain = [];
  for (let at = campaign; at && !chain.includes(at) && docs[`${at}/campaign.json`] !== undefined;) {
    chain.push(at);
    const imports = docs[`${at}/campaign.json`]?.imports;
    const previous = Array.isArray(imports) ? imports[0]?.campaign : undefined;
    at = typeof previous === 'string' ? `campaigns/${previous}` : null;
  }
  return chain;
}

function carriedViews(docs, scope, views) {
  const [current, ...earlier] = campaignChain(docs, campaignOf(docs, scope));
  if (!current) return views.map((view) => ({ view, group: '' }));
  const under = (campaign) => missionScopes(docs).filter((m) => m.startsWith(`${campaign}/`)).sort();
  const siblings = under(current).filter((m) => !views.some((v) => v.scope === m)).map((m) => viewOf(docs, m));
  return [
    ...[...views, ...siblings].map((view) => ({ view, group: view.title })),
    ...earlier.flatMap((campaign) => under(campaign).map((m) => {
      const view = viewOf(docs, m);
      return { view, group: `${titleOf(docs[`${campaign}/campaign.json`], lastSegment(campaign))} › ${view.title}` };
    }))
  ];
}

function unique(candidates) {
  const seen = new Set();
  return candidates.filter((c) => {
    if (typeof c.id !== 'string' || !c.id || seen.has(c.id)) return false;
    seen.add(c.id);
    return true;
  });
}

const candidate = (id, label, group = '') => ({ id, label: label || id, group });

function byRecords(items, group, labelKey = 'name') {
  return list(items).map((item) => candidate(item?.id, item?.[labelKey] || item?.title, group));
}

function heroCandidates(docs, scope) {
  const campaign = campaignOf(docs, scope);
  const own = campaign ? byRecords(docs[`${campaign}/characters/heroes.json`], 'A kampány hősei') : [];
  return [...byRecords(docs[HEROES_DOC], 'Hősök'), ...own, candidate(CUSTOM_HERO_ID, 'Saját hős', 'Hősök')];
}

function recruitCandidates(carried) {
  return carried.flatMap(({ view, group }) => list(view.mission?.campaign?.recruits).map((recruit) => {
    const fighter = view.fighters.find((f) => f?.id === recruit?.hero);
    return candidate(recruit?.hero, fighter?.name, group);
  }));
}

function characterCandidates(docs, scope, views, kind) {
  const heroes = heroCandidates(docs, scope);
  if (scope === CHARACTERS_SCOPE) return [...heroes, ...(kind === 'character' ? byRecords(docs['characters/npcs.json'], 'NPC-tár') : [])];
  const campaign = campaignOf(docs, scope);
  const ownNpcs = campaign ? byRecords(docs[`${campaign}/characters/npcs.json`], 'A kampány NPC-i') : [];
  const recruits = recruitCandidates(carriedViews(docs, scope, views));
  if (kind === 'character' && scope && scopeKind(docs, scope) === 'campaign') return [...heroes, ...ownNpcs, ...recruits];
  const own = views.flatMap((v) => byRecords(v.fighters, 'Küldetés harcosai'));
  return kind === 'character' ? [...heroes, ...ownNpcs, ...own, ...recruits] : [...own, ...heroes, ...ownNpcs, ...recruits];
}

function sceneCandidates(views, kind, scene) {
  const groups = [];
  for (const view of views) {
    const fighters = new Map(view.fighters.map((f) => [f.id, f.name]));
    for (const { id, doc } of view.scenes) {
      const name = titleOf(doc, id);
      const group = views.length > 1 ? `${view.title} › ${name}` : name;
      let items;
      if (kind === 'entry_point') items = Object.keys(record(doc?.entry_points)).map((key) => candidate(key, key, group));
      else if (kind === 'guard') items = list(doc?.guards).map((g) => candidate(g?.fighter, fighters.get(g?.fighter), group));
      else items = list(doc?.[SCENE_LISTS[kind]]).map((item) => candidate(item?.id, item?.name || item?.title || item?.label, group));
      groups.push({ current: id === scene, items: items.map((c) => ({ ...c, scene: id })) });
    }
  }
  return groups.sort((a, b) => Number(b.current) - Number(a.current)).flatMap((g) => g.items);
}

function walk(value, visit) {
  if (Array.isArray(value)) {
    for (const item of value) walk(item, visit);
  } else if (isPlainObject(value)) {
    visit(value);
    for (const item of Object.values(value)) walk(item, visit);
  }
}

function flagNames(node, add) {
  if (node.op === 'set_flag' || node.op === 'clear_flag') add(node.name);
  add(node.flag);
  add(node.not_flag);
  add(node.requires_flag);
  if (node.complete_on?.event === 'flag') add(node.complete_on.name);
  for (const name of Object.keys(record(node.initial_state?.flags))) add(name);
  for (const name of [...list(node.campaign?.exports), ...list(node.campaign?.imports)]) add(name);
}

function varNames(node, add) {
  if (node.op === 'set_var' || node.op === 'inc_var') add(node.name);
  add(node.var_eq?.name);
  add(node.var_gte?.name);
  for (const name of Object.keys(record(node.initial_state?.vars))) add(name);
  add(node.entry_point_by_var?.var);
}

function usedNames(docs, scope, views, collect) {
  const names = new Set();
  const add = (name) => {
    if (typeof name === 'string' && name) names.add(name);
  };
  const documents = views.flatMap((v) => v.documents);
  const campaign = campaignOf(docs, scope);
  if (campaign) documents.push(docs[`${campaign}/campaign.json`]);
  walk(documents, (node) => collect(node, add));
  return [...names].sort((a, b) => a.localeCompare(b, 'hu'));
}

function missionCandidates(docs, scope) {
  const campaign = campaignOf(docs, scope);
  return missionScopes(docs)
    .filter((m) => !campaign || m.startsWith(`${campaign}/`))
    .sort()
    .map((m) => candidate(lastSegment(m), docs[`${m}/mission.json`]?.title));
}

function campaignCandidates(docs) {
  return Object.keys(docs)
    .filter((id) => id.startsWith('campaigns/') && id.endsWith('/campaign.json'))
    .sort()
    .map((id) => candidate(docs[id]?.id ?? id.split('/')[1], docs[id]?.title));
}

function locationCandidates(docs, scope) {
  const campaign = campaignOf(docs, scope);
  return campaign ? byRecords(docs[`${campaign}/campaign.json`]?.locations, '') : [];
}

export function refCandidates({ docs, scope, reference, kind, scene = null }) {
  const views = scopedMissions(docs, scope).map((mission) => viewOf(docs, mission));
  const many = views.length > 1;
  const from = (fn) => views.flatMap((v) => fn(v, many ? v.title : ''));
  if (SCENE_KINDS.has(kind)) return unique(sceneCandidates(views, kind, scene));
  if (kind === 'character' || kind === 'fighter') return unique(characterCandidates(docs, scope, views, kind));
  if (kind === 'flag') return usedNames(docs, scope, views, flagNames).map((n) => candidate(n, n));
  if (kind === 'var') {
    const names = new Set([...usedNames(docs, scope, views, varNames), ...ENGINE_VARS]);
    return [...names].map((n) => candidate(n, n));
  }
  if (kind === 'item') return unique(carriedViews(docs, scope, views).flatMap(({ view, group }) => byRecords(view.items.items, group)));
  if (kind === 'weapon') {
    const base = Object.entries(reference?.weapons ?? {}).map(([id, w]) => candidate(id, w.name, 'Alapfegyverek'));
    return unique([...from((v) => byRecords(v.weapons, 'Küldetés fegyverei')), ...base]);
  }
  if (kind === 'status') {
    const base = list(reference?.enums?.status).map((o) => candidate(o.value, o.label));
    const own = from((v) => Object.entries(record(v.items.status_effects)).map(([id, s]) => candidate(id, s?.name)));
    return unique([...base, ...own]);
  }
  if (kind === 'dialogue') {
    return unique(from((v, group) => Object.entries(v.dialogues).map(([id, d]) => candidate(id, d?.title, group))));
  }
  if (kind === 'dialogue_result') {
    return unique(from((v) => Object.entries(v.dialogues).flatMap(([id, d]) =>
      Object.values(record(d?.nodes)).flatMap((node) =>
        list(node?.choices).map((c) => candidate(c?.result, c?.result, d?.title || id))
      )
    )));
  }
  if (kind === 'scene') return unique(from((v, group) => v.scenes.map(({ id, doc }) => candidate(id, titleOf(doc, id), group))));
  if (kind === 'node') return unique(from((v, group) => byRecords(v.mission?.nodes, group, 'title')));
  if (kind === 'mission') return unique(missionCandidates(docs, scope));
  if (kind === 'campaign') return unique(campaignCandidates(docs));
  if (kind === 'location') return unique(locationCandidates(docs, scope));
  if (REFERENCE_KINDS[kind]) {
    return Object.entries(reference?.[REFERENCE_KINDS[kind]] ?? {}).map(([id, entry]) => candidate(id, entry?.name));
  }
  return [];
}

const fold = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function filterCandidates(candidates, query) {
  const needle = fold(query.trim());
  if (!needle) return candidates;
  return candidates.filter((c) => fold(c.label).includes(needle) || fold(c.id).includes(needle));
}

export function matchTyped(candidates, text) {
  const needle = fold(text.trim());
  const byId = candidates.find((c) => fold(c.id) === needle);
  if (byId) return byId;
  const labelled = candidates.filter((c) => fold(c.label) === needle);
  return labelled.length === 1 ? labelled[0] : null;
}
