import { el, button } from './dom.js';
import { createStore } from './store.js';
import { createTransport } from './transport.js';
import { createBrowserTransport } from './browser-transport.js';
import { createIdbStore, createMemoryProjectStore } from './idb-store.js';
import { VIEWS } from './views/index.js';
import { viewFor, viewsFor } from './view-meta.js';
import { allScopes, buildScopeTree, missionDocs, scopeKind, scopeTitle } from './scopes.js';
import { formatHash, resolveLocation, STORAGE_KEY } from './url-state.js';
import { createRenderGate } from './render-gate.js';
import { captureViewState } from './view-state.js';
import { createRawTracker } from './focus-key.js';
import { createSheetHost } from './sheet.js';
import { createChatPanel } from './chat.js';
import { createEditorErrorCollector, installEditorBugReport } from './bug-report.js';
import { openNewDialog } from './new-dialog.js';
import { installPickCell } from './views/map/pick.js';

const byId = (id) => document.getElementById(id);
const elements = {
  workspace: byId('workspace'),
  rail: byId('rail'),
  view: byId('view'),
  scopeButton: byId('scope-button'),
  scopeTree: byId('scope-tree'),
  create: byId('btn-new'),
  undo: byId('btn-undo'),
  redo: byId('btn-redo'),
  issues: byId('btn-issues'),
  badge: byId('badge-errors'),
  connection: byId('connection-state'),
  saveActions: byId('save-actions'),
  retry: byId('btn-retry'),
  discard: byId('btn-discard'),
  bugReport: byId('btn-bug-report'),
  chat: byId('btn-chat'),
  toasts: byId('toast-region')
};

const CONNECTION_LABELS = {
  saved: 'Mentve',
  saving: 'Mentés…',
  retrying: 'Nem mentett módosítás, újrapróbálom…',
  unsaved: 'Nem mentett módosítás',
  offline: 'Nincs kapcsolat'
};

let transport = null;
let store = null;
let state = null;
let chat = null;
let ctx = null;
let projectStore = null;
const sheet = createSheetHost();

let viewId = null;
let destroyView = null;
let knownBroken = '';
let rendering = false;
const tracker = createRawTracker();

function toast(message, tone = 'info') {
  const item = el('div', { className: `toast${tone === 'err' ? ' is-err' : tone === 'ok' ? ' is-ok' : ''}` }, message);
  elements.toasts.append(item);
  elements.toasts.hidePopover();
  elements.toasts.showPopover();
  setTimeout(() => item.remove(), 4800);
}

const gate = createRenderGate({ render: () => renderView({ keep: true }) });

function tree() {
  return buildScopeTree(store.docs());
}

function persist() {
  const location_ = { scope: state.scope, view: viewId };
  history.replaceState(null, '', formatHash(location_));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(location_));
}

function go(scope, wanted, selection = null) {
  gate.cancel();
  store.setScope(scope);
  viewId = viewFor(scopeKind(store.docs(), scope), wanted);
  store.setView(viewId);
  if (selection) store.select(selection);
  persist();
  updateChrome();
  renderView({ keep: false });
}

function navigate(view, selection = null, scope = null) {
  const target = scope ?? state.scope;
  if (target !== state.scope) store.setScope(target);
  state.target = selection ?? null;
  if (selection) {
    if (selection.kind === 'character') state.selectedCharacterDoc = selection.doc;
    const key = { node: 'selectedNodeId', scene: 'selectedSceneId', dialogue: 'selectedDialogueId', fighter: 'selectedFighterId', character: 'selectedFighterId', document: 'selectedFileKey' }[selection.kind];
    if (key) state[key] = selection.id;
    const scenes = missionDocs(store.docs(), target)?.scenes ?? {};
    const scene = Object.entries(scenes).find(([, doc]) => doc === selection.doc);
    if (scene) state.selectedSceneId = scene[0];
  }
  go(target, view, selection);
}

function renderView({ keep }) {
  if (!state.scope) return;
  const restore = keep ? captureViewState(elements.view, tracker) : null;
  rendering = true;
  try {
    destroyView?.();
    destroyView = null;
    elements.view.replaceChildren();
    const view = VIEWS.find((v) => v.id === viewId);
    destroyView = view.render(elements.view, ctx) ?? null;
    const missionDoc = `${state.scope}/mission.json`;
    if (!state.mission && store.isBroken(missionDoc)) {
      elements.view.replaceChildren(el('p', { className: 'broken-banner', role: 'alert' }, `A(z) ${missionDoc} fájl hibás a lemezen: ${state.broken[missionDoc]}`));
    }
  } catch (error) {
    console.error(error);
    elements.view.replaceChildren(el('p', { className: 'view-placeholder' }, `A nézet nem rajzolható ki: ${error.message}`));
  } finally {
    rendering = false;
  }
  restore?.(toast);
}

