import { checkFightResponse } from "./protocol.js";

const SCHEMA_URL = "./protocol/fight-response.schema.json";

let staticIndexPromise = null;
let apiScenesPromise = null;
let schemaPromise = null;

function formatSeeds(seeds) {
  if (seeds.length === 0) {
    return "nincs";
  }
  if (seeds.length === 1) {
    return String(seeds[0]);
  }
  let contiguous = true;
  for (let index = 1; index < seeds.length; index += 1) {
    if (seeds[index] !== seeds[index - 1] + 1) {
      contiguous = false;
      break;
    }
  }
  if (contiguous) {
    return `${seeds[0]}–${seeds[seeds.length - 1]}`;
  }
  return seeds.join(", ");
}

function sceneIds(scenes) {
  return scenes.map((scene) => scene.id).join(", ");
}

function unknownSceneMessage(scene, scenes) {
  return `A(z) ${scene} jelenet nem érhető el. Elérhető jelenetek: ${sceneIds(scenes)}.`;
}

function unknownSeedMessage(scene, seed, seeds) {
  return `A ${seed}. seed nem érhető el a(z) ${scene} jelenetben. Elérhető seedek: ${formatSeeds(seeds)}.`;
}

async function fetchStaticIndex() {
  let response;
  try {
    response = await fetch("./static.json");
  } catch {
    throw new Error("A statikus jegyzék nem érhető el.");
  }
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`A statikus jegyzék betöltése nem sikerült (${response.status}).`);
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("A statikus jegyzék érvénytelen JSON.");
  }
  if (!Array.isArray(data?.scenes)) {
    throw new Error("A statikus jegyzékből hiányzik a jelenetlista.");
  }
  return data;
}

function staticIndex() {
  if (staticIndexPromise === null) {
    staticIndexPromise = fetchStaticIndex().catch((error) => {
      staticIndexPromise = null;
      throw error;
    });
  }
  return staticIndexPromise;
}

async function fetchApiScenes() {
  let response;
  try {
    response = await fetch("/api/scenes");
  } catch {
    throw new Error("A jelenetlista nem érhető el.");
  }
  if (!response.ok) {
    throw new Error(`A jelenetlista betöltése nem sikerült (${response.status}).`);
  }
  try {
    return await response.json();
  } catch {
    throw new Error("A jelenetlista érvénytelen JSON.");
  }
}

function apiScenes() {
  if (apiScenesPromise === null) {
    apiScenesPromise = fetchApiScenes().catch((error) => {
      apiScenesPromise = null;
      throw error;
    });
  }
  return apiScenesPromise;
}

async function fetchSchema() {
  let response;
  try {
    response = await fetch(SCHEMA_URL, { cache: "no-store" });
  } catch {
    throw new Error("A protokollséma nem érhető el.");
  }
  if (!response.ok) {
    throw new Error(`A protokollséma betöltése nem sikerült (${response.status}).`);
  }
  try {
    return await response.json();
  } catch {
    throw new Error("A protokollséma érvénytelen JSON.");
  }
}

function protocolSchema() {
  if (schemaPromise === null) {
    schemaPromise = fetchSchema().catch((error) => {
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
}

export async function verifyFight(fight) {
  return checkFightResponse(await protocolSchema(), fight);
}

async function fetchFromApi(scene, seed) {
  const response = await fetch("/api/fights", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ seed, scene }),
  });
  if (!response.ok) {
    throw new Error(`A harc betöltése nem sikerült (${response.status}).`);
  }
  return response.json();
}

export async function isStaticMode() {
  return (await staticIndex()) !== null;
}

export async function staticMeta() {
  let index = null;
  try {
    index = await staticIndex();
  } catch {
    return null;
  }
  if (index === null || typeof index !== "object") {
    return null;
  }
  const build = index.build && typeof index.build === "object" ? index.build : {};
  return {
    version: index.version ?? build.version ?? null,
    commit: index.commit ?? build.commit ?? null,
    bugReportUrl: index.bug_report_url ?? index.bugReportUrl ?? null,
  };
}

export async function availableScenes() {
  const index = await staticIndex();
  if (index === null) {
    return apiScenes();
  }
  return index.scenes;
}

export async function loadFight(scene, seed) {
  const index = await staticIndex();
  if (index === null) {
    return verifyFight(await fetchFromApi(scene, seed));
  }
  const entry = index.scenes.find((candidate) => candidate.id === scene);
  if (entry === undefined) {
    throw new Error(unknownSceneMessage(scene, index.scenes));
  }
  const seeds = Array.isArray(entry.seeds) ? entry.seeds : [];
  if (!seeds.includes(seed)) {
    throw new Error(unknownSeedMessage(scene, seed, seeds));
  }
  const response = await fetch(`./fights/${scene}/seed-${seed}.json`);
  if (!response.ok) {
    throw new Error(`A harc betöltése nem sikerült (${response.status}).`);
  }
  return verifyFight(await response.json());
}
