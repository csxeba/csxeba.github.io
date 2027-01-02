import { cellToWorld } from "./camera-model.js";

export const WALL_HEIGHT = 1;
export const DOOR_SWING_MS = 650;
export const DOOR_FRAME_HEIGHT = 1.2;
export const DOOR_POST_WIDTH = 0.07;
export const DOOR_LEAF_WIDTH = 1 - 2 * DOOR_POST_WIDTH;
export const DOOR_LEAF_HEIGHT = DOOR_FRAME_HEIGHT - DOOR_POST_WIDTH;
export const WALL_THICKNESS = 0.8;

const TILE_KINDS = {
  "#": "wall",
  g: "cell_bars",
  m: "battlement",
  r: "floor_grate",
  p: "floor_grate_open",
  t: "table",
  b: "barrel",
  d: "door",
  o: "door_open",
  a: "bed",
  s: "secret_wall",
};

const WALL_LIKE = new Set(["#", "d", "o", "s", "g", "m"]);

function clamped(tween) {
  return Math.max(0, Math.min(1, tween));
}

function copyCell(cell) {
  return [cell[0], cell[1]];
}

export function isKnownCharacter(appearance, manifest) {
  const model = appearance?.model;
  return typeof model === "string" && Object.hasOwn(manifest.characters, model);
}

export function characterKey(appearance, manifest) {
  return isKnownCharacter(appearance, manifest) ? appearance.model : manifest.defaultCharacter;
}

export function floorKind(scene) {
  if (scene?.tile_legend?.["."] === "floor_wood") {
    return "floor_wood";
  }
  return typeof scene?.id === "string" && scene.id.startsWith("02b-") ? "floor_wood" : "floor";
}

export function boardTiles(scene) {
  const tiles = [];
  for (let y = 0; y < scene.height; y += 1) {
    for (let x = 0; x < scene.width; x += 1) {
      const character = scene.rows?.[y]?.[x] ?? ".";
      tiles.push({ x, y, kind: TILE_KINDS[character] ?? floorKind(scene) });
    }
  }
  return tiles;
}

function wallLike(scene, x, y) {
  return WALL_LIKE.has(scene.rows?.[y]?.[x]);
}

export function enclosedWall(scene, x, y) {
  return (
    wallLike(scene, x - 1, y) &&
    wallLike(scene, x + 1, y) &&
    wallLike(scene, x, y - 1) &&
    wallLike(scene, x, y + 1)
  );
}

export function doorYaw(scene, x, y) {
  const across = wallLike(scene, x - 1, y) || wallLike(scene, x + 1, y);
  const along = wallLike(scene, x, y - 1) || wallLike(scene, x, y + 1);
  return along && !across ? Math.PI / 2 : 0;
}

function wallSpan(before, after) {
  const half = WALL_THICKNESS / 2;
  const from = before ? -0.5 : -half;
  const to = after ? 0.5 : half;
  return { offset: (from + to) / 2, length: to - from };
}

export function wallSegments(scene, x, y) {
  const west = wallLike(scene, x - 1, y);
  const east = wallLike(scene, x + 1, y);
  const north = wallLike(scene, x, y - 1);
  const south = wallLike(scene, x, y + 1);
  const segments = [];
  if (west || east) {
    segments.push({ yaw: 0, ...wallSpan(west, east) });
  }
  if (north || south) {
    segments.push({ yaw: Math.PI / 2, ...wallSpan(north, south) });
  }
  if (segments.length === 0) {
    segments.push({ yaw: 0, offset: 0, length: WALL_THICKNESS });
  }
  return segments;
}

function isDoor(scene, x, y) {
  const character = scene.rows?.[y]?.[x];
  return character === "d" || character === "o";
}

export function doorLeafMirrored(scene, x, y) {
  const horizontal = doorYaw(scene, x, y) === 0;
  return horizontal ? isDoor(scene, x - 1, y) : isDoor(scene, x, y + 1);
}

export function doorHeight(kind) {
  return kind === "door" || kind === "door_open" ? WALL_HEIGHT : 0;
}

function roomSide(scene, x, y) {
  const row = scene?.rows?.[y];
  if (typeof row !== "string" || !Number.isInteger(x) || x < 0 || x >= row.length) {
    return false;
  }
  const character = row[x];
  return character !== "#" && character !== "t" && character !== "b" && character !== "s" && character !== "m";
}

export function doorOpenYaw(scene, x, y) {
  const yaw = doorYaw(scene, x, y);
  const horizontal = yaw === 0;
  const plus = roomSide(scene, horizontal ? x : x + 1, horizontal ? y + 1 : y);
  const minus = roomSide(scene, horizontal ? x : x - 1, horizontal ? y - 1 : y);
  return yaw + (plus && !minus ? -Math.PI / 2 : Math.PI / 2);
}

export function doorSwingYaw(fromYaw, toYaw, tween) {
  const progress = clamped(tween);
  const eased = 1 - (1 - progress) * (1 - progress) * (1 - progress);
  return fromYaw + (toYaw - fromYaw) * eased;
}

function validCell(cell) {
  return (
    Array.isArray(cell) &&
    cell.length === 2 &&
    Number.isInteger(cell[0]) &&
    Number.isInteger(cell[1])
  );
}

