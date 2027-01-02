import { list } from '../../scopes.js';

export const MAX_LOCATIONS = 12;

const record = (value) => (value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {});

export const campaignId = (scope) => scope.split('/').pop();

export function conditionLinks(condition, negated = false, out = []) {
  for (const [key, value] of Object.entries(record(condition))) {
    if (key === 'all' || key === 'any') list(value).forEach((inner) => conditionLinks(inner, negated, out));
    else if (key === 'completed') out.push({ type: 'completed', name: value, negated });
    else if (key === 'not_completed') out.push({ type: 'completed', name: value, negated: !negated });
    else if (key === 'completed_count') list(value?.of).forEach((name) => out.push({ type: 'completed', name, negated }));
    else if (key === 'flag') out.push({ type: 'flag', name: value, negated });
    else if (key === 'not_flag') out.push({ type: 'flag', name: value, negated: !negated });
  }
  return out;
}

function writtenFlags(docs, missionScope) {
  const found = new Set(list(docs[`${missionScope}/mission.json`]?.campaign?.exports));
  const walk = (value) => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') {
      if (value.op === 'set_flag' && value.value !== false) found.add(value.name);
      Object.values(value).forEach(walk);
    }
  };
  for (const [id, doc] of Object.entries(docs)) {
    if (id.startsWith(`${missionScope}/`)) walk(doc);
  }
  return found;
}

export function arrows(docs, scope) {
  const locations = list(docs[`${scope}/campaign.json`]?.locations);
  const flags = new Map();
  const writers = (name) => locations.filter((l) => {
    if (!flags.has(l.mission)) flags.set(l.mission, writtenFlags(docs, `${scope}/${l.mission}`));
    return flags.get(l.mission).has(name);
  });
  const found = new Map();
  for (const target of locations) {
    for (const link of conditionLinks(target.when)) {
      const sources = link.type === 'completed' ? locations.filter((l) => l.mission === link.name) : writers(link.name);
      for (const source of sources) {
        if (source.id === target.id) continue;
        const key = `${source.id}>${target.id}>${link.negated}`;
        const label = link.type === 'completed' ? (link.negated ? 'ha nem teljesült' : '') : link.name;
        if (!found.has(key)) found.set(key, { from: source.id, to: target.id, negated: link.negated, labels: [] });
        if (label) found.get(key).labels.push(label);
      }
    }
  }
  return [...found.values()];
}

export function missionFolders(docs, scope) {
  return Object.keys(docs)
    .filter((id) => id.startsWith(`${scope}/`) && id.endsWith('/mission.json'))
    .map((id) => id.slice(scope.length + 1, -'/mission.json'.length))
    .sort();
}

export function unplaced(docs, scope) {
  const used = new Set(list(docs[`${scope}/campaign.json`]?.locations).map((l) => l.mission));
  return missionFolders(docs, scope).filter((folder) => !used.has(folder));
}

export function chain(docs, scope) {
  const all = Object.entries(docs)
    .filter(([id]) => id.startsWith('campaigns/') && id.endsWith('/campaign.json'))
    .map(([id, doc]) => ({
      scope: id.slice(0, -'/campaign.json'.length),
      id: doc?.id,
      title: doc?.title || doc?.id,
      imports: list(doc?.imports).map((entry) => entry?.campaign).filter((value) => typeof value === 'string')
    }));
  const current = all.find((c) => c.scope === scope);
  if (!current) return [];
  const seen = new Set([current.scope]);
  const earlier = [];
  const pending = [...current.imports];
  while (pending.length) {
    const target = pending.shift();
    const previous = all.find((c) => c.id === target && !seen.has(c.scope));
    if (!previous) continue;
    seen.add(previous.scope);
    earlier.unshift(previous);
    pending.push(...previous.imports);
  }
  const later = [];
  const queue = [current];
  while (queue.length) {
    const at = queue.shift();
    for (const next of all.filter((c) => c.imports.includes(at.id) && !seen.has(c.scope))) {
      seen.add(next.scope);
      later.push(next);
      queue.push(next);
    }
  }
  return [...earlier, current, ...later];
}

export const clampPosition = (x, y) => [x, y].map((v) => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10);

export function positionOf(value) {
  const valid = Array.isArray(value) && value.length === 2
    && value.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100);
  return valid ? value : [50, 50];
}

export function freeLocationId(locations, base) {
  const used = new Set(list(locations).map((l) => l.id));
  let id = base;
  for (let n = 2; used.has(id); n += 1) id = `${base}_${n}`;
  return id;
}

export function newLocation(locations, folder, title) {
  const index = list(locations).length;
  return {
    id: freeLocationId(locations, folder),
    name: title || folder,
    pos: [15 + (index % 4) * 23, 35 + Math.floor(index / 4) * 30],
    mission: folder,
    when: null,
    teaser: ''
  };
}

export function removalProblems(campaign, location) {
  const problems = [];
  if (list(campaign.locations).length <= 1) problems.push('A kampányban legalább egy helyszínnek maradnia kell.');
  if (campaign.final_mission === location.mission) problems.push('Ez a záró küldetés; előbb válassz másik zárót a kampány adatainál.');
  return problems;
}

export function dependents(campaign, location) {
  return list(campaign.locations).filter((l) => l.id !== location.id
    && conditionLinks(l.when).some((link) => link.type === 'completed' && link.name === location.mission));
}
