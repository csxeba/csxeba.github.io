export const CHARACTERS_SCOPE = 'characters';

export const list = (value) => (Array.isArray(value) ? value : []);

export function scopeOfDoc(docId) {
  if (docId.startsWith(`${CHARACTERS_SCOPE}/`)) return CHARACTERS_SCOPE;
  const parts = docId.split('/');
  if (parts[0] === 'campaigns') {
    return parts.length > 3 ? parts.slice(0, 3).join('/') : parts.slice(0, 2).join('/');
  }
  return parts[0];
}

export function scopeKind(docs, scope) {
  if (scope === CHARACTERS_SCOPE) return 'characters';
  return docs[`${scope}/campaign.json`] !== undefined ? 'campaign' : 'mission';
}

export function docsOfScope(ids, scope) {
  const prefix = `${scope}/`;
  return ids.filter((id) => id.startsWith(prefix)).sort();
}

export function missionDocs(docs, scope) {
  const mission = docs[`${scope}/mission.json`];
  if (!mission) return null;
  const resources = mission.resources ?? {};
  const join = (rel) => (rel ? `${scope}/${rel}` : null);
  return {
    mission: `${scope}/mission.json`,
    fighters: join(resources.fighters),
    weapons: join(resources.weapons),
    items: join(resources.items),
    dialogues: join(resources.dialogues),
    scenes: Object.fromEntries(Object.entries(resources.scenes ?? {}).map(([id, rel]) => [id, `${scope}/${rel}`]))
  };
}

export function buildScopeTree(docs) {
  const missions = new Map();
  const campaigns = new Map();
  for (const id of Object.keys(docs)) {
    if (id.endsWith('/mission.json')) {
      const scope = id.slice(0, -'/mission.json'.length);
      missions.set(scope, { scope, title: docs[id]?.title || scope });
    } else if (id.startsWith('campaigns/') && id.endsWith('/campaign.json')) {
      const scope = id.slice(0, -'/campaign.json'.length);
      campaigns.set(scope, docs[id]);
    }
  }
  const byTitle = (a, b) => a.title.localeCompare(b.title, 'hu');
  const taken = new Set();
  const campaignNodes = [...campaigns.entries()].map(([scope, doc]) => {
    const order = (doc?.locations ?? []).map((location) => `${scope}/${location.mission}`);
    const rank = (mission) => (order.includes(mission.scope) ? order.indexOf(mission.scope) : order.length);
    const own = [...missions.values()].filter((m) => m.scope.startsWith(`${scope}/`));
    own.forEach((m) => taken.add(m.scope));
    own.sort((a, b) => rank(a) - rank(b) || byTitle(a, b));
    return { scope, title: doc?.title || scope, order: doc?.order ?? 0, missions: own };
  });
  campaignNodes.sort((a, b) => a.order - b.order || byTitle(a, b));
  return {
    campaigns: campaignNodes,
    standalone: [...missions.values()].filter((m) => !taken.has(m.scope)).sort(byTitle),
    characters: { scope: CHARACTERS_SCOPE, title: 'Karaktertár' }
  };
}

export function allScopes(tree) {
  return [
    ...tree.campaigns.flatMap((c) => [c.scope, ...c.missions.map((m) => m.scope)]),
    ...tree.standalone.map((m) => m.scope),
    tree.characters.scope
  ];
}

export function scopeTitle(tree, scope) {
  if (scope === tree.characters.scope) return tree.characters.title;
  for (const campaign of tree.campaigns) {
    if (campaign.scope === scope) return campaign.title;
    const mission = campaign.missions.find((m) => m.scope === scope);
    if (mission) return `${campaign.title} › ${mission.title}`;
  }
  return tree.standalone.find((m) => m.scope === scope)?.title ?? scope;
}

export function removeById(list, id) {
  const at = list.findIndex((item) => item.id === id);
  if (at < 0) return false;
  list.splice(at, 1);
  return true;
}

export function slugify(title) {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function elementId(list, token) {
  if (typeof token === 'string') return token.replace(/^#/, '');
  return list?.[token]?.id ?? null;
}

export function issueTarget(issue, docs) {
  const docId = issue.doc;
  if (!docId) return null;
  const path = issue.path ?? [];
  const scope = scopeOfDoc(docId);
  if (docId.endsWith('/campaign.json')) {
    if (path[0] === 'locations' && path.length > 1) {
      const id = elementId(docs[docId]?.locations, path[1]);
      if (id) return { scope, view: 'campaign', selection: { kind: 'location', id, doc: docId, path } };
    }
    return { scope, view: 'campaign', selection: { kind: 'settings', id: String(path[0] ?? 'settings'), doc: docId, path } };
  }
  if (scope === CHARACTERS_SCOPE) {
    const id = path.length ? elementId(docs[docId], path[0]) : null;
    return { scope, view: 'characters', selection: id ? { kind: 'character', id, doc: docId, path } : null };
  }
  const files = missionDocs(docs, scope);
  const select = (view, kind, id) => ({ scope, view, selection: id ? { kind, id, doc: docId, path } : null });
  if (docId === `${scope}/mission.json`) {
    if (path[0] === 'nodes' && path.length > 1) {
      const nodeId = elementId(docs[docId]?.nodes, path[1]);
      const trAt = path.indexOf('transitions');
      if (trAt >= 0 && path.length > trAt + 1 && nodeId) {
        const node = list(docs[docId]?.nodes).find((n) => n.id === nodeId);
        const trId = elementId(node?.transitions, path[trAt + 1]);
        if (trId) return { scope, view: 'graph', selection: { kind: 'transition', id: trId, node: nodeId, doc: docId, path } };
      }
      return select('graph', 'node', nodeId);
    }
    return { scope, view: 'graph', selection: { kind: 'mission', id: String(path[0] ?? 'mission'), doc: docId, path } };
  }
  const scene = Object.entries(files?.scenes ?? {}).find(([, id]) => id === docId);
  if (scene) return select('map', 'scene', scene[0]);
  if (docId === files?.dialogues) {
    if (path[0] === 'voice_casting') {
      return { scope, view: 'dialogues', selection: { kind: 'voices', id: path[1] ? String(path[1]) : 'voices', doc: docId, path } };
    }
    return select('dialogues', 'dialogue', path[0] === 'dialogues' && path.length > 1 ? elementId(null, path[1]) : null);
  }
  if (docId === files?.fighters) {
    return select('characters', 'fighter', path.length ? elementId(docs[docId], path[0]) : null);
  }
  if (docId === files?.weapons) return select('items', 'weapon', path.length ? elementId(docs[docId], path[0]) : null);
  if (docId === files?.items) {
    if (path[0] === 'items' && path.length > 1) return select('items', 'item', elementId(docs[docId]?.items, path[1]));
    if (path[0] === 'status_effects' && path.length > 1) return select('items', 'status', elementId(null, path[1]));
    return select('items', 'item', null);
  }
  return select('json', 'document', docId);
}
