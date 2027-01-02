import { el, button, makeField } from '../../dom.js';
import { buildScopeTree, issueTarget, missionDocs } from '../../scopes.js';
import { changeLines, proposeId, takenIds } from './model.js';

const HEROES = 'characters/heroes.json';
const NPCS = 'characters/npcs.json';

export function characterDocs(scope) {
  if (!scope || scope === 'characters') return { hero: HEROES, npc: NPCS };
  return { hero: `${scope}/characters/heroes.json`, npc: `${scope}/characters/npcs.json` };
}

function option(value, label) {
  return el('option', { value }, label);
}

function select(options, value) {
  const node = el('select');
  for (const [key, label] of options) node.append(option(key, label));
  if (value !== undefined) node.value = String(value);
  return node;
}

function formSheet(ctx, title, nodes, submitLabel, submit) {
  const form = el('form', { className: 'new-form' });
  const error = el('p', { className: 'form-error', role: 'alert' });
  const send = el('button', { type: 'submit', className: 'btn btn-brass' }, submitLabel);
  form.append(...nodes, error, send);
  const handle = ctx.sheet({ title, body: form });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    error.textContent = '';
    send.disabled = true;
    try {
      await submit(handle);
    } catch (failure) {
      error.textContent = failure.message;
      send.disabled = false;
    }
  });
  return { form, handle, error, send };
}

function idInput(ctx, suggest) {
  const input = el('input', { type: 'text', required: '', autocomplete: 'off', spellcheck: 'false' });
  let edited = false;
  const sync = () => {
    if (!edited) input.value = suggest(takenIds(ctx.store.docs()));
  };
  input.addEventListener('input', () => {
    edited = input.value !== '';
  });
  sync();
  return { input, sync };
}

export function openNew(ctx, kindDefault, open, scope = null) {
  const { store } = ctx;
  const { reference } = store;
  const targetScope = scope ?? (store.state.kind === 'characters' ? 'characters' : store.state.scope);
  const docs = characterDocs(targetScope);
  const kind = select([['hero', 'Hős'], ['npc', 'NPC']], kindDefault);
  const name = el('input', { type: 'text', required: '' });
  const klass = select([]);
  const god = select([]);
  const level = select(Array.from({ length: reference.levels.max }, (_, i) => [i + 1, `${i + 1}. szint`]), 1);
  const source = select((store.doc(docs.npc) ?? []).map((record) => [record.id, record.name]));
  const ident = idInput(ctx, (taken) => proposeId(name.value || 'karakter', kind.value === 'npc' ? 'npc_' : '', taken));
  const godField = makeField('Isten', god);
  const levelField = makeField('Szint', level);
  const sourceField = makeField('Melyik NPC-ről készüljön másolat?', source);
  const syncClass = () => {
    const gods = reference.classes[klass.value]?.gods ?? [];
    god.replaceChildren(...gods.map((id) => option(id, reference.gods[id]?.name ?? id)));
    godField.hidden = !gods.length;
    sourceField.hidden = klass.value !== '';
    levelField.hidden = klass.value === '';
    ident.sync();
  };
  const syncKind = () => {
    const previous = klass.value;
    const options = Object.entries(reference.classes).map(([id, entry]) => [id, entry.name]);
    if (kind.value === 'npc' && source.options.length) options.push(['', 'Meglévő NPC másolása']);
    klass.replaceChildren(...options.map(([id, label]) => option(id, label)));
    if (options.some(([id]) => id === previous)) klass.value = previous;
    syncClass();
  };
  kind.addEventListener('change', syncKind);
  klass.addEventListener('change', syncClass);
  name.addEventListener('input', ident.sync);
  syncKind();

  formSheet(ctx, 'Új karakter', [
    makeField('Melyik tárba?', kind), makeField('Név', name), makeField('Azonosító', ident.input), makeField('Kaszt', klass),
    godField, levelField, sourceField
  ], 'Létrehozás', async (handle) => {
    const id = ident.input.value.trim();
    const doc = kind.value === 'npc' ? docs.npc : docs.hero;
    const title = name.value.trim();
    const scopeArg = targetScope === 'characters' ? undefined : targetScope;
    await open(doc, id, async () => {
      if (klass.value) {
        await store.run('create_character', {
          kind: kind.value, id, name: title, class_id: klass.value, god_id: god.value || null, level: Number(level.value), scope: scopeArg
        });
      } else {
        await store.run('copy_character', { kind: 'npc', id: source.value, new_id: id, scope: scopeArg });
        await store.mutate(doc, 'Másolat elnevezése', (records) => {
          records.find((record) => record.id === id).name = title;
        });
      }
    });
    handle.close();
  });
}

export function openRename(ctx, record, kind, apply) {
  const input = el('input', { type: 'text', required: '', value: record.id, autocomplete: 'off', spellcheck: 'false' });
  formSheet(ctx, `Átnevezés: ${record.name}`, [
    makeField('Új azonosító', input),
    el('p', { className: 'ch-muted' }, 'Minden hivatkozás követi az új azonosítót.')
  ], 'Átnevezés', async (handle) => {
    const next = input.value.trim();
    if (next !== record.id) {
      await apply(next, () => ctx.store.run('rename', { scope: ctx.store.state.scope, kind, old: record.id, new: next }));
    }
    handle.close();
  });
}

function usageList(ctx, usages, close) {
  const list = el('ul', { className: 'ch-usages' });
  for (const usage of usages) {
    const item = el('li');
    const target = issueTarget(usage, ctx.store.docs());
    const jump = button(usage.label || usage.doc, () => {
      close();
      ctx.navigate(target.view, target.selection, target.scope);
    }, 'btn btn-sm btn-ghost');
    jump.disabled = !target;
    jump.title = usage.doc;
    item.append(jump);
    list.append(item);
  }
  return list;
}

