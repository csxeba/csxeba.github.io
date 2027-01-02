export const CLIENT_ERROR_LIMIT = 50;

function cameraInfo(camera) {
  if (camera === null || camera === undefined || typeof camera !== "object") {
    return null;
  }
  const rotation =
    camera.rotationIndex ?? camera.rotation ?? null;
  const zoom = camera.zoom ?? null;
  let center = null;
  if (Array.isArray(camera.center) && camera.center.length === 2) {
    center = [camera.center[0], camera.center[1]];
  } else if (Number.isFinite(camera.panX) && Number.isFinite(camera.panZ)) {
    center = [camera.panX, camera.panZ];
  }
  return { rotation, zoom, center };
}

export function buildClientInfo(snapshot, options = {}) {
  const current = snapshot && typeof snapshot === "object" ? snapshot : {};
  const state =
    current.mission && typeof current.mission === "object" ? current.mission : null;
  const win = options.window ?? globalThis.window;
  const location = options.location ?? win?.location ?? globalThis.location;
  const errors = Array.isArray(options.errors) ? options.errors : [];
  const userAgent = options.userAgent ?? win?.navigator?.userAgent ?? "";
  const selectedValue = state?.selected ?? state?.actor ?? null;
  const hoverValue = state?.hover ?? null;
  const targetValue = state?.hoverTarget ?? state?.target ?? current.target ?? null;
  const moveMode = state?.moveMode ?? current.moveMode ?? null;
  const openPanels = Array.isArray(current.openPanels)
    ? current.openPanels.filter((entry) => typeof entry === "string")
    : [];
  return {
    url: typeof location?.href === "string" ? location.href : "",
    game: typeof current.gameId === "string" ? current.gameId : null,
    screen: current.screen ?? null,
    window: {
      width: Number.isFinite(win?.innerWidth) ? win.innerWidth : 0,
      height: Number.isFinite(win?.innerHeight) ? win.innerHeight : 0,
    },
    pixelRatio: Number.isFinite(win?.devicePixelRatio) ? win.devicePixelRatio : 1,
    camera: cameraInfo(current.camera ?? state?.camera ?? null),
    selected: typeof selectedValue === "string" ? selectedValue : null,
    hover: Array.isArray(hoverValue) ? [...hoverValue] : null,
    target: typeof targetValue === "string" ? targetValue : null,
    moveMode: typeof moveMode === "string" ? moveMode : null,
    openPanels,
    errors: errors
      .filter((entry) => typeof entry === "string")
      .slice(-CLIENT_ERROR_LIMIT),
    userAgent,
  };
}
