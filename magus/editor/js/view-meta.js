const ALL = ['mission', 'campaign', 'characters'];

export const VIEW_META = [
  { id: 'campaign', label: 'Kampány', icon: '✦', scopes: ['campaign'] },
  { id: 'graph', label: 'Gráf és adatok', icon: '◈', scopes: ['mission'] },
  { id: 'story', label: 'Történet', icon: '☰', scopes: ['mission', 'campaign'] },
  { id: 'map', label: 'Pályák', icon: '▦', scopes: ['mission'] },
  { id: 'dialogues', label: 'Párbeszédek', icon: '❝', scopes: ['mission'] },
  { id: 'items', label: 'Fegyverek és tárgyak', icon: '⚱', scopes: ['mission'] },
  { id: 'characters', label: 'Karakterek', icon: '⚔', scopes: ['mission', 'campaign', 'characters'] },
  { id: 'props', label: 'Propok', icon: '▣', scopes: ['mission'] },
  { id: 'issues', label: 'Hibák', icon: '✓', scopes: ALL },
  { id: 'verifier', label: 'Verifikáló', icon: '▶', scopes: ['mission', 'campaign'] },
  { id: 'history', label: 'Előzmények', icon: '↺', scopes: ALL },
  { id: 'json', label: 'Nyers JSON', icon: '{ }', scopes: ALL },
  { id: 'manual', label: 'Kézikönyv', icon: '?', scopes: ALL, hidden: true }
];

export function viewsFor(kind) {
  return VIEW_META.filter((view) => view.scopes.includes(kind));
}

export function railViewsFor(kind) {
  return viewsFor(kind).filter((view) => view.hidden !== true);
}

export function viewFor(kind, wanted) {
  const available = viewsFor(kind);
  if (available.some((view) => view.id === wanted)) return wanted;
  return available[0].id;
}
