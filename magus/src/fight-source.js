import { checkFightResponse } from "./protocol.js";

const SCHEMA_URL = "./protocol/fight-response.schema.json";

let staticIndexPromise = null;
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

function unknownSeedMessage(seed, seeds) {
  return `A ${seed}. seed nem érhető el. Elérhető seedek: ${formatSeeds(seeds)}.`;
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
  if (!Array.isArray(data?.seeds)) {
    throw new Error("A statikus jegyzékből hiányzik a seedlista.");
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

async function fetchSchema() {
  let response;
  try {
    response = await fetch(SCHEMA_URL);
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

async function fetchFromApi(seed) {
  const response = await fetch("/api/fights", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ seed }),
  });
  if (!response.ok) {
    throw new Error(`A harc betöltése nem sikerült (${response.status}).`);
  }
  return response.json();
}

export async function availableSeeds() {
  const index = await staticIndex();
  if (index === null) {
    return null;
  }
  return index.seeds;
}

export async function loadFight(seed) {
  const index = await staticIndex();
  if (index === null) {
    return verifyFight(await fetchFromApi(seed));
  }
  if (!index.seeds.includes(seed)) {
    throw new Error(unknownSeedMessage(seed, index.seeds));
  }
  const response = await fetch(`./fights/seed-${seed}.json`);
  if (!response.ok) {
    throw new Error(`A harc betöltése nem sikerült (${response.status}).`);
  }
  return verifyFight(await response.json());
}
