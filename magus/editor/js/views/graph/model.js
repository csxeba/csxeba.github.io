import { list } from '../../scopes.js';

const record = (value) => (value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {});

export function reachable(mission) {
  const byId = new Map(list(mission?.nodes).map((n) => [n.id, n]));
  const found = new Set();
  const queue = byId.has(mission?.start_node) ? [mission.start_node] : [];
  queue.forEach((id) => found.add(id));
  while (queue.length) {
    for (const transition of list(byId.get(queue.shift()).transitions)) {
      if (byId.has(transition.to) && !found.has(transition.to)) {
        found.add(transition.to);
        queue.push(transition.to);
      }
    }
  }
  return found;
}

export function deadEnds(mission) {
  const ids = new Set(list(mission?.nodes).map((n) => n.id));
  return new Set(list(mission?.nodes)
    .filter((n) => n.type !== 'debrief' && !list(n.transitions).some((t) => ids.has(t.to)))
    .map((n) => n.id));
}

export function incoming(mission, nodeId) {
  return list(mission?.nodes).flatMap((node) =>
    list(node.transitions).filter((t) => t.to === nodeId).map((transition) => ({ node, transition })));
}

export function freshId(base, taken) {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}_${n}`)) n += 1;
  return `${base}_${n}`;
}

export const transitionIds = (mission) => list(mission?.nodes).flatMap((n) => list(n.transitions).map((t) => t.id));

export function splitTrigger(trigger, reference) {
  const text = typeof trigger === 'string' ? trigger : '';
  const known = list(reference?.triggers);
  const exact = known.find((t) => !t.ref && t.prefix === text);
  if (exact) return { prefix: exact.prefix, value: '' };
  const prefixed = known.find((t) => t.ref && text.startsWith(t.prefix));
  if (prefixed) return { prefix: prefixed.prefix, value: text.slice(prefixed.prefix.length) };
  return { prefix: null, value: text };
}

export const joinTrigger = (prefix, value) => (prefix.endsWith(':') ? `${prefix}${value}` : prefix);

export function newNode(mission, type, title) {
  const ids = list(mission?.nodes).map((n) => n.id);
  const node = { id: freshId(`uj_${type}`, ids), type, title, summary: '', transitions: [] };
  if (type === 'briefing') node.briefing = newBriefing(node.id);
  if (type === 'debrief') node.debrief = newDebrief(node.id);
  return node;
}

export const newBriefing = (nodeId) => ({
  patron: '',
  hook: '',
  objective: '',
  reward_gold: 0,
  night_warning: '',
  tts_line_id: `${nodeId}_szoveg`
});

export const newDebrief = (nodeId) => ({
  outcome: 'victory',
  headline: '',
  base_text: '',
  reward_gold: 0,
  tts_line_id: `${nodeId}_szoveg`
});

export function duplicatedNode(mission, nodeId) {
  const source = list(mission?.nodes).find((n) => n.id === nodeId);
  if (!source) return null;
  const copy = structuredClone(source);
  copy.id = freshId(`${source.id}_masolat`, list(mission.nodes).map((n) => n.id));
  copy.title = `${source.title} (másolat)`;
  const taken = transitionIds(mission);
  for (const transition of list(copy.transitions)) {
    transition.id = freshId(`${transition.id}_masolat`, taken);
    taken.push(transition.id);
  }
  return copy;
}

export function dialogueResults(dialogue) {
  return Object.values(record(dialogue?.nodes)).flatMap((n) => list(n?.choices).map((c) => c.result).filter(Boolean));
}

export function suggestedTrigger({ node, scene, dialogue }) {
  const used = new Set(list(node.transitions).map((t) => t.trigger));
  const candidates = [];
  if (node.type === 'briefing') candidates.push('briefing_accept');
  if (dialogue) candidates.push(...dialogueResults(dialogue).map((r) => `dialogue:${r}`));
  if (node.type === 'combat') candidates.push('combat:victory', 'combat:defeat');
  if (scene) {
    candidates.push(...list(scene.exits).map((e) => `exit:${e.id}`));
    candidates.push(...list(scene.interactables).map((i) => `interact:${i.id}`));
    candidates.push('combat:victory', 'combat:defeat');
  }
  candidates.push('briefing_accept', 'combat:victory');
  return candidates.find((c) => !used.has(c)) ?? candidates[0];
}

export function newTransition(mission, context, targetId) {
  const { node } = context;
  const target = list(mission.nodes).find((n) => n.id === targetId);
  const trigger = suggestedTrigger(context);
  const transition = {
    id: freshId(`el_${node.id}_${targetId}`, transitionIds(mission)),
    label: target?.title || targetId,
    trigger,
    to: targetId
  };
  if (trigger === 'combat:defeat') transition.kind = 'combat_defeat';
  return transition;
}

export function orderedNodes(mission, depthOf) {
  return [...list(mission?.nodes)].sort((a, b) => (depthOf.get(a.id) ?? 0) - (depthOf.get(b.id) ?? 0));
}
