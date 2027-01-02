import { setKey } from '../../forms/values.js';
import { conditionText } from '../../story-text.js';

export const NODE_ID = /^[a-z0-9_]+$/;
const RESULT_ID = /^[a-z0-9][a-z0-9_-]*$/;
const RESERVED_RESULTS = new Set(['continue', 'confirm']);

export function applyField(record, next, name) {
  return setKey(record, name, next[name], Object.keys(record));
}

export function resultIdError(id) {
  if (typeof id !== 'string' || !RESULT_ID.test(id)) {
    return 'Az eredmény azonosítója kisbetűvel vagy számmal kezdődjön, és csak kisbetűt, számjegyet, kötőjelet és aláhúzást tartalmazhat.';
  }
  if (RESERVED_RESULTS.has(id)) return 'Ezt az eredménynevet a motor használja.';
  return null;
}

export function choicesNeedConfirm(choices) {
  const list = Array.isArray(choices) ? choices : [];
  return list.length > 1 || list.some((choice) => (Array.isArray(choice?.effects) && choice.effects.length > 0) || choice?.when !== undefined || choice?.once === true);
}

function reaches(edges, start, target) {
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const current = queue.shift();
    for (const next of edges.get(current) ?? []) {
      if (next === target) return true;
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return false;
}

export function cycleProblem(dialogue) {
  const nodes = nodesOf(dialogue);
  const ids = Object.keys(nodes);
  const auto = new Map();
  const edges = new Map();
  for (const id of ids) {
    const node = nodes[id];
    const autoTargets = typeof node?.next === 'string' && Object.hasOwn(nodes, node.next) ? [node.next] : [];
    auto.set(id, autoTargets);
    const targets = [...autoTargets];
    for (const choice of Array.isArray(node?.choices) ? node.choices : []) {
      if (typeof choice?.next === 'string' && Object.hasOwn(nodes, choice.next)) targets.push(choice.next);
    }
    edges.set(id, targets);
  }
  for (const id of [...ids].sort()) {
    if ((auto.get(id) ?? []).some((target) => reaches(auto, target, id))) {
      return { node: id, reason: 'automatic' };
    }
  }
  const escaping = new Set();
  for (const [id, node] of Object.entries(nodes)) {
    if ((Array.isArray(node?.choices) ? node.choices : []).some((choice) => (
      typeof choice?.result === 'string' && choice.result !== '' && choice?.when === undefined && choice?.once !== true
    ))) escaping.add(id);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const [id, node] of Object.entries(nodes)) {
      if (escaping.has(id)) continue;
      const leaves = [
        ...(typeof node?.next === 'string' ? [node.next] : []),
        ...(Array.isArray(node?.choices) ? node.choices : [])
          .filter((choice) => choice?.when === undefined && choice?.once !== true && typeof choice?.next === 'string')
          .map((choice) => choice.next)
      ];
      if (leaves.some((target) => escaping.has(target))) {
        escaping.add(id);
        changed = true;
      }
    }
  }
  for (const id of [...ids].sort()) {
    if (escaping.has(id)) continue;
    if ((edges.get(id) ?? []).some((target) => reaches(edges, target, id))) {
      return { node: id, reason: 'no_exit' };
    }
  }
  return null;
}

export function targetsOf(node) {
  if (!node || typeof node !== 'object') return [];
  const found = [];
  if (typeof node.next === 'string') found.push({ choice: null, target: node.next });
  (Array.isArray(node.choices) ? node.choices : []).forEach((choice, index) => {
    if (typeof choice?.next === 'string') found.push({ choice: index, target: choice.next });
  });
  return found;
}

function nodesOf(dialogue) {
  return dialogue && typeof dialogue.nodes === 'object' && dialogue.nodes !== null ? dialogue.nodes : {};
}

export function reachable(dialogue) {
  const nodes = nodesOf(dialogue);
  const seen = new Set();
  if (!Object.hasOwn(nodes, dialogue?.start)) return seen;
  const queue = [dialogue.start];
  while (queue.length) {
    const id = queue.shift();
    if (seen.has(id)) continue;
    seen.add(id);
    for (const { target } of targetsOf(nodes[id])) {
      if (Object.hasOwn(nodes, target) && !seen.has(target)) queue.push(target);
    }
  }
  return seen;
}

export function readingOrder(dialogue) {
  const nodes = nodesOf(dialogue);
  const order = [];
  const seen = new Set();
  const visit = (start) => {
    const stack = [start];
    while (stack.length) {
      const id = stack.pop();
      if (seen.has(id)) continue;
      seen.add(id);
      order.push(id);
      const next = targetsOf(nodes[id])
        .map(({ target }) => target)
        .filter((target) => Object.hasOwn(nodes, target) && !seen.has(target));
      stack.push(...next.reverse());
    }
  };
  if (Object.hasOwn(nodes, dialogue?.start)) visit(dialogue.start);
  for (const id of Object.keys(nodes)) if (!seen.has(id)) order.push(id);
  return order;
}

