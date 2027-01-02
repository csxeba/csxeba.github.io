import { el, button, makeField } from './dom.js';
import { createStore } from './store.js';
import { createTransport } from './transport.js';
import { createBrowserTransport } from './browser-transport.js';
import { createIdbStore, createMemoryProjectStore } from './idb-store.js';
import { createPackStore, createMemoryPackStore, previewKey } from '../../src/community-pack-store.js';
import { VIEWS } from './views/index.js';
import { railViewsFor, viewFor } from './view-meta.js';
import { allScopes, buildScopeTree, missionDocs, scopeKind, scopeTitle, slugify } from './scopes.js';
import { formatHash, resolveLocation, STORAGE_KEY } from './url-state.js';
import { createRenderGate } from './render-gate.js';
import { captureViewState } from './view-state.js';
import { createRawTracker } from './focus-key.js';
import { createSheetHost } from './sheet.js';
import { createChatPanel } from './chat.js';
import { createEditorErrorCollector, editorBugReportUrl, installEditorBugReport } from './bug-report.js';
import { openNewDialog } from './new-dialog.js';
import { installPickCell } from './views/map/pick.js';
import { openExportDialog, pickPackageFile, createProjectFromPackage, bytesToBase64, showCompatibility } from './pack-actions.js';
import { acquireProjectLock } from './project-lock.js';
import { ACTIVE_PROJECT_KEY, requestPersistentStorage, starterProject, uniqueId } from './projects-model.js';
import { renderWelcome, renderProjectMenu, openNewProjectSheet } from './project-ui.js';
import { loadStaticConfig } from './static-config.js';
import { tutorialHook } from './tutorial-hook.js';
import { installHelpShell } from './help-shell.js';

const byId = (id) => document.getElementById(id);
const elements = {
  workspace: byId('workspace'),
  rail: byId('rail'),
  view: byId('view'),
  projectButton: byId('project-button'),
  projectMenu: byId('project-menu'),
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
  toasts: byId('toast-region'),
  readonlyBanner: byId('readonly-banner')
};

const CONNECTION_LABELS = {
  saved: 'Mentve',
  saving: 'Mentés…',
  retrying: 'Nem mentett módosítás, újrapróbálom…',
  unsaved: 'Nem mentett módosítás',
  offline: 'Nincs kapcsolat'
};
const IMPORT_NOTICE_KEY = 'magus-editor-import-notice';

let transport = null;
let store = null;
let state = null;
let chat = null;
let ctx = null;
let projectStore = null;
let packStore = null;
let project = null;
let projects = [];
let projectLock = null;
let readOnly = false;
let browserMode = false;
let staticConfig = null;
let storageError = '';
let persistError = '';
let unsubscribeStore = null;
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
    if (readOnly) elements.view.inert = true;
    const view = VIEWS.find((v) => v.id === viewId);
    destroyView = view?.render(elements.view, ctx) ?? null;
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
  const views = railViewsFor(state.kind);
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
  if (!state?.scope) return;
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
  if (!elements.connection) return;
  const failure = storageError || persistError;
  if (failure) {
    const label = `Mentés sikertelen: ${failure}`;
    elements.connection.textContent = label;
    elements.connection.title = label;
    elements.connection.dataset.state = 'error';
    elements.saveActions.hidden = true;
    return;
  }
  if (readOnly) {
    elements.connection.textContent = 'Csak olvasható';
    elements.connection.title = 'Ez a projekt már nyitva van egy másik lapon.';
    elements.connection.dataset.state = 'readonly';
    elements.saveActions.hidden = true;
    return;
  }
  if (!store) return;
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

function browserTransportFor(projectId) {
  return createBrowserTransport({
    clientId: crypto.randomUUID(),
    projectStore,
    projectId,
    ...editorAssets(),
    onProgress: (percent, stage) => {
      if (elements.connection) elements.connection.textContent = `${stage} (${percent}%)`;
    },
    onPersistError: (message) => {
      persistError = message;
      updateConnection();
    }
  });
}

