import {
  CAMERA_DIRECTIONS,
  CAMERA_ELEVATION,
  MAX_ZOOM,
  MIN_ZOOM,
  clampZoom,
} from "./camera-model.js";
import { ARMOR_LABELS, SHIELD_LABELS, WEAPON_NAMES } from "./equipment-labels.js";

export const CHARACTER_IDS = [
  "knight",
  "barbarian",
  "ranger",
  "rogue",
  "rogue_hooded",
  "mage",
  "princess",
  "mortel",
  "brigand",
  "scout",
  "shieldmaiden",
  "sorceress",
  "skeleton_warrior",
  "skeleton_rogue",
  "skeleton_mage",
  "skeleton_minion",
  "aquir",
];

export const CHARACTER_LABELS = {
  knight: "Harcos",
  barbarian: "Barbár",
  ranger: "Fejvadász",
  rogue: "Íjász",
  rogue_hooded: "Csuklyás őr",
  mage: "Mágus",
  princess: "Nemes hölgy",
  mortel: "Klánharcos",
  brigand: "Kalandor",
  scout: "Kalandornő",
  shieldmaiden: "Harcosnő",
  sorceress: "Mágusnő",
  skeleton_warrior: "Csontvázharcos",
  skeleton_rogue: "Csontváztolvaj",
  skeleton_mage: "Csontvázmágus",
  skeleton_minion: "Csontváz",
  aquir: "Aquir",
};

export const CLIP_DEFS = [
  { name: "Idle_A", mode: "loop", label: "Állás" },
  { name: "Melee_2H_Idle", mode: "loop", label: "Kétkezes állás" },
  { name: "Ranged_Bow_Idle", mode: "loop", label: "Íjászkész" },
  { name: "Walking_A", mode: "loop", label: "Séta" },
  { name: "Running_A", mode: "loop", label: "Futás" },
  { name: "Running_HoldingBow", mode: "loop", label: "Futás íjjal" },
  { name: "Crouching", mode: "loop", label: "Guggolás" },
  { name: "Sneaking", mode: "loop", label: "Osonás" },
  { name: "Interact", mode: "scrub", label: "Interakció" },
  { name: "PickUp", mode: "scrub", label: "Felvétel" },
  { name: "Use_Item", mode: "scrub", label: "Tárgy használat" },
  { name: "Throw", mode: "scrub", label: "Dobás" },
  { name: "Melee_1H_Attack_Chop", mode: "scrub", label: "Egykezes vágás" },
  { name: "Melee_1H_Attack_Slice_Diagonal", mode: "scrub", label: "Átlós egykezes" },
  { name: "Melee_1H_Attack_Stab", mode: "scrub", label: "Egykezes szúrás" },
  { name: "Melee_2H_Attack_Chop", mode: "scrub", label: "Kétkezes vágás" },
  { name: "Melee_2H_Attack_Stab", mode: "scrub", label: "Kétkezes szúrás" },
  { name: "Melee_Dualwield_Attack_Chop", mode: "scrub", label: "Dupla vágás" },
  { name: "Melee_Dualwield_Attack_Slice", mode: "scrub", label: "Dupla átlós" },
  { name: "Melee_Block", mode: "scrub", label: "Hárítás" },
  { name: "Melee_Blocking", mode: "loop", label: "Védekezés" },
  { name: "Hit_A", mode: "scrub", label: "Találat" },
  { name: "Death_A", mode: "scrub", label: "Halál" },
  { name: "Lie_Down", mode: "scrub", label: "Lefekvés" },
  { name: "Lie_Idle", mode: "loop", label: "Fekve" },
  { name: "Lie_StandUp", mode: "scrub", label: "Felkelés" },
  { name: "Sit_Chair_Idle", mode: "loop", label: "Ülés" },
  { name: "Ranged_Bow_Draw", mode: "scrub", label: "Íjfeszítés" },
  { name: "Ranged_Bow_Aiming_Idle", mode: "loop", label: "Célzás" },
  { name: "Ranged_Bow_Release", mode: "scrub", label: "Lövés" },
  { name: "Cast_Charge", mode: "loop", label: "Varázsgyűjtés" },
  { name: "Cast_Bolt", mode: "scrub", label: "Nyílvarázs" },
  { name: "Cast_Area", mode: "scrub", label: "Területvarázs" },
  { name: "Cast_Self", mode: "scrub", label: "Önmagára" },
  { name: "Cast_Touch", mode: "scrub", label: "Érintés" },
  { name: "Meditate", mode: "loop", label: "Meditáció" },
  { name: "Pray", mode: "loop", label: "Imádkozás" },
];

const CLIP_BY_NAME = new Map(CLIP_DEFS.map((definition) => [definition.name, definition]));

