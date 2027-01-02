import { reportCrash } from '../../src/feedback/crash.js';
import { TransportError } from './transport.js';
import { createMemoryProjectStore } from './idb-store.js';

function parseDocContent(docId, content) {
  if (content === null) return null;
  if (docId.endsWith('.md')) return content;
  try {
    return JSON.parse(content);
  } catch {
    return content;
  }
}

function toTransportError(error) {
  if (error instanceof TransportError) return error;
  if (error && typeof error === 'object') {
    const message =
      typeof error.message === 'string' && error.message !== ''
        ? error.message
        : 'Ismeretlen hiba a szerkesztőmotorban.';
    const status = Number.isInteger(error.status) ? error.status : 500;
    return new TransportError(message, status, error.body ?? null);
  }
  return new TransportError(String(error ?? 'Ismeretlen hiba a szerkesztőmotorban.'), 500);
}

export function createBrowserTransport({
  clientId = '',
  projectStore = createMemoryProjectStore(),
  workerFactory = () => new Worker(new URL('./editor-worker.js', import.meta.url), { type: 'module' }),
  projectId = null,
  pyodideUrl = null,
  indexURL = null,
  bundleUrl = null,
  packageBaseUrl = null,
  onProgress = null,
  onPersistError = null
} = {}) {
  let worker = null;
  let currentProjectId = projectId;
  let hydratedProjectId = null;
  let hydration = null;
  let nextId = 1;
  let messageHandler = null;
  const queued = [];
  const pending = new Map();

  function emit(message) {
    if (messageHandler) messageHandler(message);
    else queued.push(message);
  }

  function rejectAll(error) {
    for (const entry of pending.values()) entry.reject(error);
    pending.clear();
  }

  function handleMessage(raw) {
    const data = raw && typeof raw === 'object' && 'data' in raw ? raw.data : raw;
    if (data === null || typeof data !== 'object') return;
    if (data.op === 'progress') {
      if (typeof onProgress === 'function') onProgress(data.percent, data.stage);
      return;
    }
    if (data.op === 'fatal') {
      reportCrash(data.message ?? 'A szerkesztőmotor leállt.');
      rejectAll(new TransportError(data.message ?? 'A szerkesztőmotor nem érhető el.', 0));
      emit({ type: 'close' });
      return;
    }
    if (data.id === undefined || data.id === null) return;
    const entry = pending.get(data.id);
    if (!entry) return;
    pending.delete(data.id);
    if (data.ok) entry.resolve(data.result);
    else {
      const error = toTransportError(data.error);
      if (error.status >= 500) reportCrash(error.message);
      entry.reject(error);
    }
  }

  function ensureWorker() {
    if (worker !== null) return worker;
    worker = workerFactory();
    if (typeof worker.addEventListener === 'function') {
      worker.addEventListener('message', handleMessage);
    } else {
      worker.onmessage = handleMessage;
    }
    const config = {};
    if (pyodideUrl !== null) config.pyodideUrl = pyodideUrl;
    if (indexURL !== null) config.indexURL = indexURL;
    if (bundleUrl !== null) config.bundleUrl = bundleUrl;
    if (packageBaseUrl !== null) config.packageBaseUrl = packageBaseUrl;
    if (Object.keys(config).length > 0) {
      worker.postMessage({ op: 'configure', config });
    }
    return worker;
  }

  function sendRpc(method, params = []) {
    const active = ensureWorker();
    const id = nextId;
    nextId += 1;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      try {
        active.postMessage({ id, method, params });
      } catch (error) {
        pending.delete(id);
        reject(new TransportError(error instanceof Error ? error.message : String(error), 0));
      }
    });
  }

  async function resolveProjectId() {
    if (typeof currentProjectId === 'string' && currentProjectId !== '') {
      return currentProjectId;
    }
    if (typeof projectStore?.listProjects === 'function') {
      const projects = await projectStore.listProjects();
      if (projects.length > 0) {
        currentProjectId = projects[0].id;
        return currentProjectId;
      }
    }
    currentProjectId = 'default';
    if (typeof projectStore?.saveProject === 'function') {
      await projectStore.saveProject({
        id: currentProjectId,
        title: 'Saját kampány',
        updatedAt: Date.now(),
        formatVersion: '1.0',
        manifest: {}
      });
    }
    return currentProjectId;
  }

  async function ensureHydrated(force = false) {
    ensureWorker();
    const targetId = await resolveProjectId();
    if (!force && hydratedProjectId === targetId) return;
    if (!force && hydration !== null && hydration.projectId === targetId) {
      return hydration.promise;
    }
    const promise = (async () => {
      const loaded =
        typeof projectStore?.loadProjectFiles === 'function'
          ? await projectStore.loadProjectFiles(targetId)
          : {};
      const files = loaded && typeof loaded === 'object' ? loaded : {};
      if (Object.keys(files).length > 0 || force || hydratedProjectId !== null) {
        await sendRpc('hydrate', [JSON.stringify(files)]);
      }
      hydratedProjectId = targetId;
    })();
    hydration = { projectId: targetId, promise };
    try {
      await promise;
    } finally {
      if (hydration !== null && hydration.promise === promise) hydration = null;
    }
  }

  async function call(method, params = []) {
    await ensureHydrated();
    return sendRpc(method, params);
  }

  async function persistChanges(changedFiles) {
    if (!changedFiles || typeof changedFiles !== 'object') return;
    if (Object.keys(changedFiles).length === 0) return;
    if (typeof projectStore?.applyFileChanges !== 'function') return;
    try {
      await projectStore.applyFileChanges(await resolveProjectId(), changedFiles);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'IndexedDB hiba';
      if (typeof onPersistError === 'function') onPersistError(message);
      throw error;
    }
  }

  function notifyTransaction(result, label, changedFiles) {
    if (!result || !Number.isInteger(result.revision)) return;
    if (!changedFiles || typeof changedFiles !== 'object') return;
    const entries = Object.entries(changedFiles);
    if (entries.length === 0) return;
    const docs = {};
    for (const [docId, content] of entries) docs[docId] = parseDocContent(docId, content);
    emit({
      type: 'transaction',
      revision: result.revision,
      group: result.group,
      author: 'ember',
      client: clientId,
      label,
      docs
    });
  }

  async function commit(body) {
    const payload = { ...(body ?? {}), client: clientId };
    const result = await call('commit', [JSON.stringify(payload)]);
    await persistChanges(result?.changed_files);
    const label =
      typeof payload.label === 'string' && payload.label !== '' ? payload.label : 'Módosítás';
    notifyTransaction(result, label, result?.changed_files);
    return { revision: result?.revision, group: result?.group };
  }

  async function undo(group) {
    const result = await call('undo', [group ?? null]);
    await persistChanges(result?.changed_files);
    notifyTransaction(result, 'Visszavonás', result?.changed_files);
    return { revision: result?.revision, group: result?.group };
  }

  async function redo() {
    const result = await call('redo', []);
    await persistChanges(result?.changed_files);
    notifyTransaction(result, 'Újra', result?.changed_files);
    return { revision: result?.revision, group: result?.group };
  }

  async function tool(name, args) {
    const response = await call('tool', [name, JSON.stringify(args ?? {})]);
    await persistChanges(response?.changed_files);
    notifyTransaction(response?.result, `Eszköz: ${name}`, response?.changed_files);
    return { result: response?.result };
  }

  async function openProject(id) {
    if (typeof id !== 'string' || id === '') throw new Error('A projekt azonosítója kötelező.');
    currentProjectId = id;
    hydratedProjectId = null;
    hydration = null;
    await ensureHydrated(true);
    return id;
  }

  async function createProject(project) {
    if (typeof projectStore?.saveProject !== 'function') {
      throw new Error('A projekt tár nem támogatja a mentést.');
    }
    const saved = await projectStore.saveProject(project);
    return saved ?? project;
  }

  async function deleteProject(id) {
    if (typeof projectStore?.deleteProject !== 'function') {
      throw new Error('A projekt tár nem támogatja a törlést.');
    }
    await projectStore.deleteProject(id);
    if (currentProjectId === id) {
      currentProjectId = null;
      hydratedProjectId = null;
      hydration = null;
    }
  }

  async function listProjects() {
    if (typeof projectStore?.listProjects !== 'function') return [];
    return projectStore.listProjects();
  }

  function connect(onMessage) {
    messageHandler = onMessage;
    ensureWorker();
    if (typeof onMessage !== 'function') return;
    queueMicrotask(() => {
      if (messageHandler !== onMessage) return;
      onMessage({ type: 'open' });
      while (queued.length > 0 && messageHandler === onMessage) {
        onMessage(queued.shift());
      }
    });
  }

  function send(_message) {}

  return {
    clientId,
    mode: 'browser',
    get projectId() {
      return currentProjectId;
    },
    docs: () => call('docs', []),
    commit,
    undo,
    redo,
    history: () => call('history', []),
    reference: () => call('reference', []),
    issues: (scope) => call('issues', [scope]),
    flow: (scope) => call('flow', [scope]),
    refs: (scope, kind, id) => call('refs', [scope ?? null, kind, id]),
    tool,
    importPackage: (encoded) => call('import_package', [encoded]),
    exportPackage: (body) => call('export_package', [JSON.stringify(body ?? {})]),
    previewOptions: (scope, node) => call('preview_options', [scope, node]),
    connect,
    send,
    openProject,
    switchProject: openProject,
    createProject,
    deleteProject,
    listProjects
  };
}