function storedActiveProject() {
  try {
    return localStorage.getItem(ACTIVE_PROJECT_KEY);
  } catch {
    return null;
  }
}

function setActiveProject(id) {
  try {
    if (id) localStorage.setItem(ACTIVE_PROJECT_KEY, id);
    else localStorage.removeItem(ACTIVE_PROJECT_KEY);
  } catch {
    return;
  }
}

async function safeListProjects() {
  try {
    const list = await projectStore.listProjects();
    return Array.isArray(list) ? list : [];
  } catch (error) {
    storageError = error instanceof Error ? error.message : 'Az IndexedDB nem olvasható.';
    projectStore = createMemoryProjectStore();
    return [];
  }
}

async function createStarterFromStore(kind, title) {
  const existing = await safeListProjects();
  const result = starterProject(existing, kind);
  if (title) {
    result.project.title = title;
    result.campaign.title = title;
  }
  await projectStore.saveProject(result.project);
  const temp = browserTransportFor(result.project.id);
  try {
    await temp.tool('create_campaign', result.campaign);
  } catch (error) {
    await projectStore.deleteProject(result.project.id);
    throw error;
  }
  tutorialHook.start({ project: result.project, kind });
  setActiveProject(result.project.id);
  location.reload();
}

function welcomeContext() {
  return {
    sheet,
    toast,
    staticConfig,
    browser: true,
    projectStore,
    onImported: (result) => {
      try {
        sessionStorage.setItem(IMPORT_NOTICE_KEY, JSON.stringify({
          projectId: result.project.id,
          title: result.project.title,
          compatibility: result.compatibility
        }));
      } catch {
        return;
      }
      setActiveProject(result.project.id);
      location.reload();
    }
  };
}

function showWelcome(list = []) {
  document.body.classList.add('is-welcome');
  elements.rail.hidden = true;
  elements.scopeButton.hidden = true;
  elements.chat.hidden = true;
  elements.chat.style.display = 'none';
  elements.projectButton.hidden = false;
  elements.projectButton.textContent = 'Projekt ▾';
  renderProjectMenu(elements.projectMenu, {
    projects: list,
    current: null,
    readOnly: false,
    onSwitch: (id) => { setActiveProject(id); location.reload(); },
    onNew: () => openNewProjectSheet(welcomeContext(), {
      onCreate: ({ kind, title }) => createStarterFromStore(kind, title)
    }),
    onImport: () => pickWelcomeImport()
  });
  elements.workspace.classList.add('is-welcome');
  renderWelcome(elements.view, {
    error: storageError,
    onFirst: () => run(() => createStarterFromStore('first')),
    onBlank: () => run(() => createStarterFromStore('blank')),
    onImport: () => pickWelcomeImport()
  });
}

function pickWelcomeImport() {
  const input = el('input', { type: 'file', accept: '.maguspack,.zip,application/zip' });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    await run(async () => {
      const existing = await safeListProjects();
      const tempId = uniqueId(existing, 'import-temp');
      const temp = browserTransportFor(tempId);
      const encoded = bytesToBase64(new Uint8Array(await file.arrayBuffer()));
      const result = await createProjectFromPackage({ transport: temp, projectStore, encoded });
      await welcomeContext().onImported(result);
    });
  });
  input.click();
}

function refreshProjectMenu() {
  if (!browserMode) return;
  elements.projectButton.textContent = `${project?.title ?? 'Projekt'} ▾`;
  renderProjectMenu(elements.projectMenu, {
    projects,
    current: project,
    readOnly,
    onSwitch: (id) => run(() => switchProject(id)),
    onRename: () => renameProject(),
    onNew: () => openNewProjectSheet(ctx, {
      onCreate: ({ kind, title }) => run(async () => {
        if (store) await store.flush();
        await createStarterFromStore(kind, title);
      })
    }),
    onImport: () => run(async () => {
      elements.projectMenu.hidePopover();
      if (store) await store.flush();
      pickPackageFile(ctx);
    }),
    onExport: () => {
      elements.projectMenu.hidePopover();
      openExportDialog(ctx);
    },
    onDelete: () => deleteProject()
  });
}

