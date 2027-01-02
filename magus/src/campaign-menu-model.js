import { chroniclePayload } from "./chronicle-store.js";

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function list(value) {
  return Array.isArray(value) ? value : [];
}

export function campaignGroups(entries) {
  const groups = { official: [], test: [], community: [], broken: [] };
  for (const entry of list(entries)) {
    if (!isObject(entry)) {
      continue;
    }
    if (entry.valid === false) {
      groups.broken.push(entry);
      continue;
    }
    const category = entry.source === "community" || entry.category === "community"
      ? "community"
      : entry.category === "official"
        ? "official"
        : "test";
    groups[category].push(entry);
  }
  return groups;
}

export function entryImports(entry) {
  return list(entry?.imports).filter((item) => isObject(item) && typeof item.campaign === "string");
}

export function fittingChronicles(entry, chronicles) {
  const wanted = new Set(entryImports(entry).map((item) => item.campaign));
  return list(chronicles)
    .filter((chronicle) => isObject(chronicle) && wanted.has(chronicle.campaign))
    .map((chronicle) => ({
      id: typeof chronicle.id === "string" ? chronicle.id : `${chronicle.campaign}-${chronicle.ending}`,
      campaign: chronicle.campaign,
      ending: typeof chronicle.ending === "string" ? chronicle.ending : "",
      date: typeof chronicle.date === "string" ? chronicle.date : "",
      campaignVersion: typeof chronicle.campaignVersion === "string" ? chronicle.campaignVersion : "",
      heroes: list(chronicle.heroes),
      raw: chronicle,
      source: chronicle.source === "local" ? "local" : "server"
    }));
}

export function chroniclesForImport(entry, importCampaign, chronicles) {
  return fittingChronicles(entry, chronicles).filter((item) => item.campaign === importCampaign);
}

export function missingRequiredImports(entry, chosen) {
  const missing = [];
  for (const item of entryImports(entry)) {
    if (item.required === true && !(isObject(chosen) && typeof chosen[item.campaign] === "string" && chosen[item.campaign] !== "")) {
      missing.push(item.campaign);
    }
  }
  return missing;
}

export function selectedChronicles(entry, chosen, chronicles) {
  const result = [];
  for (const item of entryImports(entry)) {
    const id = isObject(chosen) ? chosen[item.campaign] : null;
    if (typeof id !== "string" || id === "") {
      continue;
    }
    const found = fittingChronicles(entry, chronicles).find((chronicle) => chronicle.id === id);
    if (found !== undefined) {
      result.push(found);
    }
  }
  return result;
}

export function chronicleHeroChoices(entry, chosen, chronicles) {
  const heroes = new Map();
  const imports = entryImports(entry);
  for (const chronicle of selectedChronicles(entry, chosen, chronicles)) {
    const entryImport = imports.find((item) => item.campaign === chronicle.campaign);
    if (!entryImport || entryImport.heroes !== true) {
      continue;
    }
    for (const hero of list(chronicle.heroes)) {
      if (!isObject(hero) || typeof hero.id !== "string" || hero.id === "") {
        continue;
      }
      const level = Number.isInteger(hero.level) ? hero.level : 1;
      const startLevel = Number.isInteger(entry?.start_level) ? entry.start_level : 1;
      heroes.set(hero.id, {
        id: hero.id,
        name: typeof hero.name === "string" && hero.name !== "" ? hero.name : hero.id,
        className: typeof hero.class_name === "string" ? hero.class_name : "",
        level: Math.max(level, startLevel),
        fromChronicle: true
      });
    }
  }
  return [...heroes.values()];
}

export function campaignTitle(campaigns, campaignId) {
  const found = list(campaigns).find((item) => isObject(item) && item.id === campaignId);
  return typeof found?.title === "string" && found.title !== "" ? found.title : campaignId;
}

export function chronicleLabel(chronicle, campaigns) {
  const source = list(campaigns).find((item) => isObject(item) && item.id === chronicle.campaign);
  const known = list(source?.endings).find((item) => item?.id === chronicle.ending);
  const ending = typeof known?.label === "string" && known.label !== "" ? known.label : "Befejezve";
  return chronicle.date ? `${ending} · ${chronicle.date}` : ending;
}

