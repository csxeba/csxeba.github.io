export const DB_NAME = 'magus-editor-db';
export const DB_VERSION = 1;

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB hiba'));
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB hiba'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Az IndexedDB tranzakció megszakadt.'));
  });
}

function openDatabase(factory) {
  return new Promise((resolve, reject) => {
    const request = factory.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('projects')) {
        db.createObjectStore('projects', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('files')) {
        const files = db.createObjectStore('files', { keyPath: 'key' });
        files.createIndex('byProject', 'projectId', { unique: false });
      }
      if (!db.objectStoreNames.contains('assets')) {
        const assets = db.createObjectStore('assets', { keyPath: 'key' });
        assets.createIndex('byProject', 'projectId', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Az IndexedDB nem nyitható meg.'));
  });
}

function sortProjects(items) {
  return [...items].sort(
    (a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0) || String(a.id).localeCompare(String(b.id)),
  );
}

function sortAssets(items) {
  return [...items].sort((a, b) => String(a.path).localeCompare(String(b.path)));
}

function fileRecord(projectId, docId, content, updatedAt) {
  return { key: `${projectId}/${docId}`, projectId, docId, content, updatedAt };
}

function assetRecord(projectId, asset) {
  const record = {
    key: `${projectId}/${asset.path}`,
    projectId,
    path: asset.path,
    mime: asset.mime ?? '',
    bytes: asset.bytes ?? 0,
    license: asset.license ?? '',
    author: asset.author ?? '',
  };
  if (asset.campaign !== undefined) record.campaign = asset.campaign;
  if (asset.source !== undefined) record.source = asset.source;
  if (asset.data !== undefined) record.data = asset.data;
  if (asset.declared !== undefined) record.declared = asset.declared;
  return record;
}

function validateChanges(changedFiles) {
  const entries = Object.entries(changedFiles ?? {});
  for (const [docId, content] of entries) {
    if (content !== null && typeof content !== 'string') {
      throw new Error(`A(z) ${docId} tartalma szöveg vagy null kell legyen.`);
    }
  }
  return entries;
}

export function createIdbStore({ indexedDB } = {}) {
  const factory = indexedDB ?? globalThis.indexedDB;
  if (!factory) throw new Error('Az IndexedDB nem érhető el.');
  let dbPromise = null;

  function database() {
    if (dbPromise === null) dbPromise = openDatabase(factory);
    return dbPromise;
  }

  async function listProjects() {
    const db = await database();
    const tx = db.transaction('projects', 'readonly');
    const records = await requestResult(tx.objectStore('projects').getAll());
    return sortProjects(records ?? []);
  }

  async function getProject(id) {
    const db = await database();
    const tx = db.transaction('projects', 'readonly');
    const record = await requestResult(tx.objectStore('projects').get(id));
    return record ?? null;
  }

  async function saveProject(project) {
    if (!project || typeof project.id !== 'string' || project.id === '') {
      throw new Error('A projekt azonosítója kötelező.');
    }
    const record = { ...project };
    const db = await database();
    const tx = db.transaction('projects', 'readwrite');
    tx.objectStore('projects').put(record);
    await transactionDone(tx);
    return record;
  }

  async function deleteProject(id) {
    const db = await database();
    const tx = db.transaction(['projects', 'files', 'assets'], 'readwrite');
    tx.objectStore('projects').delete(id);
    for (const name of ['files', 'assets']) {
      const store = tx.objectStore(name);
      const request = store.index('byProject').getAll(id);
      request.onsuccess = () => {
        for (const record of request.result ?? []) {
          store.delete(record.key);
        }
      };
    }
    await transactionDone(tx);
  }

  async function loadProjectFiles(projectId) {
    const db = await database();
    const tx = db.transaction('files', 'readonly');
    const records = await requestResult(tx.objectStore('files').index('byProject').getAll(projectId));
    const files = {};
    for (const record of [...(records ?? [])].sort((a, b) => String(a.docId).localeCompare(String(b.docId)))) {
      files[record.docId] = record.content;
    }
    return files;
  }

  async function applyFileChanges(projectId, changedFiles) {
    const entries = validateChanges(changedFiles);
    if (entries.length === 0) return;
    const db = await database();
    const tx = db.transaction('files', 'readwrite');
    const store = tx.objectStore('files');
    const updatedAt = Date.now();
    for (const [docId, content] of entries) {
      const key = `${projectId}/${docId}`;
      if (content === null) store.delete(key);
      else store.put(fileRecord(projectId, docId, content, updatedAt));
    }
    await transactionDone(tx);
  }

  async function applyProjectImport(project, files, assets) {
    if (!project || typeof project.id !== 'string' || project.id === '') {
      throw new Error('A projekt azonosítója kötelező.');
    }
    const entries = validateChanges(files);
    const record = { ...project };
    const db = await database();
    const tx = db.transaction(['projects', 'files', 'assets'], 'readwrite');
    tx.objectStore('projects').put(record);
    const fileStore = tx.objectStore('files');
    const assetStore = tx.objectStore('assets');
    const updatedAt = Date.now();
    for (const [docId, content] of entries) {
      const key = `${project.id}/${docId}`;
      if (content === null) fileStore.delete(key);
      else fileStore.put(fileRecord(project.id, docId, content, updatedAt));
    }
    for (const asset of assets ?? []) {
      assetStore.put(assetRecord(project.id, asset));
    }
    await transactionDone(tx);
    return record;
  }

  async function saveAsset(projectId, asset) {
    if (!asset || typeof asset.path !== 'string' || asset.path === '') {
      throw new Error('Az asset útvonala kötelező.');
    }
    const record = assetRecord(projectId, asset);
    const db = await database();
    const tx = db.transaction('assets', 'readwrite');
    tx.objectStore('assets').put(record);
    await transactionDone(tx);
    return record;
  }

  async function listAssets(projectId) {
    const db = await database();
    const tx = db.transaction('assets', 'readonly');
    const records = await requestResult(tx.objectStore('assets').index('byProject').getAll(projectId));
    return sortAssets(records ?? []);
  }

  async function close() {
    if (dbPromise === null) return;
    const db = await dbPromise;
    dbPromise = null;
    if (typeof db.close === 'function') db.close();
  }

  return {
    listProjects,
    getProject,
    saveProject,
    deleteProject,
    loadProjectFiles,
    applyFileChanges,
    applyProjectImport,
    saveAsset,
    listAssets,
    close,
  };
}

export function createMemoryProjectStore() {
  const projects = new Map();
  const files = new Map();
  const assets = new Map();
  const copy = (value) => ({ ...value });

  return {
    async listProjects() {
      return sortProjects([...projects.values()].map(copy));
    },
    async getProject(id) {
      const record = projects.get(id);
      return record ? copy(record) : null;
    },
    async saveProject(project) {
      if (!project || typeof project.id !== 'string' || project.id === '') {
        throw new Error('A projekt azonosítója kötelező.');
      }
      const record = copy(project);
      projects.set(record.id, record);
      return copy(record);
    },
    async deleteProject(id) {
      projects.delete(id);
      for (const [key, record] of files) {
        if (record.projectId === id) files.delete(key);
      }
      for (const [key, record] of assets) {
        if (record.projectId === id) assets.delete(key);
      }
    },
    async loadProjectFiles(projectId) {
      const result = {};
      const records = [...files.values()]
        .filter((record) => record.projectId === projectId)
        .sort((a, b) => String(a.docId).localeCompare(String(b.docId)));
      for (const record of records) result[record.docId] = record.content;
      return result;
    },
    async applyFileChanges(projectId, changedFiles) {
      const entries = validateChanges(changedFiles);
      const updatedAt = Date.now();
      for (const [docId, content] of entries) {
        const key = `${projectId}/${docId}`;
        if (content === null) files.delete(key);
        else files.set(key, fileRecord(projectId, docId, content, updatedAt));
      }
    },
    async applyProjectImport(project, changedFiles, assetList) {
      if (!project || typeof project.id !== 'string' || project.id === '') {
        throw new Error('A projekt azonosítója kötelező.');
      }
      const entries = validateChanges(changedFiles);
      const record = copy(project);
      projects.set(record.id, record);
      const updatedAt = Date.now();
      for (const [docId, content] of entries) {
        const key = `${record.id}/${docId}`;
        if (content === null) files.delete(key);
        else files.set(key, fileRecord(record.id, docId, content, updatedAt));
      }
      for (const asset of assetList ?? []) {
        const saved = assetRecord(record.id, asset);
        assets.set(saved.key, saved);
      }
      return copy(record);
    },
    async saveAsset(projectId, asset) {
      if (!asset || typeof asset.path !== 'string' || asset.path === '') {
        throw new Error('Az asset útvonala kötelező.');
      }
      const record = assetRecord(projectId, asset);
      assets.set(record.key, record);
      return copy(record);
    },
    async listAssets(projectId) {
      return sortAssets(
        [...assets.values()].filter((record) => record.projectId === projectId).map(copy),
      );
    },
  };
}