function renderRail() {
  const views = viewsFor(state.kind);
  const signature = views.map((view) => view.id).join(' ');
  if (elements.rail.dataset.signature !== signature) {
    elements.rail.dataset.signature = signature;
    elements.rail.replaceChildren(...views.map((view) => {
      const item = button('', () => go(state.scope, view.id), 'rail-item');
      item.dataset.view = view.id;
      item.title = view.label;
      const icon = el('span', { className: 'rail-icon', 'aria-hidden': 'true' }, view.icon);
      item.append(icon, el('span', { className: 'rail-label' }, view.label), el('span', { className: 'rail-count' }));
      return item;
    }));
  }
  for (const item of elements.rail.children) {
    const active = item.dataset.view === viewId;
    item.classList.toggle('is-active', active);
    if (active) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
    const count = item.dataset.view === 'issues' && state.issues.length ? String(state.issues.length) : '';
    item.querySelector('.rail-count').textContent = count;
  }
}

function scopeButton(scope, label, className) {
  const item = button(label, () => {
    elements.scopeTree.hidePopover();
    go(scope, viewId);
  }, className);
  item.dataset.scope = scope;
  return item;
}

function markScope() {
  for (const item of elements.scopeTree.querySelectorAll('[data-scope]')) {
    if (item.dataset.scope === state.scope) item.setAttribute('aria-current', 'true');
    else item.removeAttribute('aria-current');
  }
}

function renderScopeTree() {
  const model = tree();
  const signature = JSON.stringify(model);
  if (elements.scopeTree.dataset.signature === signature) {
    markScope();
    return;
  }
  elements.scopeTree.dataset.signature = signature;
  const parts = [el('h2', { className: 'scope-heading' }, 'Kampányok')];
  for (const campaign of model.campaigns) {
    parts.push(scopeButton(campaign.scope, campaign.title, 'scope-item'));
    for (const mission of campaign.missions) parts.push(scopeButton(mission.scope, mission.title, 'scope-item is-nested'));
  }
  parts.push(el('h2', { className: 'scope-heading' }, 'Önálló küldetések'));
  for (const mission of model.standalone) parts.push(scopeButton(mission.scope, mission.title, 'scope-item'));
  parts.push(el('hr'), scopeButton(model.characters.scope, model.characters.title, 'scope-item'));
  elements.scopeTree.replaceChildren(...parts);
  markScope();
}

function updateChrome() {
  if (!state.scope) return;
  elements.scopeButton.textContent = `${scopeTitle(tree(), state.scope)} ▾`;
  renderScopeTree();
  renderRail();
  const errors = state.issues.filter((i) => i.severity === 'error').length;
  const warnings = state.issues.filter((i) => i.severity === 'warning').length;
  const broken = Object.keys(state.broken).length;
  elements.badge.textContent = errors + broken ? `${errors + broken} hiba` : warnings ? `${warnings} figyelmeztetés` : 'OK';
  elements.badge.className = `pill ${errors + broken ? 'pill-err' : warnings ? 'pill-warn' : 'pill-ok'}`;
  updateConnection();
}

function updateConnection() {
  const connection = store.connectionState();
  const reason = connection === 'unsaved' ? store.blockedReason() : null;
  const label = reason ? `${CONNECTION_LABELS.unsaved}: ${reason}` : CONNECTION_LABELS[connection];
  elements.connection.textContent = label;
  elements.connection.title = label;
  elements.connection.dataset.state = connection;
  elements.saveActions.hidden = connection !== 'unsaved' || store.needsReload() || !store.canDiscard();
}

function reportBroken() {
  const current = Object.keys(state.broken).sort().join(', ');
  if (current && current !== knownBroken) toast(`Hibás fájl a lemezen: ${current}`, 'err');
  knownBroken = current;
}

function ensureScope() {
  const scopes = allScopes(tree());
  if (scopes.includes(state.scope)) return true;
  go(scopes[0], null);
  return false;
}

async function detectBrowserMode() {
  const mode = new URLSearchParams(location.search).get('mode');
  if (mode === 'browser') return true;
  if (mode === 'server') return false;
  if (location.pathname.includes('/missions/editor')) return false;
  try {
    const response = await fetch(new URL('../static.json', document.baseURI), { cache: 'no-store' });
    return response.ok;
  } catch {
    return false;
  }
}

function editorAssets() {
  if (location.pathname.includes('/missions/editor')) {
    return {
      pyodideUrl: new URL('../../vendor/pyodide/pyodide.mjs', import.meta.url).href,
      indexURL: new URL('../../vendor/pyodide/', import.meta.url).href,
      bundleUrl: new URL('../../../engine/bundle.zip', import.meta.url).href
    };
  }
  return {
    pyodideUrl: new URL('../../vendor/pyodide/pyodide.mjs', import.meta.url).href,
    indexURL: new URL('../../vendor/pyodide/', import.meta.url).href,
    bundleUrl: new URL('../../engine/bundle.zip', import.meta.url).href
  };
}

async function browserProject(store_) {
  const projects = await store_.listProjects();
  if (projects.length > 0) return projects[0].id;
  const project = {
    id: 'default',
    title: 'Saját kampány',
    updatedAt: Date.now(),
    formatVersion: '1.0',
    manifest: {}
  };
  await store_.saveProject(project);
  return project.id;
}

