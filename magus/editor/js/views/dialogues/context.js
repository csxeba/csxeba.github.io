import { el } from '../../dom.js';

const memory = new Map();

export function memoryFor(scope) {
  if (!memory.has(scope)) memory.set(scope, { query: '', nodeId: null, play: null, voicesOpen: false });
  return memory.get(scope);
}

export function dialogueDocId(store) {
  const mission = store.state.mission;
  return mission ? `${store.state.scope}/${mission.resources.dialogues}` : null;
}

export function dialogueDoc(store) {
  const docId = dialogueDocId(store);
  return docId ? store.doc(docId) : undefined;
}

export function speakerOptions(store) {
  const doc = dialogueDoc(store) ?? {};
  const seen = new Map();
  const add = (value, label) => {
    if (typeof value === 'string' && value && !seen.has(value)) seen.set(value, label);
  };
  for (const key of Object.keys(doc.voice_casting ?? {})) add(key, key);
  for (const fighter of store.state.fighters ?? []) add(fighter.id, fighter.name ? `${fighter.name} (${fighter.id})` : fighter.id);
  for (const dialogue of Object.values(doc.dialogues ?? {})) {
    for (const node of Object.values(dialogue.nodes ?? {})) add(node.speaker, node.speaker);
  }
  return [...seen].map(([value, label]) => ({ value, label }));
}

export function excerpt(text, length = 110) {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
  return flat.length > length ? `${flat.slice(0, length - 1)}…` : flat;
}

export function tag(text, tone) {
  return el('span', { className: `tag ${tone}` }, text);
}
