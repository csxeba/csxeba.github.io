import { previewKey } from "./community-pack-store.js";
import { showPreviewBadge } from "./preview-start.js";

export const MISSING_PREVIEW_MESSAGE =
  "A próbajáték csomagja nem található. Indítsd újra a szerkesztőből.";
export const BROKEN_PREVIEW_MESSAGE =
  "A próbajáték csomagja hibás vagy nem kompatibilis. Indítsd újra a szerkesztőből.";

export function previewPackParams(search) {
  const params = new URLSearchParams(search);
  const projectId = params.get("previewPack");
  const scene = params.get("scene");
  return {
    projectId: typeof projectId === "string" && projectId.trim() !== "" ? projectId.trim() : null,
    scene: typeof scene === "string" && scene.trim() !== "" ? scene.trim() : null,
  };
}

export function previewStartFromRecord(record, scene, fallbackMission = "") {
  const start = record?.start;
  if (
    start === null ||
    typeof start !== "object" ||
    typeof start.scope !== "string" ||
    start.scope === "" ||
    !Array.isArray(start.party) ||
    start.party.length === 0 ||
    !start.party.every((hero) => typeof hero === "string" && hero !== "")
  ) {
    throw new Error(BROKEN_PREVIEW_MESSAGE);
  }
  const node = typeof scene === "string" && scene !== "" ? scene : start.node;
  if (typeof node !== "string" || node === "") {
    throw new Error(BROKEN_PREVIEW_MESSAGE);
  }
  const mission =
    typeof start.mission === "string" && start.mission !== ""
      ? start.mission
      : start.scope.split("/").filter(Boolean).pop() || fallbackMission;
  const result = {
    missionId: mission,
    party: [...start.party],
    scout: start.party[0],
    preview: {
      scope: start.scope,
      node,
      flags: start.flags && typeof start.flags === "object" ? { ...start.flags } : {},
      vars: start.vars && typeof start.vars === "object" ? { ...start.vars } : {},
    },
  };
  if (Number.isInteger(start.seed)) {
    result.seed = start.seed;
  }
  return result;
}

export async function startStaticPreview({ store, engine, search, launch, fail, document, reload }) {
  const { projectId, scene } = previewPackParams(search);
  if (projectId === null) {
    return { started: false, reason: null };
  }
  let record = null;
  try {
    record = await store.get(previewKey(projectId));
  } catch {
    record = null;
  }
  if (record === null || typeof record.package !== "string" || record.package === "") {
    fail(MISSING_PREVIEW_MESSAGE);
    return { started: false, reason: MISSING_PREVIEW_MESSAGE };
  }
  let loaded;
  try {
    loaded = await engine.loadPreview(record.package);
  } catch (error) {
    const detail = error instanceof Error && error.message !== "" ? error.message : "";
    fail(detail ? `${BROKEN_PREVIEW_MESSAGE} (${detail})` : BROKEN_PREVIEW_MESSAGE);
    return { started: false, reason: BROKEN_PREVIEW_MESSAGE };
  }
  let start;
  try {
    start = previewStartFromRecord(record, scene, loaded?.campaigns?.[0]?.id ?? "");
  } catch (error) {
    fail(BROKEN_PREVIEW_MESSAGE);
    return { started: false, reason: BROKEN_PREVIEW_MESSAGE };
  }
  showPreviewBadge(document, reload);
  await launch(start);
  return { started: true, start };
}
