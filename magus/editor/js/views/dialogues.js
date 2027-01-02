import { el, button, makeField, placeholder, lockBroken } from '../dom.js';
import { focusPath } from '../forms/common.js';
import { createNamer } from '../story-text.js';
import { issueTarget } from '../scopes.js';
import { dialogueDocId, dialogueDoc, excerpt, memoryFor, tag } from './dialogues/context.js';
import { newNode, problemsOf, proposeDialogueId, proposeNodeId } from './dialogues/model.js';
import { flowList } from './dialogues/flow.js';
import { dialogueHeader, nodeEditor } from './dialogues/editor.js';
import { playPanel } from './dialogues/playthrough.js';

const DIALOGUE_ID = /^[a-z0-9_-]+$/;
const VOICE_ID = /^[a-z0-9_-]+$/;

export function render(container, ctx) {
  const { store } = ctx;
  container.replaceChildren();
  const { state } = store;
  if (!state.loaded) return undefined;
  if (!state.mission) {
    container.append(placeholder('Ebben a hatókörben nincs küldetés.'));
    return undefined;
  }
  const docId = dialogueDocId(store);
  if (!store.doc(docId)) {
    container.append(placeholder('A párbeszéd-dokumentum nem létezik vagy nem olvasható.'));
    return undefined;
  }
  const mem = memoryFor(state.scope);
  const target = state.target;
  state.target = null;
  if (target?.kind === 'dialogue') {
    state.selectedDialogueId = target.id;
    if (target.path?.[2] === 'nodes' && target.path[3]) mem.nodeId = String(target.path[3]).replace(/^#/, '');
  } else if (target?.kind === 'voices') {
    mem.voicesOpen = true;
  }

  const layout = el('div', { className: 'dlg-view' });
  const listCol = el('div', { className: 'pane dlg-list-col' });
  const flowCol = el('div', { className: 'pane dlg-flow-col' });
  const editCol = el('div', { className: 'pane dlg-edit-col' });
  layout.append(listCol, flowCol, editCol);
  const banner = lockBroken(store, docId, editCol, listCol);
  if (banner) container.append(banner);
  container.append(layout);

  const currentId = () => {
    const dialogues = dialogueDoc(store)?.dialogues ?? {};
    if (!Object.hasOwn(dialogues, state.selectedDialogueId)) state.selectedDialogueId = Object.keys(dialogues)[0] ?? null;
    return state.selectedDialogueId;
  };
  const currentDialogue = () => {
    const id = currentId();
    return id ? dialogueDoc(store)?.dialogues[id] : undefined;
  };

  const api = {
    edit(fn) {
      const dialogue = currentDialogue();
      if (!dialogue) return;
      fn(dialogue);
      store.markDirty(docId);
      drawFlow();
    },
    act(label, fn) {
      const id = currentId();
      return store.mutate(docId, label, (doc) => fn(doc.dialogues[id])).then(
        () => draw(),
        (error) => {
          ctx.toast(error.message, 'err');
          draw();
        }
      );
    },
    select(nodeId) {
      mem.nodeId = nodeId;
    },
    draw: () => draw()
  };

  function selectNode(nodeId) {
    mem.nodeId = nodeId;
    draw();
  }

  function issueCount(id) {
    return state.issues.filter((i) => i.doc === docId && i.path?.[0] === 'dialogues' && i.path?.[1] === id).length;
  }

  function drawList() {
    const scroll = el('div', { className: 'pane-scroll dlg-list-scroll' });
    scroll.style.padding = '0';
    const dialogues = dialogueDoc(store)?.dialogues ?? {};
    const query = mem.query.trim().toLowerCase();
    for (const [id, dialogue] of Object.entries(dialogues)) {
      if (query && !`${dialogue.title} ${id}`.toLowerCase().includes(query)) continue;
      const selected = state.selectedDialogueId === id;
      const item = el('button', { type: 'button', className: `list-item${selected ? ' is-selected' : ''}` });
      item.dataset.key = id;
      const titleRow = el('div', { className: 'row-inline' });
      const label = dialogue.title || id;
      titleRow.append(el('span', { className: 'list-item-title', title: label }, label));
      const problems = problemsOf(dialogue).length + issueCount(id);
      if (problems) titleRow.append(tag(`${problems} hiba`, 'tag-enemy'));
      const meta = `${id} · ${Object.keys(dialogue.nodes ?? {}).length} csomópont`;
      item.append(titleRow, el('span', { className: 'list-item-meta', title: meta }, meta));
      item.addEventListener('click', () => {
        state.selectedDialogueId = id;
        mem.nodeId = null;
        mem.play = null;
        store.select({ kind: 'dialogue', id, doc: docId, path: ['dialogues', id] });
        draw();
      });
      scroll.append(item);
    }
    if (!Object.keys(dialogues).length) scroll.append(el('p', { className: 'view-placeholder' }, 'Még nincs párbeszéd. Az „Új” gombbal hozz létre egyet.'));
    return scroll;
  }

  function drawVoices() {
    const doc = dialogueDoc(store) ?? {};
    const voices = Object.entries(doc.voice_casting ?? {});
    const box = el('details', { className: 'dlg-voices', 'data-key': 'voices' });
    box.open = Boolean(mem.voicesOpen);
    box.addEventListener('toggle', () => {
      mem.voicesOpen = box.open;
    });
    box.append(el('summary', { className: 'dlg-subhead' }, `Hangok (${voices.length})`));
    box.append(el('p', { className: 'f-help' }, 'A hangszerep a karakter azonosítója; új hangot itt adhatsz.'));
    for (const [key, voice] of voices) {
      const row = el('div', { className: 'dlg-voice', 'data-key': key });
      const head = el('div', { className: 'row-inline' });
      head.append(el('code', {}, key), button('✕', () => removeVoice(key), 'btn btn-sm btn-danger'));
      row.append(head);
      const voiceIn = el('input', { type: 'text', value: voice.voice ?? '', 'aria-label': `${key} hangja`, 'data-key': 'voice' });
      voiceIn.addEventListener('input', () => {
        const live = store.doc(docId).voice_casting[key];
        live.voice = voiceIn.value;
        store.markDirty(docId);
      });
      const styleIn = el('input', { type: 'text', value: voice.style ?? '', 'aria-label': `${key} stílusa`, 'data-key': 'style' });
      styleIn.addEventListener('input', () => {
        const live = store.doc(docId).voice_casting[key];
        if (styleIn.value) live.style = styleIn.value;
        else delete live.style;
        store.markDirty(docId);
      });
      row.append(makeField('Hang', voiceIn), makeField('Stílus', styleIn));
      box.append(row);
    }
    box.append(button('+ Hang', addVoice, 'btn btn-sm f-add'));
    return box;
  }

  function addVoice() {
    const casting = dialogueDoc(store)?.voice_casting ?? {};
    const body = el('form', { className: 'new-form' });
    const select = el('select', { 'aria-label': 'Beszélő' });
    select.append(el('option', { value: '' }, '— válassz —'));
    for (const option of speakerOptions(store)) {
      if (!Object.hasOwn(casting, option.value)) select.append(el('option', { value: option.value }, option.label));
    }
    const input = el('input', { type: 'text', value: '', 'aria-label': 'Más azonosító' });
    const submit = () => {
      const key = input.value.trim() || select.value;
      if (!key) return ctx.toast('Válassz beszélőt vagy adj meg más azonosítót.', 'err');
      if (Object.hasOwn(dialogueDoc(store)?.voice_casting ?? {}, key)) return ctx.toast('Ilyen hang már van.', 'err');
      if (!VOICE_ID.test(key)) return ctx.toast('Az azonosító csak kisbetűt, számjegyet, kötőjelet és aláhúzást tartalmazhat.', 'err');
      handle.close();
      store.mutate(docId, 'Hang hozzáadása', (doc) => {
        const voices = doc.voice_casting ?? (doc.voice_casting = {});
        if (!Object.hasOwn(voices, key)) voices[key] = { voice: 'Charon' };
      }).then(() => draw(), (error) => {
        ctx.toast(error.message, 'err');
        draw();
      });
      return undefined;
    };
    body.addEventListener('submit', (event) => {
      event.preventDefault();
      submit();
    });
    body.append(makeField('Beszélő', select), makeField('Más azonosító', input), button('Hozzáadás', submit, 'btn btn-primary'));
    const handle = ctx.sheet({ title: 'Hang hozzáadása', body });
  }

  function removeVoice(key) {
    let count = 0;
    for (const dialogue of Object.values(dialogueDoc(store)?.dialogues ?? {})) {
      for (const node of Object.values(dialogue?.nodes ?? {})) {
        if (node?.speaker === key) count += 1;
      }
    }
    const remove = () => store.mutate(docId, 'Hang törlése', (doc) => {
      delete doc.voice_casting[key];
    }).then(() => draw(), (error) => {
      ctx.toast(error.message, 'err');
      draw();
    });
    if (!count) {
      remove();
      return;
    }
    const body = el('div', { className: 'dlg-usages' });
    body.append(el('p', {}, `${count} mondat használja ezt a hangot.`));
    body.append(
      button('Törlés', () => { handle.close(); remove(); }, 'btn btn-danger'),
      button('Mégse', () => handle.close(), 'btn btn-ghost')
    );
    const handle = ctx.sheet({ title: `Hang törlése: ${key}`, body });
  }

  function drawFlow() {
    const previousScroll = flowCol.querySelector('.dlg-flow-scroll');
    const scrollTop = previousScroll?.scrollTop ?? 0;
    flowCol.replaceChildren();
    const dialogue = currentDialogue();
    const head = el('div', { className: 'pane-bar' });
    head.append(el('h2', {}, dialogue ? `Lépések (${Object.keys(dialogue.nodes).length})` : 'Lépések'));
    if (dialogue) {
      head.append(button('+ Új csomópont', () => api.act('Csomópont hozzáadása', (d) => {
        const id = proposeNodeId(d);
        d.nodes[id] = newNode(d.id, id);
        api.select(id);
      }), 'btn btn-sm btn-primary'));
    }
    flowCol.append(head);
    const scroll = el('div', { className: 'pane-scroll dlg-flow-scroll' });
    if (dialogue) {
      const namer = createNamer(store.docs(), store.reference, store.state.scope);
      scroll.append(flowList({ dialogue, selected: mem.nodeId, onSelect: selectNode, onJump: selectNode }));
      scroll.append(playPanel({ dialogue, mem, api, namer }));
    } else {
      scroll.append(el('p', { className: 'view-placeholder' }, 'Válassz párbeszédet a bal oldali listából.'));
    }
    flowCol.append(scroll);
    scroll.scrollTop = scrollTop;
  }

  function drawEditor() {
    editCol.replaceChildren();
    const dialogue = currentDialogue();
    if (!dialogue) {
      editCol.append(placeholder('Nincs kiválasztott párbeszéd.'));
      return;
    }
    const scroll = el('div', { className: 'pane-scroll dlg-edit-scroll' });
    scroll.dataset.key = dialogue.id;
    scroll.append(el('h2', { className: 'dlg-title' }, `${dialogue.title || dialogue.id} (${dialogue.id})`));
    scroll.append(dialogueHeader({ ctx, store, dialogue, api }));
    const ids = Object.keys(dialogue.nodes);
    const nodeId = ids.includes(mem.nodeId) ? mem.nodeId : dialogue.start;
    if (nodeId && ids.includes(nodeId)) {
      scroll.append(nodeEditor({ ctx, store, dialogue, nodeId, api, onJump: selectNode }));
    } else {
      scroll.append(el('p', { className: 'view-placeholder' }, 'Ebben a párbeszédben még nincs csomópont.'));
    }
    editCol.append(scroll);
  }

  function drawDialogueButtons(bar) {
    bar.append(
      button('Új', newDialogue, 'btn btn-sm btn-primary'),
      button('Másolat', duplicateCurrent, 'btn btn-sm btn-ghost'),
      button('Átnevezés', renameCurrent, 'btn btn-sm btn-ghost'),
      button('Törlés', deleteCurrent, 'btn btn-sm btn-danger')
    );
  }

  function newDialogue() {
    store.mutate(docId, 'Új párbeszéd', (doc) => {
      const id = proposeDialogueId(doc.dialogues);
      doc.dialogues[id] = { id, title: 'Új párbeszéd', start: 'start', nodes: { start: newNode(id, 'start') } };
      state.selectedDialogueId = id;
      mem.nodeId = null;
    }).then(() => draw(), (error) => {
      ctx.toast(error.message, 'err');
      draw();
    });
  }

  function duplicateCurrent() {
    const id = currentId();
    if (!id) return;
    const newId = proposeDialogueId(dialogueDoc(store)?.dialogues, `${id}_masolat`);
    state.selectedDialogueId = newId;
    mem.nodeId = null;
    store.run('duplicate', { scope: state.scope, kind: 'dialogue', id, new_id: newId }).then(() => draw(), (error) => {
      state.selectedDialogueId = id;
      ctx.toast(error.message, 'err');
      draw();
    });
  }

  function renameCurrent() {
    const id = currentId();
    if (!id) return;
    const input = el('input', { type: 'text', value: id, 'aria-label': 'Új azonosító' });
    const submit = () => {
      const next = input.value.trim();
      if (next === id) return handle.close();
      if (!DIALOGUE_ID.test(next)) return ctx.toast('Az azonosító csak kisbetűt, számjegyet, kötőjelet és aláhúzást tartalmazhat.', 'err');
      handle.close();
      state.selectedDialogueId = next;
      store.run('rename', { scope: state.scope, kind: 'dialogue', old: id, new: next }).then(() => draw(), (error) => {
        state.selectedDialogueId = id;
        ctx.toast(error.message, 'err');
        draw();
      });
      return undefined;
    };
    const body = el('form', { className: 'new-form' });
    body.addEventListener('submit', (event) => {
      event.preventDefault();
      submit();
    });
    body.append(makeField('Új azonosító', input), button('Átnevezés', submit, 'btn btn-primary'));
    const handle = ctx.sheet({ title: `Átnevezés: ${id}`, body });
  }

  function deleteCurrent() {
    const id = currentId();
    if (!id) return;
    const remove = (confirm) => store.run('delete', { scope: state.scope, kind: 'dialogue', id, confirm }).then((result) => {
      if (result.deleted) {
        ctx.toast('Párbeszéd törölve. Visszavonás: Ctrl+Z.', 'ok');
        draw();
        return;
      }
      showUsages(result.usages);
    }, (error) => {
      ctx.toast(error.message, 'err');
    });
    remove(undefined);
    function showUsages(usages) {
      const body = el('div', { className: 'dlg-usages' });
      body.append(el('p', {}, `A(z) ${id} párbeszédre ${usages.length} hivatkozás van. Törlés után ezek hiányozni fognak.`));
      for (const usage of usages) {
        const jump = button('Ugrás', () => {
          handle.close();
          const target = issueTarget({ doc: usage.doc, path: usage.path }, store.docs());
          if (target) ctx.navigate(target.view, target.selection, target.scope);
        }, 'btn btn-sm btn-ghost');
        const line = el('div', { className: 'row-inline' });
        line.append(el('span', {}, usage.label || usage.role), el('code', {}, usage.doc), jump);
        body.append(line);
      }
      body.append(button('Törlés mindenképp', () => {
        handle.close();
        remove(true);
      }, 'btn btn-danger'));
      const handle = ctx.sheet({ title: `Törlés: ${id}`, body });
    }
  }

  let listScroll = null;

  function drawAll() {
    listCol.replaceChildren();
    const head = el('div', { className: 'pane-bar' });
    head.append(el('h2', {}, 'Párbeszédek'));
    const search = el('input', { type: 'search', placeholder: 'Keresés…', value: mem.query, 'aria-label': 'Párbeszédek keresése' });
    search.addEventListener('input', () => {
      mem.query = search.value;
      const fresh = drawList();
      listScroll.replaceWith(fresh);
      listScroll = fresh;
    });
    const buttons = el('div', { className: 'dlg-list-actions' });
    drawDialogueButtons(buttons);
    listScroll = drawList();
    const tools = el('div', { className: 'dlg-list-tools' });
    tools.append(search, buttons);
    listCol.append(head, tools, listScroll, drawVoices());
    drawFlow();
    drawEditor();
  }

  function draw() {
    drawAll();
  }

  draw();
  if (target?.kind === 'voices') {
    focusPath(listCol, ['voices', ...target.path.slice(1)]);
  } else if (target?.kind === 'dialogue' && target.path?.length > 2) {
    const subpath = target.path[2] === 'nodes' && target.path[3] ? target.path.slice(4) : target.path.slice(2);
    const aliases = {};
    if (subpath[0] === 'choices' && typeof subpath[1] === 'string') {
      const id = subpath[1].replace(/^#/, '');
      aliases[id] = `choice-${id}`;
    }
    focusPath(editCol, subpath, { aliases });
  }
  const unsubscribe = store.subscribe((_state, reason) => {
    if (reason === 'issues' && listScroll) {
      const fresh = drawList();
      listScroll.replaceWith(fresh);
      listScroll = fresh;
    }
  });
  return () => unsubscribe();
}