export function openDelete(ctx, record, kind) {
  const { store } = ctx;
  const body = el('div', { className: 'new-form' });
  const text = el('p', {}, `Törlöd ezt a karaktert: ${record.name}? A törlés visszavonható.`);
  const extra = el('div');
  const error = el('p', { className: 'form-error', role: 'alert' });
  let confirmed = false;
  const scope = store.state.scope;
  const remove = button('Törlés', async () => {
    remove.disabled = true;
    error.textContent = '';
    try {
      const result = await store.run('delete', { scope, kind, id: record.id, confirm: confirmed });
      if (result.deleted) {
        handle.close();
        return;
      }
      confirmed = true;
      text.textContent = `${record.name} még használatban van (${result.usages.length} helyen). Törléskor ezek a hivatkozások is megszűnnek, ahol lehet.`;
      extra.replaceChildren(usageList(ctx, result.usages, () => handle.close()));
      remove.textContent = 'Törlés a hivatkozásokkal együtt';
    } catch (failure) {
      error.textContent = failure.message;
    }
    remove.disabled = false;
  }, 'btn btn-danger');
  body.append(text, extra, error, remove);
  const handle = ctx.sheet({ title: 'Törlés', body });
}

function missionScopes(docs) {
  const tree = buildScopeTree(docs);
  return [
    ...tree.campaigns.flatMap((campaign) => campaign.missions.map((mission) => [mission.scope, `${campaign.title} › ${mission.title}`])),
    ...tree.standalone.map((mission) => [mission.scope, mission.title])
  ];
}

const insertedId = (npc, taken) => proposeId(npc.replace(/^npc_/, ''), '', taken);

export function openInsertInto(ctx, record) {
  const { store } = ctx;
  const mission = select(missionScopes(store.docs()));
  const ident = idInput(ctx, (taken) => insertedId(record.id, taken));
  formSheet(ctx, `Beillesztés küldetésbe: ${record.name}`, [
    makeField('Küldetés', mission), makeField('Azonosító a küldetésben', ident.input),
    el('p', { className: 'ch-muted' }, 'A küldetés másolatot kap; a tár későbbi változása nem hat rá.')
  ], 'Beillesztés', async (handle) => {
    const scope = mission.value;
    const id = ident.input.value.trim();
    await store.run('insert_npc', { scope, npc: record.id, id });
    handle.close();
    const doc = missionDocs(store.docs(), scope)?.fighters;
    ctx.toast(`${record.name} beillesztve: ${mission.selectedOptions[0]?.textContent}`, 'ok');
    ctx.navigate('characters', { kind: 'fighter', id, doc, path: [`#${id}`] }, scope);
  });
}

export function openInsertFrom(ctx, doc, open) {
  const { store } = ctx;
  const npcs = store.doc(NPCS) ?? [];
  if (!npcs.length) {
    ctx.toast('Az NPC-tár még üres. Előbb hozz létre egy NPC-t a Karaktertárban.', 'err');
    return;
  }
  const source = select(npcs.map((record) => [record.id, record.name]));
  const ident = idInput(ctx, (taken) => insertedId(source.value, taken));
  source.addEventListener('change', ident.sync);
  const scope = store.state.scope;
  formSheet(ctx, 'Beillesztés a tárból', [makeField('NPC', source), makeField('Azonosító a küldetésben', ident.input)], 'Beillesztés', async (handle) => {
    const id = ident.input.value.trim();
    await open(doc, id, () => store.run('insert_npc', { scope, npc: source.value, id }));
    handle.close();
  });
}

export function openLevel(ctx, doc, record) {
  const { store } = ctx;
  const max = store.reference.levels.max;
  const level = select(Array.from({ length: max - record.level }, (_, i) => [record.level + i + 1, `${record.level + i + 1}. szint`]));
  const preview = el('div', { 'aria-live': 'polite' });
  let request = 0;
  let currentResult = null;
  const renderChanges = (result) => {
    const list = el('ul', { className: 'ch-changes' });
    for (const line of changeLines(result.changes, store.reference)) list.append(el('li', {}, line));
    preview.replaceChildren(el('h4', { className: 'ch-sub' }, 'Ez változik'), list);
  };
  const { send, error } = formSheet(ctx, `Szint módosítása: ${record.name}`, [
    el('p', { className: 'ch-muted' }, 'A motor javaslata a mostani értékekre épül. Az eredményt utána kézzel átírhatod.'),
    makeField('Új szint', level), preview
  ], 'Alkalmazás', async (handle) => {
    const result = await store.run('level_character', {
      doc, id: record.id, level: Number(level.value), confirm: true, record_hash: currentResult?.record_hash
    });
    if (result.applied === false) {
      currentResult = result;
      renderChanges(result);
      error.textContent = 'A karakter közben megváltozott, nézd át újra.';
      send.disabled = false;
      return;
    }
    handle.close();
  });
  const show = async () => {
    const current = (request += 1);
    send.disabled = true;
    error.textContent = '';
    preview.replaceChildren(el('p', { className: 'ch-muted' }, 'Számolás…'));
    try {
      const result = await store.run('level_character', { doc, id: record.id, level: Number(level.value) });
      if (current !== request) return;
      currentResult = result;
      renderChanges(result);
      send.disabled = false;
    } catch (failure) {
      if (current !== request) return;
      currentResult = null;
      preview.replaceChildren();
      error.textContent = failure.message;
    }
  };
  level.addEventListener('change', show);
  show();
}
