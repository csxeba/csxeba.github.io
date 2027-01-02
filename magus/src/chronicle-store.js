const STORAGE_KEY = "magus-chronicles";

function readList(storage) {
  try {
    const raw = storage?.getItem?.(STORAGE_KEY);
    if (typeof raw !== "string" || raw === "") {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function localChronicles(storage) {
  return readList(storage).filter(
    (item) =>
      item !== null &&
      typeof item === "object" &&
      typeof item.campaign === "string" &&
      typeof item.ending === "string",
  );
}

export async function loadChronicleEntries(isStatic, storage) {
  const local = localChronicles(storage).map((item) => ({
    ...item,
    id: `${item.campaign}-${item.ending}`,
    source: "local",
  }));
  if (isStatic) {
    return local;
  }
  try {
    const response = await fetch("/api/chronicles", { cache: "no-store" });
    if (!response.ok) {
      throw new Error("A krónikák listáját nem sikerült betölteni.");
    }
    const server = await response.json();
    const remote = Array.isArray(server)
      ? server
          .filter((item) => item !== null && typeof item === "object" && typeof item.id === "string")
          .map((item) => ({ ...item, source: "server" }))
      : [];
    const remoteIds = new Set(remote.map((item) => item.id));
    return [...remote, ...local.filter((item) => !remoteIds.has(item.id))];
  } catch {
    return local;
  }
}

export function storeLocalChronicle(storage, chronicle) {
  if (
    !chronicle ||
    typeof chronicle !== "object" ||
    typeof chronicle.campaign !== "string" ||
    typeof chronicle.ending !== "string"
  ) {
    return;
  }
  const list = readList(storage).filter(
    (item) => !(item?.campaign === chronicle.campaign && item?.ending === chronicle.ending),
  );
  list.push(chronicle);
  try {
    storage?.setItem?.(STORAGE_KEY, JSON.stringify(list));
  } catch {
    return;
  }
}

export function chronicleFileName(chronicle) {
  return `${chronicle.campaign}-${chronicle.ending}.json`;
}

export function chroniclePayload(chronicle) {
  return {
    formatVersion: chronicle.formatVersion,
    campaign: chronicle.campaign,
    campaignVersion: chronicle.campaignVersion,
    ending: chronicle.ending,
    date: chronicle.date,
    exports: chronicle.exports ?? {},
    heroes: chronicle.heroes ?? [],
    silver: chronicle.silver ?? 0,
    items: chronicle.items ?? [],
  };
}

export function downloadBlob(blob, filename) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}

export function downloadText(text, filename, type = "application/json") {
  const blob = new Blob([text], { type });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}
