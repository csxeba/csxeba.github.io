import { el, button, makeField } from '../../dom.js';
import { fieldForm } from '../../forms/index.js';
import {
  applyField, choicesNeedConfirm, incomingLinks, linkNewNode, nodeError, problemsOf, proposeNodeId, removeNode,
  renameNode, resultIdError
} from './model.js';
import { dialogueDoc, speakerOptions, tag } from './context.js';

const PROBLEM_TEXT = {
  no_exit: 'Nincs kilépés: adj választ vagy következő csomópontot.',
  both_exits: 'A csomópontnak vagy válaszai vannak, vagy következő csomópontja, nem mindkettő.',
  all_conditional: 'Minden válasz feltételes: kell legalább egy feltétel nélküli.',
  unreachable: 'Nem érhető el a kezdő csomópontból.',
  missing_start: 'A kezdő csomópont nincs a párbeszédben.',
  dangling: 'A válasz nem létező csomópontra mutat.',
  dialogue_cycle: 'A párbeszéd körbe fut, és a körből nem vezet feltétel nélküli, nem egyszeri válasz a végére.'
};

const CHOICE_PROBLEM_TEXT = {
  both_targets: 'Egyszerre van következő csomópont és eredmény.',
  no_target: 'Nincs cél: válassz csomópontot vagy adj eredményt.',
  dangling: 'A válasz nem létező csomópontra mutat.'
};

function choiceProblem(code) {
  return CHOICE_PROBLEM_TEXT[code];
}

const NODE_FIELDS = (store) => [
  { name: 'speaker', label: 'Hangszerep', type: 'enum', required: true, options: speakerOptions(store), group: 'Mondat' },
  { name: 'speaker_name', label: 'Megjelenő név', type: 'string', required: true, group: 'Mondat' },
  { name: 'text', label: 'Szöveg', type: 'text', required: true, group: 'Mondat' },
  { name: 'tts_line_id', label: 'TTS azonosító', type: 'string', required: true, group: 'Mondat' }
];

const CHOICE_FIELDS = [
  { name: 'id', label: 'Azonosító', type: 'string', required: true, group: 'Válasz' },
  { name: 'label', label: 'Szöveg', type: 'text', required: true, group: 'Válasz' },
  { name: 'once', label: 'Csak egyszer választható', type: 'checkbox', required: false, group: 'Válasz', help: 'Választás után eltűnik; a küldetés (a hubban a látogatások) hátralévő részében nem választható újra.' },
  { name: 'when', label: 'Feltétel', type: 'condition', required: false, group: 'Feltétel és hatás' },
  { name: 'effects', label: 'Hatások', type: 'effects', required: false, group: 'Feltétel és hatás' }
];

const CHOICE_IGNORE = ['next', 'result'];
const NODE_IGNORE = ['next', 'choices'];