export const ARMOR_IDS = Object.keys(ARMOR_LABELS);
export const SHIELD_IDS = Object.keys(SHIELD_LABELS);

export const WEAPON_IDS = [
  ...Object.keys(WEAPON_NAMES),
  "sword",
  "dagger",
  "rapier",
  "axe",
  "mace",
  "warhammer",
  "club",
  "staff",
  "bow",
  "arrow",
  "mug",
];

export const WEAPON_LABELS = {
  ...WEAPON_NAMES,
  sword: "Kard",
  dagger: "Tőr",
  rapier: "Rapír",
  axe: "Csatabárd",
  mace: "Buzogány",
  warhammer: "Harci kalapács",
  club: "Furkosbot",
  staff: "Bot",
  bow: "Íj",
  arrow: "Nyíl",
  mug: "Korsó",
};

export const LIGHT_IDS = ["day", "dusk", "torchlit", "night"];

export const LIGHT_LABELS = {
  day: "Nappal",
  dusk: "Alkony",
  torchlit: "Fáklyafény",
  night: "Éjszaka",
};

export const VIEW_IDS = ["iso", "front", "side", "back", "face"];

export const VIEW_LABELS = {
  iso: "Játékos izometrikus",
  front: "Elöl",
  side: "Oldal",
  back: "Hátul",
  face: "Arc",
};

export const SHEET_IDS = ["clip", "characters", "clips", "armors", "weapons", "shields"];

export const SHEET_LABELS = {
  clip: "Animáció fázisai",
  characters: "Karakterek",
  clips: "Minden animáció",
  armors: "Minden vért",
  weapons: "Minden fegyver",
  shields: "Minden pajzs",
};

export const DEFAULT_FRAMES = 6;
export const MIN_FRAMES = 1;
export const MAX_FRAMES = 12;
export const MIN_SPEED = 0.1;
export const MAX_SPEED = 3;

const DEFAULT_CHARACTER = "knight";
const DEFAULT_CLIP = "Idle_A";
const DEFAULT_LIGHT = "torchlit";
const DEFAULT_VIEW = "iso";

function finiteNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clamped(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function formatNumber(value) {
  const rounded = Number(value.toFixed(3));
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

function normalizeHex(value) {
  if (typeof value !== "string") {
    return null;
  }
  const text = value.trim();
  const prefixed = text.startsWith("#") ? text : `#${text}`;
  return /^#[0-9a-fA-F]{6}$/.test(prefixed) ? prefixed.toLowerCase() : null;
}

export function clipDef(name) {
  return CLIP_BY_NAME.get(name) ?? CLIP_BY_NAME.get(DEFAULT_CLIP);
}

export function clipLabel(name) {
  return clipDef(name).label;
}

export function encodeLook(look) {
  const entries = [];
  const parts = look?.parts ?? {};
  const colors = look?.colors ?? {};
  for (const name of Object.keys(parts).sort()) {
    const option = parts[name];
    if (name === "" || typeof option !== "string") {
      continue;
    }
    entries.push(`p.${encodeURIComponent(name)}=${encodeURIComponent(option)}`);
  }
  for (const name of Object.keys(colors).sort()) {
    const hex = normalizeHex(colors[name]);
    if (name === "" || hex === null) {
      continue;
    }
    entries.push(`c.${encodeURIComponent(name)}=${hex.slice(1)}`);
  }
  return entries.join(",");
}

export function decodeLook(text) {
  const parts = {};
  const colors = {};
  if (typeof text !== "string" || text === "") {
    return { parts, colors };
  }
  for (const entry of text.split(",")) {
    const separator = entry.indexOf("=");
    if (separator < 3) {
      continue;
    }
    const key = entry.slice(0, separator).trim();
    const raw = entry.slice(separator + 1).trim();
    if (!key.startsWith("p.") && !key.startsWith("c.")) {
      continue;
    }
    let name;
    try {
      name = decodeURIComponent(key.slice(2));
    } catch {
      continue;
    }
    if (name === "") {
      continue;
    }
    if (key.startsWith("p.")) {
      let option;
      try {
        option = decodeURIComponent(raw);
      } catch {
        continue;
      }
      if (option !== "") {
        parts[name] = option;
      }
      continue;
    }
    const hex = normalizeHex(raw);
    if (hex !== null) {
      colors[name] = hex;
    }
  }
  return { parts, colors };
}

export function parseState(search) {
  const text = typeof search === "string" ? search.replace(/^\?/, "") : "";
  const params = new URLSearchParams(text);
  const characterRaw = params.get("character");
  const character = CHARACTER_IDS.includes(characterRaw) ? characterRaw : DEFAULT_CHARACTER;
  const clipRaw = params.get("clip");
  const clip = CLIP_BY_NAME.has(clipRaw) ? clipRaw : DEFAULT_CLIP;
  const tRaw = params.get("t");
  let t = null;
  if (tRaw !== null && tRaw !== "") {
    const value = Number(tRaw);
    if (Number.isFinite(value)) {
      t = clamped(value, 0, 1);
    }
  }
  const weaponRaw = params.get("weapon");
  const weapon = WEAPON_IDS.includes(weaponRaw) ? weaponRaw : null;
  const offRaw = params.get("off");
  const off = WEAPON_IDS.includes(offRaw) ? offRaw : null;
  const armorRaw = params.get("armor");
  const armor = ARMOR_IDS.includes(armorRaw) ? armorRaw : null;
  const shieldRaw = params.get("shield");
  const shield = SHIELD_IDS.includes(shieldRaw) ? shieldRaw : null;
  const lightRaw = params.get("light");
  const light = LIGHT_IDS.includes(lightRaw) ? lightRaw : DEFAULT_LIGHT;
  const viewRaw = params.get("view");
  const view = VIEW_IDS.includes(viewRaw) ? viewRaw : DEFAULT_VIEW;
  const zoomRaw = params.get("zoom");
  const zoom = zoomRaw === null ? 1 : clampZoom(finiteNumber(zoomRaw, 1));
  const speedRaw = params.get("speed");
  const speed =
    speedRaw === null
      ? 1
      : clamped(finiteNumber(speedRaw, 1), MIN_SPEED, MAX_SPEED);
  const pause = params.get("pause") === "1";
  const ui = params.get("ui") !== "0";
  const post = params.get("post") === "1";
  const sheetRaw = params.get("sheet");
  const sheet = SHEET_IDS.includes(sheetRaw) ? sheetRaw : null;
  const framesRaw = params.get("frames");
  let frames = DEFAULT_FRAMES;
  if (framesRaw !== null && framesRaw !== "") {
    const value = Number.parseInt(framesRaw, 10);
    if (Number.isFinite(value)) {
      frames = clamped(value, MIN_FRAMES, MAX_FRAMES);
    }
  }
  const look = decodeLook(params.get("look") ?? "");
  return {
    character,
    clip,
    t,
    weapon,
    off,
    armor,
    shield,
    light,
    view,
    zoom,
    speed,
    pause,
    ui,
    post,
    look,
    sheet,
    frames,
  };
}

export function serializeState(state) {
  const pairs = [];
  pairs.push(`character=${encodeURIComponent(state.character)}`);
  pairs.push(`clip=${encodeURIComponent(state.clip)}`);
  if (state.t !== null) {
    pairs.push(`t=${formatNumber(state.t)}`);
  }
  if (state.weapon !== null) {
    pairs.push(`weapon=${state.weapon}`);
  }
  if (state.off !== null) {
    pairs.push(`off=${state.off}`);
  }
  if (state.armor !== null) {
    pairs.push(`armor=${state.armor}`);
  }
  if (state.shield !== null) {
    pairs.push(`shield=${state.shield}`);
  }
  pairs.push(`light=${state.light}`);
  pairs.push(`view=${state.view}`);
  pairs.push(`zoom=${formatNumber(state.zoom)}`);
  pairs.push(`speed=${formatNumber(state.speed)}`);
  if (state.pause) {
    pairs.push("pause=1");
  }
  if (!state.ui) {
    pairs.push("ui=0");
  }
  if (state.post) {
    pairs.push("post=1");
  }
  if (state.sheet !== null) {
    pairs.push(`sheet=${state.sheet}`);
  }
  pairs.push(`frames=${state.frames}`);
  const look = encodeLook(state.look);
  if (look !== "") {
    pairs.push(`look=${look}`);
  }
  return pairs.join("&");
}

export function lookControls(spec, look) {
  const parts = [];
  const colors = [];
  const colorSeen = new Set();
  if (spec !== null && typeof spec === "object") {
    for (const [name, group] of Object.entries(spec.parts ?? {})) {
      const options = Object.keys(group?.options ?? {});
      const fallback = typeof group?.default === "string" ? group.default : null;
      const requested =
        look?.parts !== undefined &&
        look?.parts !== null &&
        Object.hasOwn(look.parts, name)
          ? look.parts[name]
          : null;
      let value = null;
      if (typeof requested === "string" && options.includes(requested)) {
        value = requested;
      }
      if (value === null && fallback !== null && options.includes(fallback)) {
        value = fallback;
      }
      if (value === null) {
        value = options[0] ?? null;
      }
      parts.push({ name, options, value });
    }
    for (const color of Array.isArray(spec.colors) ? spec.colors : []) {
      if (typeof color === "string" && !colorSeen.has(color)) {
        colorSeen.add(color);
        colors.push(color);
      }
    }
  }
  return { parts, colors };
}

export function sheetPhases(frames) {
  const count = Number.isFinite(frames)
    ? clamped(Math.round(frames), MIN_FRAMES, MAX_FRAMES)
    : DEFAULT_FRAMES;
  if (count <= 1) {
    return [0.5];
  }
  return Array.from({ length: count }, (_, index) => index / (count - 1));
}

const EQUIPMENT_SHEETS = {
  armors: { slot: "armor", ids: ARMOR_IDS, labels: ARMOR_LABELS },
  weapons: { slot: "weapon", ids: Object.keys(WEAPON_NAMES), labels: WEAPON_NAMES },
  shields: { slot: "shield", ids: SHIELD_IDS, labels: SHIELD_LABELS },
};

export function sheetCells(state) {
  if (state.sheet === null) {
    return [
      {
        character: state.character,
        clip: state.clip,
        phase: state.t ?? null,
        label: `${CHARACTER_LABELS[state.character]} · ${clipLabel(state.clip)}`,
      },
    ];
  }
  if (state.sheet === "clip") {
    return sheetPhases(state.frames).map((phase) => ({
      character: state.character,
      clip: state.clip,
      phase,
      label: `${CHARACTER_LABELS[state.character]} · ${clipLabel(state.clip)} ${Math.round(phase * 100)}%`,
    }));
  }
  if (state.sheet === "characters") {
    const phase = state.t ?? 0.5;
    return CHARACTER_IDS.map((character) => ({
      character,
      clip: state.clip,
      phase,
      label: CHARACTER_LABELS[character],
    }));
  }
  if (state.sheet === "clips") {
    return CLIP_DEFS.map((definition) => ({
      character: state.character,
      clip: definition.name,
      phase: 0.5,
      label: `${CHARACTER_LABELS[state.character]} · ${definition.label}`,
    }));
  }
  if (Object.hasOwn(EQUIPMENT_SHEETS, state.sheet)) {
    const { slot, ids, labels } = EQUIPMENT_SHEETS[state.sheet];
    return ids.map((id) => ({
      character: state.character,
      clip: state.clip,
      phase: state.t ?? 0.5,
      label: labels[id],
      [slot]: id,
    }));
  }
  return [];
}

export function sheetGrid(state, cellCount) {
  const count = Math.max(0, Number.isFinite(cellCount) ? cellCount : 0);
  if (state.sheet === "clip") {
    return { columns: Math.max(1, state.frames), rows: 1 };
  }
  if (state.sheet === "characters") {
    return { columns: CHARACTER_IDS.length, rows: 1 };
  }
  if (state.sheet === "clips") {
    const columns = Math.min(6, Math.max(1, CLIP_DEFS.length));
    const total = Math.max(1, count || CLIP_DEFS.length);
    return { columns, rows: Math.max(1, Math.ceil(total / columns)) };
  }
  if (Object.hasOwn(EQUIPMENT_SHEETS, state.sheet)) {
    const columns = Math.min(8, Math.max(1, count));
    return { columns, rows: Math.max(1, Math.ceil(count / columns)) };
  }
  return { columns: Math.max(1, count || 1), rows: 1 };
}

export function cameraForView(view, rise = 1) {
  const [dx, dz] = CAMERA_DIRECTIONS[0];
  const isoDistance = 4;
  const isoHorizontal = isoDistance * Math.cos(CAMERA_ELEVATION);
  const isoVertical = isoDistance * Math.sin(CAMERA_ELEVATION);
  const table = {
    iso: {
      offset: [dx * isoHorizontal, isoVertical, dz * isoHorizontal],
      target: [0, 0.55, 0],
      halfHeight: 0.78,
      halfWidth: 0.55,
    },
    front: {
      offset: [0, 0, 4],
      target: [0, 0.55, 0],
      halfHeight: 0.72,
      halfWidth: 0.5,
    },
    side: {
      offset: [4, 0, 0],
      target: [0, 0.55, 0],
      halfHeight: 0.72,
      halfWidth: 0.5,
    },
    back: {
      offset: [0, 0, -4],
      target: [0, 0.55, 0],
      halfHeight: 0.72,
      halfWidth: 0.5,
    },
    face: {
      offset: [0, 0, 2.4],
      target: [0, 0.95, 0],
      halfHeight: 0.25,
      halfWidth: 0.18,
    },
  };
  const pose = table[view] ?? table.iso;
  return {
    offset: pose.offset,
    target: pose.target.map((value) => value * rise),
    halfHeight: pose.halfHeight * rise,
    halfWidth: pose.halfWidth * rise,
  };
}

export { MAX_ZOOM, MIN_ZOOM };
