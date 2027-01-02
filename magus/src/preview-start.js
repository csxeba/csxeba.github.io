export const PREVIEW_PARAM = "probajatek";
const PREVIEW_ID = /^[0-9a-f]{32}$/;

export function previewId(search) {
  const value = new URLSearchParams(search).get(PREVIEW_PARAM);
  return value !== null && PREVIEW_ID.test(value) ? value : null;
}

export function clearPreviewState(document, history, location) {
  document.querySelector(".preview-badge")?.remove();
  const url = new URL(location.href);
  url.searchParams.delete(PREVIEW_PARAM);
  url.searchParams.delete("previewPack");
  url.searchParams.delete("scene");
  history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
}

export function previewLaunch(start) {
  const launch = {
    missionId: start.mission,
    party: start.party,
    scout: start.party[0],
    preview: {
      scope: start.scope,
      node: start.node,
      flags: start.flags ?? {},
      vars: start.vars ?? {},
    },
  };
  if (Number.isInteger(start.seed)) {
    launch.seed = start.seed;
  }
  return launch;
}

export function showPreviewBadge(document, reload) {
  const badge = document.createElement("div");
  badge.className = "preview-badge";
  const label = document.createElement("span");
  label.textContent = "Próbajáték";
  const again = document.createElement("button");
  again.type = "button";
  again.textContent = "Újra innen";
  again.addEventListener("click", reload);
  badge.append(label, again);
  document.body.append(badge);
}

export async function startPreview({ id, fetchImpl, document, reload, launch, fail }) {
  showPreviewBadge(document, reload);
  try {
    const response = await fetchImpl(`/api/preview/${id}`, { cache: "no-store" });
    if (!response.ok) {
      throw new Error("A próbajáték adatai már nincsenek meg. Indítsd újra a szerkesztőből.");
    }
    await launch(previewLaunch(await response.json()));
  } catch (error) {
    fail(error.message);
  }
}
