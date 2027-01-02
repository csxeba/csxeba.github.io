export const TILES = {
  '#': { label: 'Fal', legend: 'wall', color: '#4b566c', walkable: false, opaque: true, brush: true },
  '.': { label: 'Padló', legend: 'floor_tile', color: '#1a212e', walkable: true, opaque: false, brush: true },
  t: { label: 'Asztal', legend: 'table', color: '#4a3726', walkable: false, opaque: false, brush: true },
  b: { label: 'Hordó', legend: 'barrel', color: '#5a3c22', walkable: false, opaque: false, brush: true },
  c: { label: 'Ládák', legend: 'crates', color: '#6a5332', walkable: false, opaque: false, brush: true },
  a: { label: 'Ágy', legend: 'bed', color: '#3b2f4d', walkable: false, opaque: false, brush: true },
  g: { label: 'Rács', legend: 'cell_bars', color: '#596984', walkable: false, opaque: false, brush: true },
  m: { label: 'Pártázat', legend: 'battlement', color: '#7c8791', walkable: false, opaque: false, brush: true },
  d: { label: 'Ajtó', legend: 'door', color: '#6b4b24', walkable: false, opaque: true },
  o: { label: 'Nyitott ajtó', legend: 'door_open', color: '#4d3b24', walkable: true, opaque: false },
  s: { label: 'Titkos fal', legend: 'secret_wall', color: '#243e40', walkable: false, opaque: true },
  r: { label: 'Padlórács', legend: 'floor_grate', color: '#3f4f66', walkable: true, opaque: false },
  p: { label: 'Nyitott rács', legend: 'floor_grate_open', color: '#10141c', walkable: false, opaque: false }
};

export const BRUSHES = Object.entries(TILES).filter(([, t]) => t.brush).map(([ch]) => ch);

export const sizeOf = (scene) => ({ width: scene.map?.[0]?.length ?? 0, height: scene.map?.length ?? 0 });

export function inside(scene, x, y) {
  const { width, height } = sizeOf(scene);
  return x >= 0 && y >= 0 && x < width && y < height;
}

export const tileAt = (scene, x, y) => (inside(scene, x, y) ? scene.map[y][x] : null);

export function setTile(scene, x, y, ch) {
  if (!inside(scene, x, y)) return false;
  const row = scene.map[y];
  if (row[x] === ch) return false;
  scene.map[y] = row.slice(0, x) + ch + row.slice(x + 1);
  scene.tile_legend ??= {};
  if (!scene.tile_legend[ch] && TILES[ch]) scene.tile_legend[ch] = TILES[ch].legend;
  return true;
}

export function resizeRows(rows, width, height, fill = '#') {
  return Array.from({ length: height }, (_, y) => (rows[y] ?? '').slice(0, width).padEnd(width, fill));
}