export function nodeEditor({ ctx, store, dialogue, nodeId, api, onJump }) {
  const root = el('section', { className: 'dlg-node-editor', 'data-key': nodeId });
  const node = dialogue.nodes[nodeId];
  const ids = Object.keys(dialogue.nodes);
  const problems = problemsOf(dialogue).filter((p) => p.node === nodeId);

  const head = el('div', { className: 'dlg-node-head' });
  head.append(el('h3', {}, nodeId));
  if (dialogue.start === nodeId) head.append(tag('KEZDŐ', 'tag-brass'));
  const headButtons = el('div', { className: 'row-inline' });
  if (dialogue.start !== nodeId) {
    headButtons.append(button('Legyen a kezdő csomópont', () => api.act('Kezdő csomópont beállítása', (d) => { d.start = nodeId; }), 'btn btn-sm btn-ghost'));
  }
  headButtons.append(button('Csomópont törlése', () => deleteNode(), 'btn btn-sm btn-danger'));
  head.append(headButtons);
  root.append(head);

  const renameInput = el('input', { type: 'text', value: nodeId, 'aria-label': 'Csomópont azonosítója' });
  const renameRow = el('div', { className: 'row-inline' });
  renameRow.append(makeField('Azonosító', renameInput), button('Átnevezés', () => rename(), 'btn btn-sm'));
  root.append(renameRow);

  for (const problem of problems) {
    if (problem.choice === null && PROBLEM_TEXT[problem.code]) {
      root.append(el('p', { className: 'dlg-problem' }, PROBLEM_TEXT[problem.code]));
    }
  }

  root.append(fieldForm({
    fields: NODE_FIELDS(store),
    value: node,
    ctx,
    ignore: NODE_IGNORE,
    onChange: (next, name) => api.edit((d) => {
      if (!d.nodes[nodeId]) return;
      d.nodes[nodeId] = applyField(d.nodes[nodeId], next, name);
    })
  }));

  const choices = Array.isArray(node.choices) ? node.choices : [];
  const hasChoices = choices.length > 0;
  let modeValue = hasChoices || typeof node.next !== 'string' ? 'choices' : 'next';
  const mode = el('select', { 'aria-label': 'Továbblépés módja' });
  mode.append(el('option', { value: 'choices' }, 'Válaszok'), el('option', { value: 'next' }, 'Automatikus továbblépés'));
  mode.value = modeValue;
  mode.addEventListener('change', () => {
    const nextMode = mode.value;
    const applyMode = () => {
      modeValue = nextMode;
      mode.value = nextMode;
      api.act('Továbblépés módja', (d) => {
        const current = d.nodes[nodeId];
        if (nextMode === 'next') {
          delete current.choices;
          const other = Object.keys(d.nodes).find((id) => id !== nodeId);
          if (other) {
            current.next = other;
          } else {
            const id = proposeNodeId(d);
            linkNewNode(d, nodeId, null, id);
          }
        } else {
          delete current.next;
          current.choices = [{ id: 'tovabb', label: 'Tovább' }];
        }
      });
    };
    if (nextMode === 'next' && choicesNeedConfirm(node.choices)) {
      const body = el('div', { className: 'dlg-usages' });
      body.append(el('p', {}, `${choices.length} válasz törlődik a hatásaival és feltételeivel együtt.`));
      body.append(
        button('Váltás', () => { handle.close(); applyMode(); }, 'btn btn-danger'),
        button('Mégse', () => handle.cancel(), 'btn btn-ghost')
      );
      const handle = ctx.sheet({ title: 'Továbblépés módja', body, onCancel: () => { mode.value = modeValue; } });
      return;
    }
    applyMode();
  });
  root.append(makeField('Továbblépés', mode));

  if (modeValue === 'next') {
    root.append(targetRow({
      label: 'Következő csomópont',
      target: node.next,
      ids,
      key: 'next',
      onChoose: (value) => api.act('Következő csomópont', (d) => { d.nodes[nodeId].next = value; }),
      onNew: () => newLinked(null)
    }));
  } else {
    const list = el('div', { className: 'dlg-choices' });
    list.append(el('h4', { className: 'dlg-subhead' }, `Válaszok (${choices.length})`));
    choices.forEach((choice, index) => list.append(choiceCard({
      ctx,
      choice,
      index,
      nodeId,
      ids,
      api,
      onJump,
      last: choices.length - 1,
      choiceProblems: problems.filter((p) => p.choice === index)
    })));
    const addChoiceButton = button('+ Válasz', () => api.act('Válasz hozzáadása', (d) => {
      const current = d.nodes[nodeId];
      current.choices = current.choices ?? [];
      current.choices.push({ id: uniqueChoiceId(current.choices), label: 'Új válasz' });
    }), 'btn btn-sm f-add');
    addChoiceButton.dataset.key = 'add-choice';
    list.append(addChoiceButton);
    root.append(list);
  }

  return root;

  function uniqueChoiceId(list) {
    const taken = new Set(list.map((c) => c.id));
    let n = list.length + 1;
    while (taken.has(`valasz_${n}`)) n += 1;
    return `valasz_${n}`;
  }

  function missionResults(current) {
    const doc = dialogueDoc(store) ?? {};
    const found = new Set();
    for (const item of Object.values(doc.dialogues ?? {})) {
      for (const record of Object.values(item?.nodes ?? {})) {
        for (const candidate of Array.isArray(record?.choices) ? record.choices : []) {
          if (typeof candidate?.result === 'string' && candidate.result) found.add(candidate.result);
        }
      }
    }
    if (typeof current === 'string' && current) found.add(current);
    return [...found].sort((a, b) => a.localeCompare(b, 'hu'));
  }

  function newResultSheet({ onPick, onCancel }) {
    const input = el('input', { type: 'text', value: '', placeholder: 'pl. bluff_best', 'aria-label': 'Új eredmény azonosítója' });
    const submit = () => {
      const value = input.value.trim();
      const error = resultIdError(value);
      if (error) return ctx.toast(error, 'err');
      handle.close();
      onPick(value);
      return undefined;
    };
    const body = el('form', { className: 'new-form' });
    body.addEventListener('submit', (event) => {
      event.preventDefault();
      submit();
    });
    body.append(makeField('Új eredmény azonosítója', input));
    const buttons = el('div', { className: 'row-inline' });
    buttons.append(
      button('Beállítás', submit, 'btn btn-primary'),
      button('Mégse', () => handle.cancel(), 'btn btn-ghost')
    );
    body.append(buttons);
    const handle = ctx.sheet({ title: 'Új eredmény', body, onCancel });
  }

  function openResultPicker({ title, current, onPick, onCancel }) {
    const results = missionResults(current);
    const body = el('form', { className: 'new-form' });
    const select = el('select', { 'aria-label': 'Meglévő eredmény' });
    if (!results.length) select.append(el('option', { value: '' }, '— nincs még eredmény —'));
    for (const result of results) select.append(el('option', { value: result }, result));
    select.value = results.includes(current) ? current : (results[0] ?? '');
    const input = el('input', { type: 'text', value: '', placeholder: 'pl. bluff_best', 'aria-label': 'Új eredmény azonosítója' });
    const submit = () => {
      const typed = input.value.trim();
      const value = typed || select.value;
      if (!value) return ctx.toast('Adj meg eredményt.', 'err');
      if (typed) {
        const error = resultIdError(typed);
        if (error) return ctx.toast(error, 'err');
      }
      handle.close();
      onPick(value);
      return undefined;
    };
    body.addEventListener('submit', (event) => {
      event.preventDefault();
      submit();
    });
    body.append(makeField('Meglévő eredmény', select), makeField('Új eredmény azonosítója', input));
    const buttons = el('div', { className: 'row-inline' });
    buttons.append(
      button('Beállítás', submit, 'btn btn-primary'),
      button('Mégse', () => handle.cancel(), 'btn btn-ghost')
    );
    body.append(buttons);
    const handle = ctx.sheet({ title, body, onCancel });
  }

  function renameResult(old) {
    const input = el('input', { type: 'text', value: old, 'aria-label': 'Új eredmény azonosítója' });
    const submit = () => {
      const value = input.value.trim();
      if (value === old) return handle.close();
      const error = resultIdError(value);
      if (error) return ctx.toast(error, 'err');
      handle.close();
      store.run('rename', { scope: store.state.scope, kind: 'dialogue_result', old, new: value }).then(
        () => api.draw(),
        (err) => ctx.toast(err.message, 'err')
      );
      return undefined;
    };
    const body = el('form', { className: 'new-form' });
    body.addEventListener('submit', (event) => {
      event.preventDefault();
      submit();
    });
    body.append(makeField('Új eredmény azonosítója', input));
    const buttons = el('div', { className: 'row-inline' });
    buttons.append(
      button('Átnevezés mindenhol', submit, 'btn btn-primary'),
      button('Mégse', () => handle.close(), 'btn btn-ghost')
    );
    body.append(buttons);
    const handle = ctx.sheet({ title: `Átnevezés mindenhol: ${old}`, body });
  }

  function newLinked(choiceId) {
    return api.act('Új csomópont ide', (d) => {
      const id = proposeNodeId(d);
      if (choiceId === null) {
        linkNewNode(d, nodeId, null, id);
      } else {
        const list = d.nodes[nodeId].choices ?? [];
        const at = list.findIndex((c) => c.id === choiceId);
        if (at < 0) return;
        linkNewNode(d, nodeId, at, id);
      }
      api.select(id);
    });
  }

  function rename() {
    const value = renameInput.value.trim();
    if (value === nodeId) return;
    const message = nodeError(dialogue, value);
    if (message) {
      ctx.toast(message, 'err');
      return;
    }
    api.act('Csomópont átnevezése', (d) => {
      renameNode(d, nodeId, value);
      api.select(value);
    });
  }

  function deleteNode() {
    if (dialogue.start === nodeId) {
      ctx.toast('A kezdő csomópont nem törölhető: előbb másik kezdő csomópontot adj meg.', 'err');
      return;
    }
    const links = incomingLinks(dialogue, nodeId);
    const remove = (target) => api.act('Csomópont törlése', (d) => {
      removeNode(d, nodeId, target);
      api.select(null);
    }).then(() => ctx.toast('Csomópont törölve. Visszavonás: Ctrl+Z.', 'ok'), () => {});
    if (!links.length) {
      remove(undefined);
      return;
    }
    const body = el('div', { className: 'dlg-usages' });
    body.append(el('p', {}, `${links.length} hivatkozás mutat erre a csomópontra; törlés után ezek hiányzó célra mutatnak.`));
    for (const link of links) {
      const line = el('div', { className: 'row-inline' });
      line.append(el('code', {}, link.node), el('span', {}, link.choice === null ? 'következő' : `válasz ${link.choice + 1}`), button('Ugrás', () => { handle.close(); onJump(link.node); }, 'btn btn-sm btn-ghost'));
      body.append(line);
    }
    const targetSel = el('select', { 'aria-label': 'A rá mutató hivatkozások új célja' });
    targetSel.append(el('option', { value: '' }, '— válassz —'));
    for (const id of ids.filter((id) => id !== nodeId)) targetSel.append(el('option', { value: id }, id));
    const removeButton = button('Törlés', () => { handle.close(); remove(targetSel.value); }, 'btn btn-danger');
    removeButton.disabled = true;
    targetSel.addEventListener('change', () => { removeButton.disabled = !targetSel.value; });
    body.append(makeField('A rá mutató hivatkozások új célja', targetSel), removeButton);
    const handle = ctx.sheet({ title: `Törlés: ${nodeId}`, body });
  }

  function choiceCard({ ctx: context, choice, index, nodeId: owner, ids: known, api: a, onJump: jump, last, choiceProblems }) {
    let currentId = choice.id;
    const duplicated = (dialogue.nodes[owner]?.choices ?? []).filter((c) => c.id === choice.id).length > 1;
    const card = el('div', { className: 'dlg-choice', 'data-key': `choice-${duplicated ? index : choice.id}` });
    const top = el('div', { className: 'dlg-choice-head row-inline' });
    top.append(el('span', { className: 'f-title' }, `${index + 1}. ${choice.label || choice.id}`));
    const tools = el('span', { className: 'f-tools' });

    const mutateChoice = (label, fn) => a.act(label, (d) => {
      const list = d.nodes[owner]?.choices ?? [];
      const at = list.findIndex((c) => c.id === currentId);
      if (at < 0) return;
      fn(list[at], d, list, at);
    });

    const up = button('↑', () => mutateChoice('Válasz feljebb', (_target, _d, list, at) => swap(list, at, at - 1)), 'btn btn-sm btn-ghost');
    const down = button('↓', () => mutateChoice('Válasz lejjebb', (_target, _d, list, at) => swap(list, at, at + 1)), 'btn btn-sm btn-ghost');
    up.disabled = index === 0;
    down.disabled = index === last;
    up.setAttribute('aria-label', 'Feljebb');
    down.setAttribute('aria-label', 'Lejjebb');
    tools.append(up, down, button('✕', () => mutateChoice('Válasz törlése', (_target, _d, list, at) => { list.splice(at, 1); }), 'btn btn-sm btn-danger'));
    top.append(tools);
    card.append(top);

    card.append(fieldForm({
      fields: CHOICE_FIELDS,
      value: choice,
      ctx: context,
      ignore: CHOICE_IGNORE,
      onChange: (next, name) => a.edit((d) => {
        const list = d.nodes[owner]?.choices ?? [];
        const at = list.findIndex((c) => c.id === currentId);
        if (at < 0) return;
        list[at] = applyField(list[at], next, name);
        if (name === 'id') currentId = next.id;
      })
    }));

    for (const problem of choiceProblems) {
      const text = choiceProblem(problem.code);
      if (text) card.append(el('p', { className: 'dlg-problem' }, text));
    }

    const targetMode = typeof choice.next === 'string' ? 'node' : typeof choice.result === 'string' ? 'result' : 'node';
    const modeSel = el('select', { 'aria-label': 'Válasz célja' });
    modeSel.append(el('option', { value: 'node' }, 'Csomópontra'), el('option', { value: 'result' }, 'Eredményre (vége)'));
    modeSel.value = targetMode;
    modeSel.addEventListener('change', () => {
      if (modeSel.value === 'node') {
        mutateChoice('Válasz célja', (target, d) => {
          delete target.result;
          if (typeof target.next !== 'string') target.next = Object.keys(d.nodes)[0] ?? owner;
        });
        return;
      }
      openResultPicker({
        title: 'Válasz célja',
        current: choice.result,
        onCancel: () => { modeSel.value = targetMode; },
        onPick: (result) => mutateChoice('Válasz célja', (target) => {
          delete target.next;
          target.result = result;
        })
      });
    });
    card.append(makeField('Cél', modeSel));
    if (targetMode === 'node') {
      card.append(targetRow({
        label: 'Csomópont',
        target: choice.next,
        ids: known,
        key: 'next',
        onChoose: (value) => mutateChoice('Válasz célja', (target) => { target.next = value; }),
        onNew: () => newLinked(currentId),
        onJump: jump
      }));
    } else {
      const box = el('div', { className: 'dlg-result', 'data-key': 'result' });
      const head = el('div', { className: 'row-inline' });
      head.append(
        el('code', {}, choice.result || ''),
        button('Átnevezés mindenhol', () => renameResult(choice.result), 'btn btn-sm btn-ghost')
      );
      const select = el('select', { 'aria-label': 'Eredmény' });
      for (const result of missionResults(choice.result)) select.append(el('option', { value: result }, result));
      select.append(el('option', { value: '__new__' }, '+ Új eredmény…'));
      select.value = choice.result;
      select.addEventListener('change', () => {
        const value = select.value;
        if (value === '__new__') {
          select.value = choice.result;
          newResultSheet({
            onCancel: () => { select.value = choice.result; },
            onPick: (result) => mutateChoice('Válasz eredménye', (target) => { target.result = result; })
          });
          return;
        }
        if (value !== choice.result) {
          mutateChoice('Válasz eredménye', (target) => { target.result = value; });
        }
      });
      box.append(head, select);
      card.append(makeField('Eredmény', box));
    }
    return card;
  }
}