async function switchProject(id) {
  elements.projectMenu.hidePopover();
  if (!id || id === project?.id) return;
  if (store) await store.flush();
  setActiveProject(id);
  location.reload();
}

function renameProject() {
  elements.projectMenu.hidePopover();
  const form = el('form', { className: 'new-form' });
  const input = el('input', { type: 'text', required: '' });
  input.value = project?.title ?? '';
  const error = el('p', { className: 'form-error', role: 'alert' });
  const submit = el('button', { type: 'submit', className: 'btn btn-brass' }, 'Mentés');
  form.append(makeField('Projekt neve', input), error, submit);
  const handle = sheet({ title: 'Projekt átnevezése', body: form });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    error.textContent = '';
    const title = input.value.trim();
    if (!title) {
      error.textContent = 'A projekt neve nem lehet üres.';
      return;
    }
    try {
      project = await projectStore.saveProject({ ...project, title, updatedAt: Date.now() });
      ctx.project = project;
      projects = projects.map((item) => (item.id === project.id ? project : item));
      refreshProjectMenu();
      handle.close();
    } catch (failure) {
      error.textContent = failure instanceof Error ? failure.message : 'Az átnevezés nem sikerült.';
    }
  });
}

function deleteProject() {
  elements.projectMenu.hidePopover();
  if (!project) return;
  const body = el('div', { className: 'pack-dialog' });
  body.append(
    el('p', {}, `Biztosan törlöd a(z) „${project.title}” projektet?`),
    el('p', { className: 'f-note' }, 'A projekt fájljai és saját képei véglegesen törlődnek.')
  );
  const actions = el('div', { className: 'row-inline' });
  let handle = null;
  actions.append(
    button('Mégse', () => handle?.close(), 'btn btn-sm'),
    button('Törlés', () => run(async () => {
      if (store) await store.flush();
      await projectStore.deleteProject(project.id);
      if (packStore) await packStore.remove(previewKey(project.id)).catch(() => {});
      setActiveProject(null);
      location.reload();
    }), 'btn btn-sm btn-danger')
  );
  body.append(actions);
  handle = sheet({ title: 'Projekt törlése', body });
}

function buildBrowserContext() {
  ctx = {
    store,
    navigate,
    toast,
    sheet,
    browser: true,
    transport,
    projectStore,
    projectId: project.id,
    project,
    packStore,
    readOnly,
    staticConfig,
    openExport: (options) => openExportDialog(ctx, options),
    startTutorial: () => tutorialHook.start(ctx),
    onImported: (result) => {
      try {
        sessionStorage.setItem(IMPORT_NOTICE_KEY, JSON.stringify({
          projectId: result.project.id,
          title: result.project.title,
          compatibility: result.compatibility
        }));
      } catch {
        return;
      }
      setActiveProject(result.project.id);
      location.reload();
    }
  };
}

function applyReadOnly() {
  if (!readOnly) return;
  elements.readonlyBanner.hidden = false;
  elements.workspace.inert = true;
  elements.workspace.classList.add('is-readonly');
  elements.create.disabled = true;
  elements.undo.disabled = true;
  elements.redo.disabled = true;
  elements.connection.textContent = 'Csak olvasható';
  elements.connection.dataset.state = 'readonly';
}

function consumeImportNotice() {
  let notice = null;
  try {
    const raw = sessionStorage.getItem(IMPORT_NOTICE_KEY);
    if (raw) {
      sessionStorage.removeItem(IMPORT_NOTICE_KEY);
      notice = JSON.parse(raw);
    }
  } catch {
    notice = null;
  }
  if (notice && notice.projectId === project.id) {
    showCompatibility(ctx, { project, compatibility: notice.compatibility });
  }
}

