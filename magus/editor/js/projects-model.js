import { slugify } from './scopes.js';

export const PERSIST_ASKED_KEY = 'magus-editor-persist-asked';
export const ACTIVE_PROJECT_KEY = 'magus-editor-project';

export const WELCOME_CARDS = [
  {
    id: 'first',
    title: 'Első kaland (gyorstalpalóval)',
    description: 'Egy kész kétküldetéses kampány, amit lépésről lépésre végigvihetsz.'
  },
  {
    id: 'blank',
    title: 'Üres kampány',
    description: 'Üres vászon egy saját kampányhoz és az első küldetéséhez.'
  },
  {
    id: 'import',
    title: '.maguspack importálása',
    description: 'Korábban exportált vagy mástól kapott kampánycsomag betöltése.'
  }
];

export const STARTER_CAMPAIGNS = {
  first: { id: 'elso-kaland', title: 'Első kaland', template: 'ket-kuldetes' },
  blank: { id: 'sajat-kampany', title: 'Saját kampány', template: 'ures' }
};

export function uniqueId(taken, base) {
  const fallback = slugify(String(base ?? '')) || 'projekt';
  const used = new Set(
    (taken ?? []).map((item) => (typeof item === 'string' ? item : item?.id)).filter(Boolean)
  );
  if (!used.has(fallback)) return fallback;
  for (let n = 2; ; n += 1) {
    const candidate = `${fallback}-${n}`;
    if (!used.has(candidate)) return candidate;
  }
}

export function starterProject(existing, kind, now = Date.now()) {
  const config = STARTER_CAMPAIGNS[kind];
  if (!config) throw new Error(`Ismeretlen kezdő projekt: ${kind}`);
  const id = uniqueId(existing, kind === 'first' ? 'elso-kaland' : 'sajat-kampany');
  return {
    project: {
      id,
      title: config.title,
      updatedAt: now,
      formatVersion: '1.0',
      manifest: {}
    },
    campaign: { id: id === config.id ? config.id : id, title: config.title, template: config.template }
  };
}

export function importedProject(existing, manifest, compatibility, now = Date.now()) {
  const base = manifest?.id || 'importalt-kampany';
  const id = uniqueId(existing, base);
  return {
    id,
    title: manifest?.title || base,
    updatedAt: now,
    formatVersion: manifest?.formatVersion || '1.0',
    manifest: manifest ?? {},
    compatibility: compatibility ?? { status: 'ok', message: null }
  };
}

export function compatibilityState(compatibility) {
  const status = compatibility?.status ?? 'ok';
  if (status === 'incompatible') return { tone: 'err', label: 'Nem kompatibilis', message: compatibility?.message ?? '' };
  if (status === 'warning') return { tone: 'warn', label: 'Figyelmeztetés', message: compatibility?.message ?? '' };
  return { tone: 'ok', label: 'Kompatibilis', message: compatibility?.message ?? '' };
}

export async function requestPersistentStorage({
  navigatorStorage = globalThis.navigator?.storage,
  storage = globalThis.localStorage
} = {}) {
  try {
    if (storage?.getItem(PERSIST_ASKED_KEY) === '1') return false;
    storage?.setItem(PERSIST_ASKED_KEY, '1');
  } catch {
    return false;
  }
  if (!navigatorStorage || typeof navigatorStorage.persist !== 'function') return false;
  try {
    if (typeof navigatorStorage.persisted === 'function' && await navigatorStorage.persisted()) {
      return true;
    }
    return Boolean(await navigatorStorage.persist());
  } catch {
    return false;
  }
}
