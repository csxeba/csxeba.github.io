export const PACK_DB_NAME = "magus-community-packs";
export const PACK_DB_VERSION = 1;
export const PREVIEW_PREFIX = "preview:";

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB hiba"));
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("IndexedDB hiba"));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("Az IndexedDB tranzakció megszakadt."));
  });
}

function openDatabase(factory) {
  return new Promise((resolve, reject) => {
    const request = factory.open(PACK_DB_NAME, PACK_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("packs")) {
        db.createObjectStore("packs", { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("A közösségi csomagtár nem nyitható meg."));
  });
}

export function installedKey(packType, id) {
  return `${packType === "campaign_pack" ? "pack" : "campaign"}:${id}`;
}

export function previewKey(projectId) {
  return `${PREVIEW_PREFIX}${projectId}`;
}

export function createPackStore({ indexedDB } = {}) {
  const factory = indexedDB ?? globalThis.indexedDB;
  if (!factory) throw new Error("Az IndexedDB nem érhető el.");
  let dbPromise = null;

  function database() {
    if (dbPromise === null) dbPromise = openDatabase(factory);
    return dbPromise;
  }

  async function list() {
    const db = await database();
    const tx = db.transaction("packs", "readonly");
    const records = await requestResult(tx.objectStore("packs").getAll());
    return records ?? [];
  }

  async function get(key) {
    const db = await database();
    const tx = db.transaction("packs", "readonly");
    const record = await requestResult(tx.objectStore("packs").get(key));
    return record ?? null;
  }

  async function put(record) {
    if (!record || typeof record.key !== "string" || record.key === "") {
      throw new Error("A csomag kulcsa kötelező.");
    }
    const db = await database();
    const tx = db.transaction("packs", "readwrite");
    tx.objectStore("packs").put({ ...record });
    await transactionDone(tx);
    return { ...record };
  }

  async function remove(key) {
    const db = await database();
    const tx = db.transaction("packs", "readwrite");
    tx.objectStore("packs").delete(key);
    await transactionDone(tx);
  }

  async function close() {
    if (dbPromise === null) return;
    const db = await dbPromise;
    dbPromise = null;
    if (typeof db.close === "function") db.close();
  }

  return { list, get, put, remove, close };
}

export function createMemoryPackStore() {
  const records = new Map();
  return {
    async list() {
      return [...records.values()].map((record) => ({ ...record }));
    },
    async get(key) {
      const record = records.get(key);
      return record ? { ...record } : null;
    },
    async put(record) {
      if (!record || typeof record.key !== "string" || record.key === "") {
        throw new Error("A csomag kulcsa kötelező.");
      }
      records.set(record.key, { ...record });
      return { ...record };
    },
    async remove(key) {
      records.delete(key);
    },
    async close() {},
  };
}
