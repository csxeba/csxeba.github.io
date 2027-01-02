import {
  chronicleFileName,
  chroniclePayload,
  downloadBlob,
  downloadText,
  storeLocalChronicle,
} from "./chronicle-store.js";

function responseError(status) {
  return new Error(`A művelet nem sikerült (${status}).`);
}

export async function exportCampaignBytes(campaignId, { isStatic, version, engine }) {
  if (isStatic) {
    const encoded = await engine.exportCampaign(campaignId);
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    const filename = version ? `${campaignId}-${version}.maguspack` : `${campaignId}.maguspack`;
    return { blob: new Blob([bytes], { type: "application/zip" }), filename };
  }
  const response = await fetch(`/api/campaigns/${encodeURIComponent(campaignId)}/export`, {
    method: "POST",
    cache: "no-store",
  });
  if (!response.ok) {
    throw responseError(response.status);
  }
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const match = /filename="([^"]+)"/.exec(disposition);
  return {
    blob: await response.blob(),
    filename: match ? match[1] : `${campaignId}.maguspack`,
  };
}

export async function deleteCampaign(campaignId) {
  const response = await fetch(`/api/campaigns/${encodeURIComponent(campaignId)}`, {
    method: "DELETE",
    cache: "no-store",
  });
  if (!response.ok) {
    let detail = `A törlés nem sikerült (${response.status}).`;
    try {
      const body = await response.json();
      if (typeof body?.detail === "string") {
        detail = body.detail;
      }
    } catch {
      detail = detail;
    }
    throw new Error(detail);
  }
}


export async function deletePack(packId) {
  const response = await fetch(`/api/packs/${encodeURIComponent(packId)}`, {
    method: "DELETE",
    cache: "no-store",
  });
  if (!response.ok) {
    let detail = `A kampánycsomag törlése nem sikerült (${response.status}).`;
    try {
      const body = await response.json();
      if (typeof body?.detail === "string") {
        detail = body.detail;
      }
    } catch {
      detail = detail;
    }
    throw new Error(detail);
  }
}

export async function downloadChronicle(chronicle) {
  if (chronicle.source === "server") {
    const response = await fetch(`/api/chronicles/${encodeURIComponent(chronicle.id)}`, {
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error("A krónika letöltése nem sikerült.");
    }
    downloadBlob(await response.blob(), chronicleFileName(chronicle));
    return;
  }
  downloadText(
    `${JSON.stringify(chroniclePayload(chronicle), null, 2)}\n`,
    chronicleFileName(chronicle),
  );
}

export async function postCommunityPackage(file, confirm) {
  const data = await file.arrayBuffer();
  const url = `/api/campaigns/import${confirm ? "?confirm=true" : ""}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/zip" },
    body: data,
    cache: "no-store",
  });
  const body = await response.json().catch(() => null);
  if (response.status === 409 && body?.needs_confirmation === true) {
    return { status: "confirm", body };
  }
  if (!response.ok) {
    const detail =
      typeof body?.detail === "string"
        ? body.detail
        : typeof body?.error === "string"
          ? body.error
          : `Az import nem sikerült (${response.status}).`;
    throw new Error(detail);
  }
  return { status: "ok", body };
}

async function postChronicleFile(file) {
  const text = await file.text();
  const response = await fetch("/api/chronicles", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: text,
    cache: "no-store",
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      typeof body?.detail === "string" ? body.detail : "A krónika betöltése nem sikerült.",
    );
  }
  return body;
}

function parseLocalChronicle(text) {
  let value = null;
  try {
    value = JSON.parse(text);
  } catch {
    value = null;
  }
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    value.formatVersion !== "1.0" ||
    typeof value.campaign !== "string" ||
    typeof value.ending !== "string"
  ) {
    throw new Error("Ez a fájl nem kampánykrónika.");
  }
  return value;
}

export async function importChronicle(file, isStatic, storage) {
  if (file.size > 1024 * 1024) {
    throw new Error("A krónika legfeljebb 1 MiB lehet.");
  }
  if (!isStatic) {
    await postChronicleFile(file);
    return;
  }
  storeLocalChronicle(storage, parseLocalChronicle(await file.text()));
}
