import { adopt, clone, diffDocs, equal, overlapping, replay } from './doc-diff.js';
import { missionDocs, scopeKind, scopeOfDoc } from './scopes.js';

const DEBOUNCE_MS = 300;
const CONTEXT_MS = 200;
const ECHO_MS = 1500;
const RETRY_MS = 1000;
const RETRY_MAX_MS = 30000;
const RELOAD = 'Töltsd újra az oldalt.';

const AUTHORS = { ember: 'Te', claude: 'Claude', 'külső ügynök': 'Egy külső ügynök', 'külső': 'Egy külső program' };
const READ_TOOLS = new Set(['audit_character', 'character_sheet']);

export const authorName = (author) => AUTHORS[author] ?? author ?? 'Valaki';

const emptyItems = () => ({ currency: { unit: 'ezust', gold_to_silver: 10 }, status_effects: {}, items: [] });

export function createStore({ transport, timers = globalThis }) {
  const listeners = new Set();
  const base = new Map();
  const working = new Map();
  const waiters = new Set();
  const dirty = new Set();
  const units = [];
  const blocked = new Map();
  const reported = new Map();
  const held = new Set();
  const textWatchers = new Map();
  const state = {
    loaded: false,
    revision: 0,
    online: false,
    scope: null,
    kind: null,
    view: null,
    selection: null,
    cells: null,
    issues: [],
    broken: {},
    mission: null,
    fighters: [],
    weapons: [],
    itemsDoc: emptyItems(),
    dialoguesDoc: { voice_casting: {}, dialogues: {} },
    scenes: {},
    selectedNodeId: null,
    selectedSceneId: null,
    selectedDialogueId: null,
    selectedFighterId: null,
    selectedFileKey: null,
    selectedCharacterDoc: null,
    target: null
  };
  let reference = null;
  let inflight = null;
  let lost = null;
  let waiting = false;
  let failures = 0;
  let authFailed = false;
  let debounce = null;
  let retry = null;
  let contextTimer = null;
  let refetching = null;
  let seen = 0;
  let busy = 0;
  let tail = Promise.resolve();

  function emit(reason, detail) {
    for (const fn of listeners) fn(state, reason, detail);
  }

  const notice = (message, tone = 'info') => emit('notice', { message, tone });

  function serial(task) {
    const done = () => {
      busy -= 1;
    };
    const result = busy === 0 ? task() : tail.then(task);
    busy += 1;
    tail = result.then(done, done);
    return result;
  }

  const docIds = () => [...working.keys()];
  const docsObject = () => Object.fromEntries(working);

  function titleOf(docId) {
    const doc = working.get(docId);
    return doc?.title || doc?.name || docId.split('/').pop();
  }

  function genericLabel(ids) {
    return ids.length === 1 ? `Szerkesztés: ${titleOf(ids[0])}` : `Szerkesztés: ${ids.length} dokumentum`;
  }

  function bind() {
    const scope = state.scope;
    state.kind = scope ? scopeKind(docsObject(), scope) : null;
    const files = state.kind === 'mission' ? missionDocs(docsObject(), scope) : null;
    state.mission = files ? working.get(files.mission) : null;
    state.fighters = (files && working.get(files.fighters)) ?? [];
    state.weapons = (files && working.get(files.weapons)) ?? [];
    state.itemsDoc = (files && working.get(files.items)) ?? emptyItems();
    state.dialoguesDoc = (files && working.get(files.dialogues)) ?? { voice_casting: {}, dialogues: {} };
    for (const id of Object.keys(state.scenes)) delete state.scenes[id];
    for (const [id, docId] of Object.entries(files?.scenes ?? {})) {
      if (working.has(docId)) state.scenes[id] = working.get(docId);
    }
    const keep = (current, known, fallback) => (known.includes(current) ? current : (fallback ?? known[0] ?? null));
    state.selectedNodeId = keep(state.selectedNodeId, (state.mission?.nodes ?? []).map((n) => n.id), state.mission?.start_node);
    state.selectedSceneId = keep(state.selectedSceneId, Object.keys(state.scenes));
    state.selectedDialogueId = keep(state.selectedDialogueId, Object.keys(state.dialoguesDoc.dialogues ?? {}));
  }

  function resolveDoc(fileKey) {
    if (working.has(fileKey)) return fileKey;
    const scoped = `${state.scope}/${fileKey}`;
    return working.has(scoped) ? scoped : null;
  }

  function connectionState() {
    if (authFailed) return 'unsaved';
    if (!state.online) return 'offline';
    if (blocked.size || held.size) return 'unsaved';
    if (waiting) return 'retrying';
    return inflight || dirty.size || units.length ? 'saving' : 'saved';
  }

  function blockedReason() {
    if (authFailed) return RELOAD;
    const blockedEntry = blocked.values().next().value;
    if (blockedEntry) return blockedEntry.reason;
    return held.size ? 'az elbeszélést más is átírta, döntsd el a Történet nézet Elbeszélés lapján' : null;
  }

  function hasUnsaved() {
    return Boolean(inflight || lost || dirty.size || units.length || blocked.size || held.size);
  }

  function block(id, reason, kind = 'refused') {
    blocked.set(id, { reason, kind });
    if (reported.get(id) !== reason) {
      reported.set(id, reason);
      notice(`Nem mentett módosítás (${titleOf(id)}): ${reason}`, 'err');
    }
  }

  function schedule() {
    timers.clearTimeout(debounce);
    debounce = timers.setTimeout(() => {
      debounce = null;
      pump();
    }, DEBOUNCE_MS);
  }

  const queued = (id) => units.some((unit) => unit.ids.includes(id));

  function touch(docId) {
    dirty.add(docId);
    if (state.broken[docId]) {
      block(docId, 'a fájl hibás a lemezen, előbb ki kell javítani.', 'broken');
      return;
    }
    const together = units.filter((unit) => unit.ids.includes(docId)).flatMap((unit) => unit.ids);
    for (const id of [docId, ...together]) {
      if (blocked.get(id)?.kind === 'refused') blocked.delete(id);
    }
  }

  function requeue(unit) {
    if (unit.ids.length > 1) units.unshift({ ids: unit.ids, label: unit.label, waiters: [] });
  }

  function markDirty(fileKey) {
    const docId = resolveDoc(fileKey);
    if (!docId) {
      const missing = fileKey.includes('/') ? fileKey : `${state.scope}/${fileKey}`;
      block(missing, 'a dokumentum nem létezik vagy nem olvasható.', 'missing');
      emit('connection');
      return;
    }
    touch(docId);
    emit('dirty');
    schedule();
  }

  function pendingEdits(ids) {
    return ids.flatMap((id) => (base.has(id) && working.has(id) ? diffDocs(base.get(id), working.get(id), id) : []));
  }

  function waitRevision(revision) {
    if (state.revision >= revision) return Promise.resolve();
    return new Promise((resolve) => {
      const waiter = { revision, resolve: null };
      const timer = timers.setTimeout(() => {
        waiters.delete(waiter);
        refetch().then(resolve, resolve);
      }, ECHO_MS);
      waiter.resolve = () => {
        timers.clearTimeout(timer);
        resolve();
      };
      waiters.add(waiter);
    });
  }

  function releaseWaiters() {
    for (const waiter of [...waiters]) {
      if (waiter.revision <= state.revision) {
        waiters.delete(waiter);
        waiter.resolve();
      }
    }
  }

  function snapshotOf(ids) {
    return new Map(ids.filter((id) => working.has(id)).map((id) => [id, clone(working.get(id))]));
  }

  const usable = (id) => !blocked.has(id) && !state.broken[id] && !held.has(id);

  function nextUnit() {
    if (authFailed) return null;
    const next = units.findIndex((unit) => unit.ids.every(usable));
    let unit = next < 0 ? null : units.splice(next, 1)[0];
    if (!unit) {
      const id = debounce ? undefined : [...dirty].find((candidate) => usable(candidate) && !queued(candidate));
      if (id === undefined) return null;
      unit = { ids: [id], label: null, waiters: [] };
    }
    for (let i = units.length - 1; i >= 0; i -= 1) {
      if (units[i].ids.every((id) => unit.ids.includes(id))) unit.waiters.push(...units.splice(i, 1)[0].waiters);
    }
    return unit;
  }

  function settleUnit(unit, error) {
    for (const waiter of unit.waiters) {
      if (error) waiter.reject(new Error(`A módosítás nincs mentve: ${error}`));
      else waiter.resolve();
    }
  }

  function keepLost(snapshot) {
    lost ??= new Map();
    for (const [id, doc] of snapshot) lost.set(id, doc);
  }

  function backOff(message) {
    failures += 1;
    waiting = true;
    if (failures === 1) notice(message, 'err');
    timers.clearTimeout(retry);
    retry = timers.setTimeout(wake, Math.min(RETRY_MS * 2 ** (failures - 1), RETRY_MAX_MS));
  }

  function wake() {
    waiting = false;
    if (lost || !state.online) reconnect();
    else pump();
  }

  function unreachable(unit, error) {
    unit.ids.forEach((id) => dirty.add(id));
    requeue(unit);
    if (error.status === 401) {
      authFailed = true;
      notice(RELOAD, 'err');
    } else {
      if (!error.status) state.online = false;
      backOff(error.message);
    }
    settleUnit(unit, error.status === 401 ? RELOAD : error.message);
    return false;
  }

  function refuse(unit, error) {
    const author = error.body?.conflicts?.[0]?.author;
    const reason = error.status === 409 ? `${authorName(author)} közben ugyanazt módosította.` : error.message;
    unit.ids.forEach((id) => {
      dirty.add(id);
      block(id, reason);
    });
    requeue(unit);
    settleUnit(unit, reason);
    return true;
  }

  async function commitOnce(unit) {
    const { ids } = unit;
    if (!state.online || waiting) {
      ids.forEach((id) => dirty.add(id));
      requeue(unit);
      settleUnit(unit, 'nincs kapcsolat a szerverrel.');
      return false;
    }
    if (lost) {
      try {
        await refetch();
      } catch (error) {
        return unreachable(unit, error);
      }
    }
    let edits = pendingEdits(ids);
    ids.forEach((id) => dirty.delete(id));
    const label = unit.label ?? genericLabel(ids);
    for (let attempt = 0; edits.length; attempt += 1) {
      inflight = { snapshot: snapshotOf(ids) };
      emit('connection');
      let result;
      try {
        result = await transport.commit({ base_revision: state.revision, label, edits });
      } catch (error) {
        const sent = inflight.snapshot;
        inflight = null;
        if ((error.status === 409 || error.status === 422) && attempt === 0) {
          ids.forEach((id) => dirty.add(id));
          try {
            await refetch();
          } catch (failure) {
            return unreachable(unit, failure);
          }
          edits = pendingEdits(ids);
          ids.forEach((id) => dirty.delete(id));
          continue;
        }
        if (error.status >= 400 && error.status < 500 && error.status !== 401) return refuse(unit, error);
        if (error.status !== 401) keepLost(sent);
        return unreachable(unit, error);
      }
      await waitRevision(result.revision);
      if (state.revision < result.revision) {
        keepLost(inflight.snapshot);
        state.online = false;
        backOff('A módosítás mentése még nincs megerősítve.');
      }
      inflight = null;
      break;
    }
    if (!waiting) failures = 0;
    ids.forEach((id) => {
      reported.delete(id);
      if (!dirty.has(id)) blocked.delete(id);
    });
    settleUnit(unit, null);
    return true;
  }

  function pump() {
    return serial(async () => {
      for (let unit = nextUnit(); unit; unit = nextUnit()) {
        if (!(await commitOnce(unit))) break;
      }
      const stuck = blockedReason() ?? 'nincs kapcsolat a szerverrel.';
      for (const unit of units) {
        settleUnit(unit, stuck);
        unit.waiters = [];
      }
      emit('connection');
      return !hasUnsaved();
    });
  }

  function flush() {
    timers.clearTimeout(debounce);
    debounce = null;
    return pump();
  }

  function retrySave() {
    timers.clearTimeout(retry);
    for (const [id, entry] of blocked) {
      if (entry.kind !== 'refused') continue;
      blocked.delete(id);
      reported.delete(id);
    }
    waiting = false;
    failures = 0;
    emit('connection');
    return flush();
  }

  function discard() {
    const ids = [...blocked.keys()];
    blocked.clear();
    reported.clear();
    for (const id of ids) {
      held.delete(id);
      dirty.delete(id);
      if (base.has(id) && working.has(id)) working.set(id, adopt(working.get(id), base.get(id)));
    }
    for (let i = units.length - 1; i >= 0; i -= 1) {
      if (units[i].ids.some((id) => ids.includes(id))) settleUnit(units.splice(i, 1)[0], 'elvetetted.');
    }
    bind();
    emit('remote');
    emit('connection');
  }

  function mergeDoc(id, next, events) {
    const mine = working.get(id);
    if (next === null) {
      if (mine !== undefined && diffDocs(base.get(id), mine, id).length) events.dropped.push(id);
      base.delete(id);
      working.delete(id);
      dirty.delete(id);
      blocked.delete(id);
      held.delete(id);
      inflight?.snapshot.delete(id);
      events.changed.push(id);
      return;
    }
    const old = base.get(id);
    base.set(id, clone(next));
    if (old === undefined || mine === undefined) {
      working.set(id, clone(next));
      events.changed.push(id);
      return;
    }
    let localBase = old;
    const sent = inflight?.snapshot.get(id) ?? lost?.get(id);
    if (sent !== undefined) {
      const sentEdits = diffDocs(old, sent, id);
      if (equal(replay(old, next, sentEdits).doc, next)) {
        localBase = sent;
        inflight?.snapshot.delete(id);
      } else {
        inflight?.snapshot.set(id, replay(old, next, sentEdits).doc);
      }
    }
    const watchers = textWatchers.get(id);
    if (watchers && typeof old === 'string' && typeof mine === 'string' && typeof next === 'string'
      && old !== next && mine !== old && mine !== next && localBase === old) {
      events.text.push({ id, base: old, mine, theirs: next });
      if (!equal(mine, next)) dirty.add(id);
      return;
    }
    const local = diffDocs(localBase, mine, id);
    const { doc: merged, dropped } = replay(localBase, next, local);
    if (dropped.length) events.dropped.push(id);
    if (overlapping(local, diffDocs(localBase, next, id))) events.overlap = true;
    if (!equal(mine, merged)) {
      working.set(id, adopt(mine, merged));
      events.changed.push(id);
    }
    if (!equal(merged, next)) dirty.add(id);
  }

  function applyRemote(changes, revision, author) {
    const events = { changed: [], dropped: [], overlap: false, text: [] };
    for (const [id, next] of changes) mergeDoc(id, next, events);
    state.revision = revision;
    for (const entry of events.text) {
      for (const fn of [...(textWatchers.get(entry.id) ?? [])]) fn(entry);
    }
    if (events.overlap) notice(`${authorName(author)} ugyanazt módosította, amit te; a te értéked maradt meg.`, 'err');
    if (events.dropped.length) {
      notice(`Egy módosításod célja közben megszűnt, ezért elvetettük (${events.dropped.join(', ')}).`, 'err');
    }
    if (events.changed.length) bind();
    if (events.changed.some((id) => id.startsWith(`${state.scope}/`))) emit('remote');
    else emit('sync');
    releaseWaiters();
    if ([...dirty].some(usable) && !inflight && !debounce && !waiting) schedule();
  }

  async function refetch(force = false) {
    if (force) seen = 0;
    await fetchOnce(force);
    if (seen > state.revision) await fetchOnce(false);
  }

  function fetchOnce(force) {
    if (refetching) return refetching;
    refetching = transport.docs().then((payload) => {
      if (!force && payload.revision < state.revision) return;
      const changes = [];
      for (const [id, doc] of Object.entries(payload.docs)) {
        if (!equal(base.get(id), doc) || inflight?.snapshot.has(id) || lost?.has(id)) changes.push([id, doc]);
      }
      for (const id of base.keys()) {
        if (!Object.hasOwn(payload.docs, id)) changes.push([id, null]);
      }
      applyRemote(changes, payload.revision, null);
      lost = null;
      takeBroken(payload.broken ?? {});
    }).finally(() => {
      refetching = null;
    });
    return refetching;
  }

  async function reconnect() {
    timers.clearTimeout(retry);
    try {
      await refetch(true);
    } catch (error) {
      if (error.status === 401) {
        authFailed = true;
        notice(RELOAD, 'err');
        emit('connection');
        return;
      }
      backOff(error.message);
      return;
    }
    state.online = true;
    waiting = false;
    emit('connection');
    sendContext();
    loadIssues();
    pump();
  }

  function takeBroken(broken) {
    const changed = JSON.stringify(broken) !== JSON.stringify(state.broken);
    state.broken = broken;
    for (const [id, entry] of blocked) {
      if (entry.kind === 'broken' && !broken[id]) {
        blocked.delete(id);
        reported.delete(id);
      }
    }
    for (const id of dirty) {
      if (broken[id]) block(id, 'a fájl hibás a lemezen, előbb ki kell javítani.', 'broken');
    }
    if (changed) emit('broken');
    if (dirty.size && !debounce) schedule();
  }

  function onMessage(message) {
    if (message.type === 'open') {
      reconnect();
    } else if (message.type === 'close') {
      state.online = false;
      emit('connection');
    } else if (message.type === 'transaction') {
      seen = Math.max(seen, message.revision);
      if (message.revision <= state.revision) return;
      applyRemote(Object.entries(message.docs), message.revision, message.author);
      emit('transaction', message);
    } else if (message.type === 'issues') {
      if (message.scope !== state.scope) return;
      state.issues = message.issues;
      emit('issues');
    } else if (message.type === 'broken') {
      takeBroken(message.broken ?? {});
    } else if (message.type === 'chat') {
      emit('chat', message);
    }
  }

  async function loadIssues() {
    const scope = state.scope;
    if (!scope) return;
    try {
      const result = await transport.issues(scope);
      if (state.scope !== scope) return;
      state.issues = result.issues;
      emit('issues');
    } catch (error) {
      notice(`A hibalista nem tölthető be: ${error.message}`, 'err');
    }
  }

  async function load() {
    const payload = await transport.docs();
    reference = await transport.reference();
    state.revision = payload.revision;
    state.broken = payload.broken ?? {};
    for (const [id, doc] of Object.entries(payload.docs)) {
      base.set(id, clone(doc));
      working.set(id, clone(doc));
    }
    state.loaded = true;
    state.online = true;
    emit('loaded');
    transport.connect(onMessage);
  }

  function sendContext() {
    if (!state.scope) return;
    transport.send({
      type: 'context',
      context: { scope: state.scope, view: state.view, selection: state.selection, cells: state.cells }
    });
  }

  function queueContext() {
    timers.clearTimeout(contextTimer);
    contextTimer = timers.setTimeout(sendContext, CONTEXT_MS);
  }

  function setScope(scope) {
    if (scope === state.scope) return;
    if (dirty.size) flush();
    state.scope = scope;
    state.selection = null;
    state.cells = null;
    state.issues = [];
    state.selectedNodeId = null;
    state.selectedSceneId = null;
    state.selectedDialogueId = null;
    state.selectedFighterId = null;
    state.selectedFileKey = null;
    bind();
    emit('scope');
    queueContext();
    loadIssues();
  }

  function setView(view) {
    if (view === state.view) return;
    state.view = view;
    state.selection = null;
    state.cells = null;
    queueContext();
  }

  function select(selection, cells = null) {
    state.selection = selection ?? null;
    state.cells = cells;
    queueContext();
  }

  async function settle() {
    if (await flush()) return;
    const reason = blockedReason();
    throw new Error(reason ? `Előbb menteni kell a függő módosításokat: ${reason}` : 'Előbb menteni kell a függő módosításokat.');
  }

  async function catchUp(revision) {
    if (revision !== undefined && state.revision < revision) await refetch();
  }

  async function history(kind, group) {
    await settle();
    return serial(async () => {
      const result = kind === 'undo' ? await transport.undo(group) : await transport.redo();
      await catchUp(result.revision);
      return result;
    });
  }

  async function run(tool, args) {
    const reading = READ_TOOLS.has(tool);
    if (reading) await flush();
    else await settle();
    return serial(async () => {
      const response = await transport.tool(tool, args);
      if (!reading) await refetch();
      return response.result;
    });
  }

  function mutate(docId, label, fn) {
    const ids = [docId].flat();
    const missing = ids.find((id) => !working.has(id));
    if (missing !== undefined) return Promise.reject(new Error(`Nincs ilyen dokumentum: ${missing}`));
    const broken = ids.find((id) => state.broken[id]);
    if (broken !== undefined) return Promise.reject(new Error(`A fájl hibás a lemezen, előbb ki kell javítani: ${broken}`));
    if (dirty.size) flush();
    timers.clearTimeout(debounce);
    debounce = null;
    fn(...ids.map((id) => working.get(id)));
    ids.forEach(touch);
    const outcome = new Promise((resolve, reject) => {
      units.push({ ids, label, waiters: [{ resolve, reject }] });
    });
    emit('dirty');
    pump();
    return outcome;
  }

  function setText(docId, text) {
    if (!working.has(docId)) return;
    working.set(docId, text);
    markDirty(docId);
  }

  const baseOf = (id) => base.get(id);

  function watchText(docId, fn) {
    if (!textWatchers.has(docId)) textWatchers.set(docId, new Set());
    textWatchers.get(docId).add(fn);
    return () => {
      const watchers = textWatchers.get(docId);
      if (!watchers) return;
      watchers.delete(fn);
      if (!watchers.size) textWatchers.delete(docId);
    };
  }

  function holdText(docId) {
    held.add(docId);
    emit('connection');
  }

  function releaseText(docId) {
    held.delete(docId);
    emit('connection');
    if (dirty.has(docId)) schedule();
  }

  async function createText(docId, label, text) {
    await settle();
    return serial(async () => {
      await transport.commit({ base_revision: state.revision, label, edits: [{ op: 'create_doc', doc: docId, value: text }] });
      await refetch();
    });
  }

  function allWeaponsMap() {
    const map = new Map(Object.entries(reference?.weapons ?? {}).map(([id, weapon]) => [id, { id, ...weapon }]));
    for (const weapon of state.weapons) map.set(weapon.id, weapon);
    return map;
  }

  function allArmorsMap() {
    return new Map(Object.entries(reference?.armors ?? {}).map(([id, armor]) => [id, { id, ...armor }]));
  }

  return {
    state,
    get reference() {
      return reference;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    load,
    doc: (id) => working.get(id),
    docs: docsObject,
    docIds,
    scopeOfDoc,
    connectionState,
    blockedReason,
    hasUnsaved,
    needsReload: () => authFailed,
    canDiscard: () => blocked.size > 0,
    isBroken: (id) => Boolean(state.broken[id]),
    retry: retrySave,
    discard,
    markDirty,
    setText,
    baseOf,
    watchText,
    holdText,
    releaseText,
    createText,
    mutate,
    flush,
    run,
    undo: (group) => history('undo', group),
    redo: () => history('redo'),
    history: () => transport.history(),
    flow: () => transport.flow(state.scope),
    refs: (kind, id) => transport.refs(state.scope, kind, id),
    setScope,
    setView,
    select,
    send: (message) => transport.send(message),
    allWeaponsMap,
    allArmorsMap
  };
}