export function problemsOf(dialogue) {
  const nodes = nodesOf(dialogue);
  const ids = Object.keys(nodes);
  const problems = [];
  if (!ids.length) return [{ code: 'empty', node: null }];
  if (!Object.hasOwn(nodes, dialogue.start)) problems.push({ code: 'missing_start', node: null });
  const live = reachable(dialogue);
  for (const id of ids) {
    const node = nodes[id];
    const choices = Array.isArray(node?.choices) ? node.choices : [];
    const hasNext = typeof node?.next === 'string';
    if (!hasNext && !choices.length) problems.push({ code: 'no_exit', node: id, choice: null });
    if (hasNext && choices.length) problems.push({ code: 'both_exits', node: id, choice: null });
    if (choices.length && choices.every((choice) => choice?.when !== undefined)) {
      problems.push({ code: 'all_conditional', node: id, choice: null });
    }
    choices.forEach((choice, index) => {
      const hasTarget = typeof choice?.next === 'string';
      const hasResult = typeof choice?.result === 'string' && choice.result !== '';
      if (hasTarget && hasResult) problems.push({ code: 'both_targets', node: id, choice: index });
      if (!hasTarget && !hasResult) problems.push({ code: 'no_target', node: id, choice: index });
    });
    for (const { choice, target } of targetsOf(node)) {
      if (!Object.hasOwn(nodes, target)) problems.push({ code: 'dangling', node: id, choice, target });
    }
    if (!live.has(id)) problems.push({ code: 'unreachable', node: id, choice: null });
  }
  const cycle = cycleProblem(dialogue);
  if (cycle !== null) problems.push({ code: 'dialogue_cycle', node: cycle.node, choice: null, reason: cycle.reason });
  return problems;
}

export function incomingLinks(dialogue, id) {
  const links = [];
  for (const [node, record] of Object.entries(nodesOf(dialogue))) {
    for (const link of targetsOf(record)) if (link.target === id) links.push({ node, choice: link.choice });
  }
  return links;
}

export function proposeNodeId(dialogue, base = 'sor') {
  const nodes = nodesOf(dialogue);
  let n = 1;
  while (Object.hasOwn(nodes, `${base}_${n}`)) n += 1;
  return `${base}_${n}`;
}

export function proposeDialogueId(dialogues, base = 'uj_parbeszed') {
  let candidate = base;
  let n = 2;
  while (Object.hasOwn(dialogues ?? {}, candidate)) {
    candidate = `${base}_${n}`;
    n += 1;
  }
  return candidate;
}

export function nodeError(dialogue, id) {
  if (typeof id !== 'string' || !NODE_ID.test(id)) return 'Kisbetű, számjegy és aláhúzás adható meg.';
  if (Object.hasOwn(nodesOf(dialogue), id)) return 'Ilyen azonosítójú csomópont már van.';
  return null;
}

export function renameNode(dialogue, from, to) {
  const nodes = nodesOf(dialogue);
  if (!Object.hasOwn(nodes, from)) return { error: 'missing' };
  if (from === to) return { error: null };
  const message = nodeError(dialogue, to);
  if (message) return { error: message };
  const renamed = Object.entries(nodes).map(([key, node]) => [key === from ? to : key, node]);
  for (const key of Object.keys(nodes)) delete nodes[key];
  for (const [key, node] of renamed) nodes[key] = node;
  const relink = (value) => (value === from ? to : value);
  if (dialogue.start === from) dialogue.start = to;
  for (const node of Object.values(nodes)) {
    if (typeof node.next === 'string') node.next = relink(node.next);
    for (const choice of Array.isArray(node.choices) ? node.choices : []) {
      if (typeof choice?.next === 'string') choice.next = relink(choice.next);
    }
  }
  return { error: null };
}

export function removeNode(dialogue, id, target) {
  const nodes = nodesOf(dialogue);
  if (!Object.hasOwn(nodes, id)) return false;
  if (typeof target === 'string') {
    for (const node of Object.values(nodes)) {
      if (node?.next === id) node.next = target;
      for (const choice of Array.isArray(node?.choices) ? node.choices : []) {
        if (choice?.next === id) choice.next = target;
      }
    }
  }
  delete nodes[id];
  return true;
}

export function newNode(dialogueId, id, { speaker = 'narrator', speakerName = 'Mesélő' } = {}) {
  return {
    speaker,
    speaker_name: speakerName,
    text: '',
    tts_line_id: `${dialogueId}_${id}`,
    choices: [{ id: 'tovabb', label: 'Tovább' }]
  };
}

export function linkNewNode(dialogue, from, choice, id) {
  const nodes = nodesOf(dialogue);
  const parent = nodes[from];
  nodes[id] = newNode(dialogue.id, id, { speaker: parent.speaker, speakerName: parent.speaker_name });
  if (choice === null) {
    delete parent.choices;
    parent.next = id;
    return;
  }
  const target = parent.choices[choice];
  delete target.result;
  target.next = id;
}

export function playStep(dialogue, nodeId, namer) {
  const nodes = nodesOf(dialogue);
  if (!Object.hasOwn(nodes, nodeId)) return { missing: nodeId, options: [] };
  const node = nodes[nodeId];
  const choices = Array.isArray(node.choices) && node.choices.length
    ? node.choices.map((choice, index) => ({
      index,
      label: choice.label,
      once: choice.once === true,
      condition: choice.when === undefined ? null : conditionText(choice.when, namer),
      next: typeof choice.next === 'string' ? choice.next : null,
      result: typeof choice.result === 'string' ? choice.result : null,
      dangling: typeof choice.next === 'string' && !Object.hasOwn(nodes, choice.next),
      effects: Array.isArray(choice.effects) ? choice.effects.length : 0
    }))
    : typeof node.next === 'string'
      ? [{ index: 0, label: 'Tovább', once: false, condition: null, next: node.next, result: null, dangling: !Object.hasOwn(nodes, node.next), effects: 0 }]
      : [];
  return { missing: null, node: { id: nodeId, speaker: node.speaker, speakerName: node.speaker_name, text: node.text }, options: choices };
}
