import { el, button } from '../../dom.js';
import { blocks, spans } from './markdown.js';
import { mergeText } from './merge-text.js';

const memory = new Map();

function inline(node, text) {
  for (const span of spans(text)) node.append(span.style ? el(span.style, {}, span.text) : document.createTextNode(span.text));
  return node;
}

export function preview(source) {
  return blocks(source).map((block) => {
    if (block.type === 'heading') return inline(el(`h${Math.min(block.level + 2, 6)}`, {}), block.text);
    if (block.type === 'p' || block.type === 'blockquote') return inline(el(block.type, {}), block.text);
    if (block.type === 'pre') return el('pre', {}, block.text);
    if (block.type === 'hr') return el('hr', {});
    const list = el(block.type, {});
    for (const entry of block.items) list.append(inline(el('li', {}), entry));
    return list;
  });
}

function caretPosition(from, to, at) {
  const max = Math.min(from.length, to.length);
  let prefix = 0;
  while (prefix < max && from[prefix] === to[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < max - prefix && from[from.length - 1 - suffix] === to[to.length - 1 - suffix]) suffix += 1;
  if (at <= prefix) return at;
  if (at >= from.length - suffix) return at + to.length - from.length;
  return prefix + Math.min(at - prefix, Math.max(0, to.length - suffix - prefix));
}

export function createNarrative(body, ctx, { scope }) {
  const { store } = ctx;
  const docId = `${scope}/narrative.md`;
  if (typeof store.doc(docId) !== 'string') {
    const empty = el('div', { className: 'pane-scroll' });
    const box = el('div', { className: 'story-empty' });
    empty.append(box);
    box.append(el('p', {}, 'Ehhez még nincs elbeszélés.'), button('Elbeszélés létrehozása', async () => {
      const title = store.doc(`${scope}/mission.json`)?.title ?? store.doc(`${scope}/campaign.json`)?.title ?? scope;
      try {
        await store.createText(docId, 'Új elbeszélés', `# ${title}\n\n`);
      } catch (error) {
        ctx.toast(error.message, 'err');
        return;
      }
      memory.delete(docId);
      body.replaceChildren();
      createNarrative(body, ctx, { scope });
    }, 'btn btn-sm btn-primary'));
    memory.delete(docId);
    body.append(empty);
    return undefined;
  }
  let state = memory.get(docId);
  if (!state) {
    const current = store.doc(docId);
    state = { base: current, mine: current, conflict: null };
    memory.set(docId, state);
  } else if (state.conflict) {
    const synced = store.baseOf(docId);
    if (typeof synced === 'string') state.conflict.theirs = synced;
  } else {
    const synced = store.baseOf(docId);
    if (typeof synced === 'string') state.base = synced;
    if (store.doc(docId) !== state.mine) state.mine = store.doc(docId);
  }
  const split = el('div', { className: 'story-narrative' });
  const bar = el('div', { className: 'row-inline', 'data-key': 'conflict' });
  const keepMineButton = button('Az én szövegem maradjon', keepMine, 'btn btn-sm btn-primary');
  keepMineButton.dataset.key = 'conflict-mine';
  const keepTheirsButton = button('Az övé maradjon', keepTheirs, 'btn btn-sm');
  keepTheirsButton.dataset.key = 'conflict-theirs';
  bar.append(el('span', {}, 'Ugyanezt a részt közben más is átírta.'), keepMineButton, keepTheirsButton);
  const setBar = (shown) => {
    bar.hidden = !shown;
    bar.style.display = shown ? 'flex' : 'none';
  };
  setBar(Boolean(state.conflict));
  const text = el('textarea', { 'aria-label': 'Elbeszélés szövege', 'data-key': 'narrative', spellcheck: 'true' });
  text.value = state.mine;
  const output = el('div', { className: 'pane-scroll story-preview' });
  const draw = () => output.replaceChildren(...preview(text.value));
  text.addEventListener('input', () => {
    state.mine = text.value;
    store.setText(docId, text.value);
    draw();
  });
  const stopWatch = store.watchText(docId, ({ mine, theirs }) => {
    if (state.conflict) {
      state.base = theirs;
      state.conflict = { mine: state.mine, theirs };
      return;
    }
    const merged = mergeText(state.base, mine, theirs);
    if (merged === null) {
      state.conflict = { mine, theirs };
      setBar(true);
      store.holdText(docId);
      return;
    }
    const previous = text.value;
    const start = text.selectionStart;
    const end = text.selectionEnd;
    state.base = theirs;
    state.mine = merged;
    text.value = merged;
    text.setSelectionRange(caretPosition(previous, merged, start), caretPosition(previous, merged, end));
    store.setText(docId, merged);
    draw();
  });
  const stopSync = store.subscribe((_state, reason) => {
    if (reason !== 'sync' || state.conflict) return;
    const synced = store.baseOf(docId);
    if (typeof synced === 'string') state.base = synced;
  });
  function keepMine() {
    if (!state.conflict) return;
    state.conflict = null;
    setBar(false);
    text.value = state.mine;
    draw();
    store.setText(docId, state.mine);
    store.releaseText(docId);
  }
  function keepTheirs() {
    if (!state.conflict) return;
    const theirs = state.conflict.theirs;
    const previous = text.value;
    const start = text.selectionStart;
    const end = text.selectionEnd;
    state.conflict = null;
    state.base = theirs;
    state.mine = theirs;
    text.value = theirs;
    text.setSelectionRange(caretPosition(previous, theirs, start), caretPosition(previous, theirs, end));
    setBar(false);
    draw();
    store.setText(docId, theirs);
    store.releaseText(docId);
  }
  draw();
  body.append(bar, split);
  split.append(text, output);
  return () => {
    stopWatch();
    stopSync();
  };
}