export function doorCellsForEvent(event, doors) {
  if (event === null || event === undefined) {
    return [];
  }
  const list = Array.isArray(doors) ? doors : [];
  if (event.type === "door_open" || event.type === "door") {
    const doorId = event.data?.door;
    const door = list.find((entry) => entry?.id === doorId);
    const cells = Array.isArray(door?.cells) ? door.cells.filter(validCell) : [];
    return cells.map(copyCell);
  }
  if (event.type === "interact" && event.data?.kind === "door") {
    return validCell(event.data.pos) ? [copyCell(event.data.pos)] : [];
  }
  return [];
}

export function exitMarkers(scene, activeExits) {
  const active = new Set(Array.isArray(activeExits) ? activeExits : []);
  const exits = Array.isArray(scene?.exits) ? scene.exits : [];
  const markers = [];
  for (const exit of exits) {
    if (!active.has(exit.id)) {
      continue;
    }
    const cells = Array.isArray(exit.cells) ? exit.cells.map(copyCell) : [];
    markers.push({
      cells,
      label: typeof exit.label === "string" ? exit.label : "",
    });
  }
  return markers;
}

export function cellFromWorld(position) {
  return [Math.floor(position.x), Math.floor(position.z)];
}

export function pathPoint(path, tween) {
  if (!Array.isArray(path) || path.length === 0) {
    return null;
  }
  if (path.length === 1) {
    return cellToWorld(path[0]);
  }
  const progress = clamped(tween) * (path.length - 1);
  const index = Math.min(path.length - 2, Math.floor(progress));
  const local = progress - index;
  const from = path[index];
  const to = path[index + 1];
  return cellToWorld([from[0] + (to[0] - from[0]) * local, from[1] + (to[1] - from[1]) * local]);
}

export function projectilePoint(from, to, tween) {
  const progress = clamped(tween);
  return {
    x: from.x + (to.x - from.x) * progress,
    y: from.y + (to.y - from.y) * progress,
    z: from.z + (to.z - from.z) * progress,
  };
}

export const WALL_MOUNTED_PROPS = new Set(["torch_mounted", "lever", "sword"]);
export const LIGHT_SOURCE_PROPS = new Set(["torch_mounted", "torch_lit", "candle_lit", "candle_thin_lit", "signal_fire_lit"]);

const PROP_YAWS = { n: Math.PI, e: Math.PI / 2, s: 0, w: -Math.PI / 2 };

export function propYaw(facing) {
  return Object.hasOwn(PROP_YAWS, facing) ? PROP_YAWS[facing] : null;
}

const MOUNT_DIRECTIONS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export function wallMount(rows, pos) {
  for (const [dx, dz] of MOUNT_DIRECTIONS) {
    if (rows?.[pos[1] + dz]?.[pos[0] + dx] === "#") {
      return { dx, dz, yaw: Math.atan2(-dx, -dz) };
    }
  }
  return null;
}

export function isLightSource(item) {
  return item?.kind === "prop" && LIGHT_SOURCE_PROPS.has(item.prop);
}

export function torchFlicker(now, seed) {
  const t = now / 1000;
  return 1 + 0.08 * Math.sin(t * 7.3 + seed) + 0.06 * Math.sin(t * 17.1 + seed * 2.3) + 0.04 * Math.sin(t * 31.7 + seed * 5.1);
}

const LIGHT_PROFILES = {
  day: {
    background: "#9ec7e8",
    hemisphereSky: 0xdff2ff,
    hemisphereGround: 0x6b6550,
    hemisphereIntensity: 2.1,
    sunColor: 0xfff4d6,
    sunIntensity: 3.1,
    torchIntensity: 5,
    torchDistance: 6,
    figure: { fill: 0xfff4e2, fillIntensity: 0.7, rim: 0xffffff, rimIntensity: 0.2 },
  },
  dusk: {
    background: "#7a4b45",
    hemisphereSky: 0xffb78a,
    hemisphereGround: 0x3b241c,
    hemisphereIntensity: 1.1,
    sunColor: 0xff9d63,
    sunIntensity: 1.6,
    torchIntensity: 6.5,
    torchDistance: 6.5,
    figure: { fill: 0xf4ece8, fillIntensity: 0.8, rim: 0xffb080, rimIntensity: 0.6 },
  },
  torchlit: {
    background: "#0c0806",
    hemisphereSky: 0xb39a88,
    hemisphereGround: 0x1c1210,
    hemisphereIntensity: 1.2,
    sunColor: 0xe0c09a,
    sunIntensity: 1.45,
    torchIntensity: 9,
    torchDistance: 7.5,
    figure: { fill: 0xf6eee6, fillIntensity: 0.9, rim: 0xffc890, rimIntensity: 0.8 },
  },
  night: {
    background: "#05060a",
    hemisphereSky: 0x666d7c,
    hemisphereGround: 0x141418,
    hemisphereIntensity: 0.85,
    sunColor: 0xb6bcc9,
    sunIntensity: 1.15,
    torchIntensity: 11,
    torchDistance: 9,
    figure: { fill: 0xe6ecff, fillIntensity: 0.95, rim: 0xb8ccf4, rimIntensity: 1.3 },
  },
};

export function lightProfile(lighting) {
  return Object.hasOwn(LIGHT_PROFILES, lighting) ? LIGHT_PROFILES[lighting] : LIGHT_PROFILES.torchlit;
}

export { LIGHT_PROFILES };