function bindStore() {
  unsubscribeStore?.();
  unsubscribeStore = store.subscribe((_state, reason, detail) => {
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
      if (reason === 'connection' && !storageError && persistError && store.connectionState() === 'saved') {
        persistError = '';
      }
      updateChrome();
    }
  });
}

async function run(task) {
  try {
    await task();
  } catch (error) {
    toast(error instanceof Error ? error.message : String(error), 'err');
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
    if (readOnly) return;
    event.preventDefault();
    run(() => (event.shiftKey ? store.redo() : store.undo()));
  });

  window.addEventListener('hashchange', () => {
    if (!state?.scope) return;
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
    if (!store?.hasUnsaved()) return;
    event.preventDefault();
    event.returnValue = '';
  });
  elements.view.addEventListener('pointerdown', () => gate.pointer(true), true);
  window.addEventListener('pointerup', () => gate.pointer(false));
  window.addEventListener('pointercancel', () => gate.pointer(false));
  window.addEventListener('pagehide', () => projectLock?.release?.());
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && projectLock) location.reload();
  });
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

function wireCommon() {
  installPickCell(ctx);
  if (browserMode) {
    elements.chat.hidden = true;
    elements.chat.style.display = 'none';
    elements.chat.setAttribute('aria-hidden', 'true');
    elements.projectButton.hidden = false;
    refreshProjectMenu();
  } else {
    chat = createChatPanel(ctx);
    elements.projectButton.hidden = true;
  }
  bindStore();
  bindListeners();
  installHelpShell({ ctx, navigate });
}

async function initBrowser() {
  document.body.classList.remove('is-welcome');
  projects = await safeListProjects();
  const wanted = new URLSearchParams(location.search).get('project') ?? storedActiveProject();
  project = projects.find((item) => item.id === wanted) ?? projects[0] ?? null;
  if (!project) {
    showWelcome(projects);
    return;
  }
  setActiveProject(project.id);
  projectLock = await acquireProjectLock(project.id);
  readOnly = !projectLock.acquired;
  transport = browserTransportFor(project.id);
  packStore = globalThis.indexedDB ? createPackStore({ indexedDB: globalThis.indexedDB }) : createMemoryPackStore();
  store = createStore({ transport });
  state = store.state;
  buildBrowserContext();
  wireCommon();
  await start();
  await requestPersistentStorage();
  applyReadOnly();
  consumeImportNotice();
}

async function initServer() {
  document.body.classList.remove('is-welcome');
  transport = createTransport({ clientId: crypto.randomUUID() });
  store = createStore({ transport });
  state = store.state;
  ctx = { store, navigate, toast, sheet };
  wireCommon();
  await start();
}

async function detectBrowserMode() {
  const mode = new URLSearchParams(location.search).get('mode');
  if (mode === 'browser') return true;
  if (mode === 'server') return false;
  if (location.pathname.includes('/missions/editor')) return false;
  return staticConfig?.available === true;
}

const errorCollector = createEditorErrorCollector(window, window.console);

function installBugReport() {
  installEditorBugReport({
    get store() {
      return store;
    },
    view: () => viewId,
    button: elements.bugReport,
    errorCollector,
    staticInfo: staticConfig,
    bugReportUrl: editorBugReportUrl(staticConfig)
  });
}

async function init() {
  staticConfig = await loadStaticConfig().catch(() => ({ available: false, communityHubUrl: null }));
  installBugReport();
  browserMode = await detectBrowserMode();
  if (!browserMode) {
    await initServer();
    return;
  }
  projectStore = globalThis.indexedDB
    ? createIdbStore({ indexedDB: globalThis.indexedDB })
    : createMemoryProjectStore();
  if (!globalThis.indexedDB) {
    storageError = 'Az IndexedDB nem érhető el (privát mód?). A módosítások nem maradnak meg a böngésző bezárása után.';
  }
  await initBrowser();
}

init();