async function buildTransport() {
  if (!(await detectBrowserMode())) {
    return { transport: createTransport({ clientId: crypto.randomUUID() }), browser: false };
  }
  projectStore = globalThis.indexedDB ? createIdbStore({ indexedDB: globalThis.indexedDB }) : createMemoryProjectStore();
  const projectId = await browserProject(projectStore);
  const browserTransport = createBrowserTransport({
    clientId: crypto.randomUUID(),
    projectStore,
    projectId,
    ...editorAssets(),
    onProgress: (percent, stage) => {
      elements.connection.textContent = `${stage} (${percent}%)`;
    }
  });
  return { transport: browserTransport, browser: true };
}

function bindStore() {
  store.subscribe((_state, reason, detail) => {
    if (reason === 'notice') toast(detail.message, detail.tone);
    else if (reason === 'chat') chat?.onMessage(detail);
    else if (reason === 'dirty') {
      tracker.stored();
      updateChrome();
    } else if (reason === 'remote') {
      if (ensureScope()) {
        updateChrome();
        gate.request();
      }
    } else if (reason === 'broken') {
      reportBroken();
      updateChrome();
      if (state.scope) gate.request();
    } else if (reason !== 'loaded' && reason !== 'scope') {
      updateChrome();
    }
  });
}

async function run(task) {
  try {
    await task();
  } catch (error) {
    toast(error.message, 'err');
  }
}

function isTextTarget(node) {
  return node instanceof HTMLElement && (node.isContentEditable || node.matches('textarea, input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="range"])'));
}

function bindListeners() {
  elements.undo.addEventListener('click', () => run(() => store.undo()));
  elements.redo.addEventListener('click', () => run(() => store.redo()));
  elements.issues.addEventListener('click', () => go(state.scope, 'issues'));
  elements.create.addEventListener('click', () => openNewDialog(ctx, (scope) => go(scope, null)));
  elements.chat.addEventListener('click', () => {
    if (!chat) return;
    const open = !chat.element.isConnected;
    if (open) elements.workspace.append(chat.element);
    else chat.element.remove();
    elements.workspace.classList.toggle('has-chat', open);
    elements.chat.setAttribute('aria-pressed', String(open));
  });

  window.addEventListener('keydown', (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z') return;
    if (isTextTarget(event.target) || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    run(() => (event.shiftKey ? store.redo() : store.undo()));
  });

  window.addEventListener('hashchange', () => {
    const next = resolveLocation({ hash: location.hash, stored: null, scopes: allScopes(tree()) });
    if (next.scope !== state.scope || (next.view && next.view !== viewId)) go(next.scope, next.view ?? viewId);
  });

  elements.retry.addEventListener('click', () => run(() => store.retry()));
  elements.discard.addEventListener('click', () => store.discard());
  for (const type of ['input', 'change', 'blur', 'focusout']) {
    elements.view.addEventListener(type, (event) => {
      if (rendering) event.stopPropagation();
      else if (type === 'input') tracker.input(event.target);
    }, true);
  }
  elements.view.addEventListener('focusin', (event) => tracker.focus(event.target));
  elements.view.addEventListener('change', (event) => tracker.input(event.target), true);
  elements.view.addEventListener('click', () => tracker.idle(), true);
  elements.view.addEventListener('compositionstart', () => gate.compose(true));
  elements.view.addEventListener('compositionend', () => gate.compose(false));
  window.addEventListener('blur', () => gate.pointer(false));
  window.addEventListener('beforeunload', (event) => {
    if (!store.hasUnsaved()) return;
    event.preventDefault();
    event.returnValue = '';
  });
  elements.view.addEventListener('pointerdown', () => gate.pointer(true), true);
  window.addEventListener('pointerup', () => gate.pointer(false));
  window.addEventListener('pointercancel', () => gate.pointer(false));
}

async function start() {
  try {
    await store.load();
  } catch (error) {
    elements.view.replaceChildren(el('p', { className: 'view-placeholder' }, `A szerkesztő nem tudott betölteni: ${error.message}`));
    elements.connection.textContent = CONNECTION_LABELS.offline;
    return;
  }
  const first = resolveLocation({ hash: location.hash, stored: localStorage.getItem(STORAGE_KEY), scopes: allScopes(tree()) });
  reportBroken();
  go(first.scope, first.view);
}

async function init() {
  const setup = await buildTransport();
  transport = setup.transport;
  store = createStore({ transport });
  state = store.state;
  ctx = { store, navigate, toast, sheet };
  installPickCell(ctx);
  if (setup.browser) {
    elements.chat.hidden = true;
    elements.chat.style.display = 'none';
    elements.chat.setAttribute('aria-hidden', 'true');
  } else {
    chat = createChatPanel(ctx);
  }
  const errorCollector = createEditorErrorCollector(window, window.console);
  installEditorBugReport({ store, view: () => viewId, button: elements.bugReport, errorCollector });
  bindStore();
  bindListeners();
  await start();
}

init();
