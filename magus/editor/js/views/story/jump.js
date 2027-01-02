import { issueTarget, list, scopeOfDoc } from '../../scopes.js';

const SCENE_ELEMENTS = {
  doors: 'door',
  interactables: 'interactable',
  exits: 'exit',
  npcs: 'npc',
  secret_walls: 'secret_wall',
  traps: 'trap',
  triggers: 'trigger',
  encounters: 'encounter',
  guards: 'guard',
  guides: 'guide',
  entry_points: 'entry_point'
};

function ident(list, token) {
  if (typeof token === 'string') return token.replace(/^#/, '');
  const item = Array.isArray(list) ? list[token] : null;
  return item?.id ?? item?.fighter ?? item?.hero ?? null;
}

const go = (scope, view, kind, id, doc, path) => ({ scope, view, selection: id === null ? null : { kind, id, doc, path } });

export function jumpTarget(ref, docs) {
  const { doc, path = [] } = ref;
  const scope = scopeOfDoc(doc);
  const value = docs[doc];
  if (doc.endsWith('/campaign.json')) {
    if (path[0] === 'locations' && path.length > 1) return go(scope, 'campaign', 'location', ident(value?.locations, path[1]), doc, path);
    return go(scope, 'campaign', 'settings', String(path[0] ?? 'settings'), doc, path);
  }
  if (doc === `${scope}/mission.json`) {
    if (path[0] === 'nodes' && path.length > 1) {
      const nodeId = ident(value?.nodes, path[1]);
      const at = path.indexOf('transitions');
      if (at >= 0 && path.length > at + 1) {
        const node = list(value?.nodes).find((n) => n.id === nodeId);
        const id = ident(node?.transitions, path[at + 1]);
        return { scope, view: 'graph', selection: { kind: 'transition', id, node: nodeId, doc, path } };
      }
      return go(scope, 'graph', 'node', nodeId, doc, path);
    }
    return go(scope, 'graph', 'mission', String(path[0] ?? 'mission'), doc, path);
  }
  const sceneFolder = `${scope}/scenes/`;
  if (doc.startsWith(sceneFolder)) {
    const sceneId = value?.id ?? doc.slice(sceneFolder.length, -'.json'.length);
    const kind = SCENE_ELEMENTS[path[0]];
    if (kind && path.length > 1) return go(scope, 'map', kind, ident(value?.[path[0]], path[1]), doc, path);
    return go(scope, 'map', 'scene', sceneId, doc, path);
  }
  return issueTarget({ doc, path }, docs) ?? { scope, view: 'json', selection: { kind: 'document', id: doc, doc, path } };
}

export function follow(ctx, ref) {
  const target = jumpTarget(ref, ctx.store.docs());
  ctx.navigate(target.view, target.selection, target.scope);
}