function swap(list, a, b) {
  if (b < 0 || b >= list.length) return;
  [list[a], list[b]] = [list[b], list[a]];
}

function targetRow({ label, target, ids, key, onChoose, onNew, onJump }) {
  const row = el('div', { className: 'dlg-target row-inline', ...(key ? { 'data-key': key } : {}) });
  const select = el('select', { 'aria-label': label });
  const missing = typeof target === 'string' && !ids.includes(target);
  if (target === undefined || missing) select.append(el('option', { value: '' }, '— válassz —'));
  for (const id of ids) select.append(el('option', { value: id }, id));
  if (missing) select.append(el('option', { value: target }, `Hiányzó cél: ${target}`));
  select.value = typeof target === 'string' ? target : '';
  select.addEventListener('change', () => { if (select.value) onChoose(select.value); });
  row.append(el('span', { className: 'f-label' }, label), select);
  row.append(button('Új csomópont ide', onNew, 'btn btn-sm btn-ghost'));
  if (onJump && typeof target === 'string' && !missing) row.append(button('Ugrás', () => onJump(target), 'btn btn-sm btn-ghost'));
  return row;
}

export function dialogueHeader({ ctx, store, dialogue, api }) {
  const ids = Object.keys(dialogue.nodes);
  const fields = [
    { name: 'title', label: 'Cím', type: 'string', required: true },
    { name: 'start', label: 'Kezdő csomópont', type: 'enum', required: true, options: ids.map((id) => ({ value: id, label: id })) }
  ];
  return fieldForm({
    fields,
    value: { title: dialogue.title, start: dialogue.start },
    ctx,
    ignore: ['id', 'nodes'],
    onChange: (next, name) => api.edit((d) => {
      if (next[name] === undefined) delete d[name];
      else d[name] = next[name];
    })
  });
}
