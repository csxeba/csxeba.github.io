export const STORAGE_KEY = 'magus-editor-location';

export function parseHash(hash) {
  const params = new URLSearchParams(String(hash ?? '').replace(/^#/, ''));
  return { scope: params.get('scope'), view: params.get('view') };
}

export function formatHash({ scope, view }) {
  const params = new URLSearchParams();
  if (scope) params.set('scope', scope);
  if (view) params.set('view', view);
  return `#${params.toString().replaceAll('%2F', '/')}`;
}

export function resolveLocation({ hash, stored, scopes }) {
  const fromHash = parseHash(hash);
  let fromStore = { scope: null, view: null };
  try {
    fromStore = JSON.parse(stored) ?? fromStore;
  } catch {
    fromStore = { scope: null, view: null };
  }
  const scope = [fromHash.scope, fromStore.scope].find((s) => s && scopes.includes(s)) ?? scopes[0] ?? null;
  const view = fromHash.view ?? (scope === fromStore.scope ? fromStore.view : null) ?? null;
  return { scope, view };
}
