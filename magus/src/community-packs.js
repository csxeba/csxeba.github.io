import { installedKey, PREVIEW_PREFIX } from "./community-pack-store.js";

export function bytesToBase64(bytes) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  const step = 0x8000;
  for (let index = 0; index < bytes.length; index += step) {
    binary += String.fromCharCode(...bytes.subarray(index, index + step));
  }
  return btoa(binary);
}

export async function fileToBase64(file) {
  return bytesToBase64(new Uint8Array(await file.arrayBuffer()));
}

export function installedRecord(result, encoded) {
  const packType = result?.pack ? "campaign_pack" : "campaign";
  const id = result?.pack ?? result?.imported;
  if (typeof id !== "string" || id === "") {
    throw new Error("A csomag azonosítója hiányzik.");
  }
  return {
    key: installedKey(packType, id),
    packType,
    id,
    title: result?.title ?? id,
    version: result?.version ?? "",
    campaigns: Array.isArray(result?.campaigns) ? result.campaigns : [id],
    package: encoded,
    compatibility: result?.compatibility ?? { status: "ok", message: null },
    installedAt: Date.now(),
  };
}

export async function importStaticPack({ engine, store, encoded, confirm = false }) {
  const result = await engine.importPackage(encoded, confirm);
  if (result?.needs_confirmation === true) {
    return { status: "confirm", body: result };
  }
  const record = installedRecord(result, encoded);
  await store.put(record);
  return { status: "ok", body: result, record };
}

export async function installStaticFile({ engine, store, file, confirm = false }) {
  const encoded = await fileToBase64(file);
  return importStaticPack({ engine, store, encoded, confirm });
}

export async function restoreStaticPacks({ engine, store }) {
  const records = await store.list();
  const installed = records
    .filter((record) => typeof record?.key === "string" && !record.key.startsWith(PREVIEW_PREFIX))
    .sort((a, b) => (a.installedAt ?? 0) - (b.installedAt ?? 0));
  const restored = [];
  const failed = [];
  for (const record of installed) {
    if (typeof record.package !== "string" || record.package === "") {
      failed.push({ record, message: "A csomag tartalma hiányzik." });
      continue;
    }
    try {
      await engine.importPackage(record.package, true);
      restored.push(record);
    } catch (error) {
      failed.push({
        record,
        message: error instanceof Error ? error.message : "A csomag betöltése nem sikerült.",
      });
    }
  }
  return { restored, failed };
}

export async function deleteStaticEntry({ engine, store, entry }) {
  if (entry?.pack && typeof entry.pack.id === "string") {
    const result = await engine.deletePack(entry.pack.id);
    await store.remove(installedKey("campaign_pack", entry.pack.id));
    return result;
  }
  if (typeof entry?.id !== "string") {
    throw new Error("Nincs megadva a törlendő kampány.");
  }
  const result = await engine.deleteCampaign(entry.id);
  await store.remove(installedKey("campaign", entry.id));
  return result;
}