export function campaignStateLabel(entry) {
  const version = typeof entry?.version === "string" && entry.version !== "" ? `v${entry.version}` : "";
  if (entry?.valid === false) {
    return [version, "hibás csomag"].filter(Boolean).join(" · ");
  }
  return [version, "érvényes"].filter(Boolean).join(" · ");
}

export function chronicleImportValues(entry, chosen, chronicles, isStatic) {
  const selected = selectedChronicles(entry, chosen, chronicles);
  const imports = entryImports(entry);
  const values = [];
  for (const chronicle of selected) {
    const entryImport = imports.find((item) => item.campaign === chronicle.campaign);
    if (!entryImport) {
      continue;
    }
    if (isStatic || chronicle.source === "local") {
      values.push(chroniclePayload(chronicle.raw));
    } else {
      values.push(chronicle.id);
    }
  }
  return values;
}

export function campaignMetaParts(entry) {
  const parts = [];
  if (Number.isInteger(entry?.mission_count)) {
    parts.push(`${entry.mission_count} küldetés`);
  }
  if (Number.isInteger(entry?.start_level)) {
    parts.push(`Kezdő szint: ${entry.start_level}`);
  }
  if (typeof entry?.version === "string" && entry.version !== "") {
    parts.push(`v${entry.version}`);
  }
  if (entry?.source === "community") {
    parts.push(entry.valid === false ? "hibás csomag" : "érvényes");
  }
  return parts;
}

const COMPATIBILITY_LABELS = {
  ok: "Kompatibilis",
  warning: "Figyelmeztetés",
  incompatible: "Nem kompatibilis",
};

export function compatibilityBadge(entry) {
  if (entry?.valid === false) {
    return {
      status: "incompatible",
      tone: "err",
      label: "Hibás csomag",
      message: typeof entry.validation_error === "string" ? entry.validation_error : "",
    };
  }
  const status = entry?.compatibility?.status;
  const normalized = status === "warning" || status === "incompatible" ? status : "ok";
  return {
    status: normalized,
    tone: normalized === "incompatible" ? "err" : normalized === "warning" ? "warn" : "ok",
    label: COMPATIBILITY_LABELS[normalized],
    message:
      typeof entry?.compatibility?.message === "string" ? entry.compatibility.message : "",
  };
}

function categoryOf(entry) {
  return entry?.source === "community" || entry?.category === "community"
    ? "community"
    : entry?.category === "official"
      ? "official"
      : "test";
}

export function groupCampaignBlocks(entries) {
  const blocks = [];
  const packs = new Map();
  for (const entry of list(entries)) {
    if (!isObject(entry)) {
      continue;
    }
    const pack = isObject(entry.pack) && typeof entry.pack.id === "string" ? entry.pack : null;
    if (pack === null) {
      blocks.push({ kind: "campaign", id: entry.id, entry, entries: [entry] });
      continue;
    }
    const existing = packs.get(pack.id);
    if (existing !== undefined) {
      existing.entries.push(entry);
      continue;
    }
    const block = {
      kind: "pack",
      id: pack.id,
      pack,
      entry,
      entries: [entry],
    };
    packs.set(pack.id, block);
    blocks.push(block);
  }
  for (const block of blocks) {
    if (block.kind !== "pack") {
      continue;
    }
    block.entries.sort((a, b) => {
      const left = Number.isInteger(a?.pack?.index) ? a.pack.index : 0;
      const right = Number.isInteger(b?.pack?.index) ? b.pack.index : 0;
      return left - right;
    });
  }
  return blocks;
}

export function campaignBlockGroups(entries) {
  const groups = { official: [], test: [], community: [] };
  for (const block of groupCampaignBlocks(entries)) {
    groups[categoryOf(block.entry)].push(block);
  }
  return groups;
}

export function blockCompatibility(block) {
  const order = { ok: 0, warning: 1, incompatible: 2 };
  let worst = compatibilityBadge(block.entry);
  for (const entry of block.entries) {
    const badge = compatibilityBadge(entry);
    if (order[badge.status] > order[worst.status]) {
      worst = badge;
    }
  }
  return worst;
}

export function deleteEntryTitle(entry) {
  if (entry?.pack && typeof entry.pack.title === "string" && entry.pack.title !== "") {
    return entry.pack.title;
  }
  return typeof entry?.title === "string" && entry.title !== "" ? entry.title : (entry?.id ?? "");
}
