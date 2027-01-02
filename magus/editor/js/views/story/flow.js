import { scopeOfDoc } from '../../scopes.js';
import { jumpTarget } from './jump.js';

export const KIND_NAMES = { flag: 'Jelző', var: 'Változó', item: 'Tárgy' };

export const PROBLEMS = { never_set: 'Senki sem állítja be', never_read: 'Senki sem olvassa' };

const fold = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function missionTitleOf(doc, docs) {
  const scope = scopeOfDoc(doc);
  if (!docs[`${scope}/mission.json`]) return null;
  const parts = scope.split('/');
  if (parts.length !== 3 || parts[0] !== 'campaigns') return null;
  const campaign = parts.slice(0, 2).join('/');
  if (!docs[`${campaign}/campaign.json`]) return null;
  const missions = Object.keys(docs).filter((id) => id.startsWith(`${campaign}/`) && id.endsWith('/mission.json'));
  if (missions.length < 2) return null;
  return docs[`${scope}/mission.json`].title || null;
}

function named(value, id) {
  return value && value !== id ? value : null;
}

const SCENE_KIND_LABELS = {
  door: 'ajtó',
  interactable: 'tárgy',
  exit: 'kijárat',
  npc: 'NPC',
  guard: 'őr',
  encounter: 'harc',
  secret_wall: 'titkos fal',
  trap: 'csapda',
  trigger: 'esemény'
};

export function placeName(ref, docs, namer) {
  const { view, selection } = jumpTarget(ref, docs);
  let name = null;
  if (selection) {
    const doc = docs[selection.doc];
    if (view === 'map') {
      const sceneTitle = doc?.name;
      if (selection.kind === 'scene') name = sceneTitle || null;
      else {
        const element = named(namer.name(selection.kind, selection.id, doc?.id), selection.id);
        const fighter = ['npc', 'guard'].includes(selection.kind) && !element
          ? named(namer.name('fighter', selection.id), selection.id)
          : null;
        const kindLabel = SCENE_KIND_LABELS[selection.kind];
        if (sceneTitle && element) name = `${sceneTitle} · ${element}`;
        else if (sceneTitle && fighter) name = `${sceneTitle} · ${fighter}`;
        else if (sceneTitle && kindLabel) name = `${sceneTitle} · ${kindLabel} ${selection.id}`;
      }
    } else if (view === 'dialogues' && selection.kind === 'dialogue') {
      const title = named(namer.name('dialogue', selection.id), selection.id);
      name = title ? `Párbeszéd: ${title}` : null;
    } else if (view === 'graph' && selection.kind === 'node') {
      const node = (doc?.nodes ?? []).find((n) => n?.id === selection.id);
      name = node?.title || null;
    } else if (view === 'graph' && selection.kind === 'transition') {
      const node = (doc?.nodes ?? []).find((n) => n?.id === selection.node);
      const transition = (node?.transitions ?? []).find((t) => t?.id === selection.id);
      name = node?.title && transition?.label ? `${node.title} · ${transition.label}` : null;
    } else if (view === 'graph' && selection.kind === 'mission') {
      name = 'Küldetés adatai';
    } else if (view === 'campaign' && selection.kind === 'settings') {
      name = 'Kampány adatai';
    } else if (view === 'campaign' && selection.kind === 'location') {
      const location = (doc?.locations ?? []).find((l) => l?.id === selection.id);
      const title = location?.name ?? location?.title;
      name = title ? `Helyszín: ${title}` : null;
    }
  }
  const text = name ?? ref.label ?? ref.id;
  const mission = missionTitleOf(ref.doc, docs);
  return mission ? `${mission}: ${text}` : text;
}

export function filterRows(entries, { kind = '', problem = false, query = '' } = {}, nameOf = (entry) => entry.id) {
  const needle = fold(query.trim());
  return entries.filter((entry) => (!kind || entry.kind === kind)
    && (!problem || entry.problem)
    && (!needle || fold(entry.id).includes(needle) || fold(nameOf(entry)).includes(needle)));
}

export function origins(entry) {
  const parts = [];
  if (entry.initial !== null && entry.initial !== undefined) {
    parts.push(entry.kind === 'item' ? 'kezdő tárgy' : `kezdőérték: ${entry.initial === true ? 'igen' : entry.initial === false ? 'nem' : entry.initial}`);
  }
  if (entry.imported) parts.push('átvett');
  if (entry.exported) parts.push('továbbvitt');
  return parts;
}

export function renameScopes(entry, scope, campaign) {
  if (!campaign) {
    const shared = scope.startsWith('campaigns/') && (entry.kind === 'item' || (entry.kind === 'flag' && (entry.imported || entry.exported)));
    return [shared ? scope.slice(0, scope.lastIndexOf('/')) : scope];
  }
  if (entry.kind !== 'var') return [scope];
  return [...new Set([...entry.writers, ...entry.readers].map((ref) => scopeOfDoc(ref.doc)).filter((s) => s !== scope))].sort();
}
