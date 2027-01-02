import { availableScenes, isStaticMode, loadFight as fetchFight, staticMeta } from "./fight-source.js";
import { createMenuMusic } from "./menu-music.js";
import { createTitleLoaderState, titleLoaderView } from "./title-loader-model.js";
import { loadAssets3d } from "./assets3d.js";
import { getBrowserEngine } from "./browser-engine.js";
import { createPlayback } from "./playback.js";
import { createScene3d } from "./scene3d.js";
import { potionIcon } from "./potion-icon.js";
import { POTION_TIER_NAMES } from "./potion-model.js";
import { potionDetailLines } from "./potion-option-view.js";
import { createHud } from "./hud.js";
import { createMissionLog, revealCombatLog } from "./mission-log.js";
import { MODE_NAMES } from "./decision-model.js";
import { eventDuration } from "./anim-model.js";
import { backdropEnabled, setBackdropEnabled, watchBackdropPresence } from "./graphics-settings.js";
import { createPacer } from "./pacing.js";
import { createTimeline, beatHoldsCamera } from "./combat-timeline-model.js";
import {
  attackCinematic,
  damageCinematic,
  feintDamage,
  initiativeCinematic,
} from "./attack-cinematic-model.js";
import { cinematicFor, powerCinematic, powerResistCinematic } from "./dice-cinematic-model.js";
import { cinematicDetailAllowed, normalizeCinematicDetail } from "./cinematic-mode-model.js";
import { createDiceCinematic } from "./dice-cinematic.js";
import { createCharacterSheetPanel } from "./character-sheet.js";
import { overlaySheet } from "./character-sheet-model.js";
import { createLoadoutIcons } from "./loadout-icons.js";
import { createLoadoutPanel } from "./loadout-panel.js";
import { openCreator } from "./creator.js";
import {
  DEBUG_SENSE_KEY,
  attachedCampaignId,
  createMission,
  loadMissions,
} from "./mission.js";
import { createSession, webSocketTransport } from "./session.js";
import { createWorldMap } from "./world-map.js";
import { ornamentIconPath } from "./character-sheet-icons.js";
import { clearPreviewState, previewId, startPreview } from "./preview-start.js";
import {
  attachRequest,
  attachTransport,
  attachUrl,
  fightOutcomeText,
  fightPlayerSide,
  gameSocketUrl,
  memoryStorage,
  newGameId,
  shouldInitServerFeatures,
  signalReady,
} from "./live-game.js";
import { protagonistId } from "./world-map-model.js";
import { campaignDefaultClass } from "./campaign-model.js";
import { renderCampaignMenu } from "./campaign-menu-view.js";
import { campaignTitle, chronicleImportValues } from "./campaign-menu-model.js";
import {
  downloadBlob,
  loadChronicleEntries,
  storeLocalChronicle,
} from "./chronicle-store.js";
import {
  deleteCampaign,
  downloadChronicle,
  exportCampaignBytes,
  importChronicle,
  postCommunityPackage,
} from "./campaign-actions.js";
import {
  createMissionSelectorPanel,
  createPartyPanel,
  createTargetActionMenu,
} from "./mission-panels.js";
import { partyErrors } from "./mission-model.js";
import { fillModeOptions } from "./start-modes.js";
import {
  campaignLoadoutPanel,
  campaignLocation,
  campaignLocationRoster,
} from "./campaign-travel.js";
import {
  applySeedBounds,
  currentScene,
  fillSceneOptions,
  fillSideOptions,
} from "./scene-options.js";
import { createZoomGauge } from "./zoom-gauge.js";
import { createRollFeed } from "./roll-feed.js";
import { createSoundEngine } from "./sound.js";
import { createVoicePlayer } from "./voice.js";
import { createHeroPreviewStage } from "./hero-preview.js";
import { createPortraitIcons } from "./portrait-icons.js";
import { createWeaponHud } from "./weapon-hud.js";
import { abilityLabelClass, createHudDetailsToggle } from "./hud-compact.js";
import { shouldIgnoreSyntheticClick } from "./touch-input-model.js";
import {
  createPanInputState,
  isPanKey,
  shouldPreventHeldPanRepeat,
} from "./pan-input-model.js";
import { createSavePanel, formatSavedAt, slotLabel } from "./save-panel.js";
import { createConfirmDialog, createConnectionLostDialog } from "./confirm-dialog.js";
import { createLegalUi } from "./legal-ui.js";
import { autosaveExists } from "./campaign-guard.js";
import { ABILITY_ICONS } from "./ability-icons.js";
import {
  deleteSave,
  downloadSaveFile,
  latestCampaignSave,
  latestMissionSave,
  readSave,
  saveEntries,
  writeSave,
} from "./save-store.js";

const SPEED_FACTORS = {
  "0.5": 2,
  "1": 1,
  "2": 0.5,
  "4": 0.25,
};
const MODE_ICONS = {
  walk: "🚶",
  sprint: "💨",
};
const ABILITY_LABELS = {
  attack: "Támadás",
  charge: "Roham",
  aim: "Célzás",
  shield_bash: "Pajzslökés",
  shield: "Pszi-pajzs",
  disarm: "Lefegyverzés",
  defend: "Védekező harc",
  delay: "Kivárás",
  pass: "Kihagyás",
  search: "Keresés (K)",
  enter_combat: "Harc mód",
  exit_combat: "Kilépés a harcból",
  power: "Képességek",
};
const MOVE_MODE_ORDER = ["sprint", "walk"];

const elements = {
  titleScreen: document.getElementById("title-screen"),
  titleLoader: document.getElementById("title-loader"),
  titleLoaderLabel: document.getElementById("title-loader-label"),
  engineProgress: document.getElementById("engine-progress"),
  engineRetry: document.getElementById("engine-retry"),
  engineReplayFallback: document.getElementById("engine-replay-fallback"),
  titleLoaderStatus: document.getElementById("title-loader-status"),
  titleMessage: document.getElementById("title-attach-message"),
  enterGame: document.getElementById("enter-game"),
  continueButton: document.getElementById("continue-button"),
  menuSoundToggle: document.getElementById("menu-sound-toggle"),
  missionScreen: document.getElementById("mission-screen"),
  missionHeading: document.getElementById("mission-heading"),
  missionTagline: document.getElementById("mission-tagline"),
  officialSection: document.getElementById("official-section"),
  officialPicker: document.getElementById("official-picker"),
  campaignSection: document.getElementById("campaign-section"),
  campaignPicker: document.getElementById("campaign-picker"),
  communitySection: document.getElementById("community-section"),
  communityPicker: document.getElementById("community-picker"),
  communityImportButton: document.getElementById("community-import"),
  communityImportInput: document.getElementById("community-import-input"),
  communityStatus: document.getElementById("community-status"),
  chronicleSection: document.getElementById("chronicle-section"),
  chronicleList: document.getElementById("chronicle-list"),
  chronicleLoadInput: document.getElementById("chronicle-load-input"),
  standaloneSection: document.getElementById("standalone-section"),
  missionPicker: document.getElementById("mission-picker"),
  missionStatus: document.getElementById("mission-status"),
   worldMapScreen: document.getElementById("world-map-screen"),
  worldMapRoot: document.getElementById("world-map-root"),
  creatorScreen: document.getElementById("creator-screen"),
  creatorRoot: document.getElementById("creator-root"),
  replayForm: document.getElementById("replay-form"),
  replaySeed: document.getElementById("replay-seed-input"),
  partyScreen: document.getElementById("party-screen"),
  partyForm: document.getElementById("party-form"),
  partyBack: document.getElementById("party-back"),
  partyMissionTitle: document.getElementById("party-mission-title"),
  partyMissionSubtitle: document.getElementById("party-mission-subtitle"),
  partyStatus: document.getElementById("party-status"),
  loadoutScreen: document.getElementById("loadout-screen"),
  loadoutSetup: document.getElementById("loadout-setup"),
  sceneScreen: document.getElementById("scene-screen"),
  sceneBottom: document.getElementById("scene-bottom"),
  modeField: document.getElementById("mode-field"),
  modeSelect: document.getElementById("mode-select"),
  scene: document.getElementById("scene-select"),
  seed: document.getElementById("seed-input"),
  side: document.getElementById("side-select"),
  canvas: document.getElementById("board"),
  overlay: document.getElementById("board-overlay"),
  rotateLeft: document.getElementById("rotate-left"),
  rotateRight: document.getElementById("rotate-right"),
  panUp: document.getElementById("pan-up"),
  panLeft: document.getElementById("pan-left"),
  panCenter: document.getElementById("pan-center"),
  panRight: document.getElementById("pan-right"),
  panDown: document.getElementById("pan-down"),
  zoomGauge: document.getElementById("zoom-gauge"),
  zoomGaugeFill: document.getElementById("zoom-gauge-fill"),
  zoomGaugeValue: document.getElementById("zoom-gauge-value"),
  portraits: document.getElementById("portraits"),
  initiative: document.getElementById("initiative-track"),
  round: document.getElementById("round-label"),
  log: document.getElementById("log-list"),
  logCard: document.getElementById("log-card"),
  logToggle: document.getElementById("log-toggle"),
  status: document.getElementById("status"),
  soundToggle: document.getElementById("sound-toggle"),
  menu: document.getElementById("menu-toggle"),
  playToggle: document.getElementById("play-toggle"),
  stepBack: document.getElementById("step-back"),
  stepForward: document.getElementById("step-forward"),
  speed: document.getElementById("speed-select"),
  cinematicMode: document.getElementById("cinematic-mode-select"),
  backdropToggle: document.getElementById("backdrop-toggle"),
  objectivePanel: document.getElementById("objective-panel"),
  objectiveList: document.getElementById("objective-list"),
  waveBanner: document.getElementById("wave-banner"),
  replayControls: document.getElementById("replay-controls"),
  abilityBar: document.getElementById("ability-bar"),
  powersFavorites: document.getElementById("powers-favorites"),
  castPrompt: document.getElementById("cast-prompt"),
  weaponHud: document.getElementById("weapon-hud"),
  hudDetailsToggle: document.getElementById("hud-details-toggle"),
  actionBanner: document.getElementById("action-banner"),
  stalemateWarning: document.getElementById("stalemate-warning"),
  startButton: document.getElementById("start-button"),
  sceneField: document.getElementById("scene-field"),
  sideField: document.getElementById("side-field"),
  missionSetup: document.getElementById("mission-setup"),
  missionMoney: document.getElementById("mission-money"),
  missionInventory: document.getElementById("mission-inventory"),
  missionSaveButton: document.getElementById("mission-save-button"),
  missionAbort: document.getElementById("mission-abort"),
  viewReturn: document.getElementById("view-return"),
  missionGuide: document.getElementById("mission-guide"),
  missionGuideStep: document.getElementById("mission-guide-step"),
  missionGuideTitle: document.getElementById("mission-guide-title"),
  missionGuideText: document.getElementById("mission-guide-text"),
  missionGuideAck: document.getElementById("mission-guide-ack"),
  targetActionMenu: document.getElementById("target-action-menu"),
};

function safeStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function syncContinueButton() {
  if (elements.continueButton === null) {
    return;
  }
  const { entries } = saveEntries(safeStorage());
  elements.continueButton.hidden = entries.length === 0;
}

function readCinematicDetail() {
  try {
    return normalizeCinematicDetail(globalThis.localStorage?.getItem("magus-cinematic-detail"));
  } catch {
    return "full";
  }
}

function persistCinematicDetail(value) {
  try {
    globalThis.localStorage?.setItem("magus-cinematic-detail", value);
  } catch {
    return;
  }
}

let cinematicDetail = readCinematicDetail();
if (elements.cinematicMode !== null) {
  elements.cinematicMode.value = cinematicDetail;
  elements.cinematicMode.addEventListener("change", () => {
    cinematicDetail = normalizeCinematicDetail(elements.cinematicMode.value);
    persistCinematicDetail(cinematicDetail);
  });
}
if (elements.backdropToggle !== null) {
  elements.backdropToggle.checked = backdropEnabled();
  elements.backdropToggle.addEventListener("change", () => {
    setBackdropEnabled(elements.backdropToggle.checked);
  });
  watchBackdropPresence((present) => {
    elements.backdropToggle.parentElement.hidden = !present;
  });
}

const zoomGauge = createZoomGauge(
  elements.zoomGauge,
  elements.zoomGaugeFill,
  elements.zoomGaugeValue,
);
const sound = createSoundEngine();
const menuMusic = createMenuMusic({ isMuted: () => sound.isMuted() });
const voice = createVoicePlayer({ isMuted: () => sound.isMuted() });
const rollFeed = createRollFeed(elements.sceneScreen);
const replayCinematic = createDiceCinematic(elements.sceneScreen, {
  portraitIcon: (entry) => {
    const fighter = (response?.fighters ?? []).find((candidate) => candidate.id === entry?.id);
    return fighter === undefined ? null : (portraitIcons?.iconFor(fighter) ?? null);
  },
});
const weaponHud =
  elements.weaponHud === null
    ? null
    : createWeaponHud(elements.weaponHud, {
        weaponIcon: (weapon) => mission?.weaponIcon?.(weapon) ?? null,
        onDraw: (slot, offSlot) => mission?.chooseDraw?.(slot, offSlot),
        onStance: (stance, defenceSlot) => mission?.chooseStance?.(stance, defenceSlot),
        onRage: () => mission?.chooseRage?.(),
      });
createHudDetailsToggle(elements.hudDetailsToggle, elements.sceneBottom);

function unlockAudio() {
  sound.unlock();
  menuMusic.unlock();
}

window.addEventListener("pointerdown", unlockAudio, { once: true, capture: true });
window.addEventListener("keydown", unlockAudio, { once: true, capture: true });

function nodeHasClass(node, name) {
  if (node === null || node === undefined) {
    return false;
  }
  if (node.classList !== undefined && typeof node.classList.contains === "function") {
    return node.classList.contains(name);
  }
  return typeof node.className === "string" && node.className.split(/\s+/).includes(name);
}

const targetActionMenu = createTargetActionMenu(elements.targetActionMenu, {
  onSelect: (action) => {
    mission?.sendTargetAction?.(action);
  },
  fallbackFocus: () => elements.canvas,
});

document.addEventListener("pointerdown", (event) => {
  if (targetActionMenu.isOpen() && !targetActionMenu.contains(event?.target)) {
    targetActionMenu.close();
  }
});

const savePanel = createSavePanel({
  container: document.body,
  storage: safeStorage(),
  onLoad: (snapshot) => {
    startMissionFromSave(snapshot);
  },
  onSave: (slot) => {
    mission?.requestSave?.(slot);
  },
  onDelete: () => {
    syncContinueButton();
  },
  onDownload: (snapshot, { savedAt } = {}) => {
    downloadSaveFile(snapshot, { savedAt: savedAt ?? "" });
  },
  onUpload: (snapshot) => {
    startMissionFromSave(snapshot);
  },
  onOpen: () => {
    clearPanInput();
    mission?.setModalOpen?.("save", true);
  },
  onClose: () => {
    mission?.setModalOpen?.("save", false);
    syncContinueButton();
  },
});

function applySoundToggle(toggle, muted) {
  if (toggle === null) {
    return;
  }
  toggle.textContent = muted ? "🔇" : "🔊";
  toggle.setAttribute("aria-pressed", String(muted));
  toggle.title = muted ? "Hang kikapcsolva" : "Hang bekapcsolva";
}

function syncSoundToggle() {
  const muted = sound.isMuted();
  applySoundToggle(elements.soundToggle, muted);
  applySoundToggle(elements.menuSoundToggle, muted);
  menuMusic.syncMute();
}

function fighterNameMap(fighters) {
  const names = new Map();
  if (!Array.isArray(fighters)) {
    return names;
  }
  for (const fighter of fighters) {
    if (fighter && fighter.id !== undefined && fighter.id !== null) {
      names.set(fighter.id, fighter.name ?? fighter.id);
    }
  }
  return names;
}

function handleSceneEvents(events) {
  sound.playEvents(events);
}

syncSoundToggle();

let scenes = [];
let scenesPromise = null;
let staticMode = false;
let response = null;
let playback = null;
let replayLog = null;
let replayLogSeen = 0;
let pacer = null;
let timeline = null;
let renderer = null;
let hud = null;
let assets = null;
let playing = false;
let lastHudIndex = -2;
let sceneLabel = "";
let abilityOpen = null;
let lastRequestId = null;
let toastEl = null;
let toastTimer = null;
let endCard = null;
let lastSpeedFactor = SPEED_FACTORS[elements.speed.value] ?? 1;
let loadSeq = 0;
let mission = null;
let missionList = [];
let missionEntry = null;
let missionPanel = null;
let loadoutPanel = null;
const loadoutIcons = createLoadoutIcons({
  loadAssets: async () => (assets ??= await loadAssets3d()),
  onReady: () => loadoutPanel?.refresh(),
});
let loadoutParty = [];
let loadoutScout = "";
let missionsLoading = false;
let missionsLoadingPromise = null;
let campaignList = [];
let chronicleList = [];
let chosenChronicles = {};
let communityStatusText = "";
let communityStatusError = false;
let campaignsLoading = false;
let selectedCampaignId = null;
let campaignConnection = null;
let creator = null;
let creatorConnection = null;
let worldMap = null;
let heroPreviewStage = null;
let previewLoadSeq = 0;
let missionScreenToken = 0;
let playPanel = null;
let feedback = null;
let errorCollector = null;
let serverStatus = null;
let debugMode = false;
let currentDebugSense = false;
let portraitIcons = null;
let replayPlayerSide = null;
let replaySheetPanel = null;
let replaySheetSignature = null;
let replaySheetHeroId = null;
let lastSeenSaveCount = 0;
let currentGameId = null;
let currentSpectator = false;
let rejoining = false;
let campaignTravelPending = false;
let campaignMapRequested = false;
let attachConnection = null;
let attachedFight = null;
let lastInterrupt = 0;
const ATTACH_TIMEOUT_MS = 5000;
const GAME_GONE_MESSAGE = "Ez a játék már nem fut.";

const legalUi = createLegalUi({
  storage: safeStorage(),
  search: window.location.search,
  onModalChange: (open) => mission?.setModalOpen?.("legal", open),
});
legalUi.bindControls();

function serverTransport({ id = newGameId(), spectator = false } = {}) {
  const transport = webSocketTransport(gameSocketUrl(id, { spectator }));
  currentGameId = id;
  currentSpectator = spectator === true;
  const close = transport.close;
  transport.close = () => {
    if (currentGameId === id) {
      currentGameId = null;
    }
    close();
  };
  transport.onClose?.(() => {
    if (currentGameId === id) {
      currentGameId = null;
    }
  });
  return transport;
}

function rejoinGame() {
  if (rejoining || currentGameId === null) {
    return;
  }
  rejoining = true;
  window.location.replace(attachUrl(currentGameId, { spectator: currentSpectator }));
}

function watchRejoin(session, connection = null) {
  for (const type of ["mission_briefing", "mission_state", "mission_loaded"]) {
    session.on(type, () => {
      if (currentScreen !== "world-map" || mission !== null) {
        return;
      }
      if (campaignTravelPending || connection?.traveling === true) {
        return;
      }
      rejoinGame();
    });
  }
  session.on("campaign_state", () => {
    if (mission === null || campaignMapRequested || connection?.mapRequested === true) {
      return;
    }
    rejoinGame();
  });
}

function clearAttachQuery() {
  if (typeof window?.history?.replaceState !== "function") {
    return;
  }
  const url = new URL(window.location.href);
  if (!url.searchParams.has("jatek") && !url.searchParams.has("nezo")) {
    return;
  }
  url.searchParams.delete("jatek");
  url.searchParams.delete("nezo");
  window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
}

function showAttachFailure(message = GAME_GONE_MESSAGE) {
  showScreen("title");
  setTitleLoaderState(createTitleLoaderState());
  if (elements.titleMessage !== null) {
    elements.titleMessage.textContent = message;
    elements.titleMessage.hidden = false;
  }
  clearAttachQuery();
}

function enterSpectatorMode() {
  document.body.classList.add("is-spectator");
  sound.setSessionMuted(true);
  voice.stop();
  syncSoundToggle();
}

function closeAttachConnection() {
  const connection = attachConnection;
  attachConnection = null;
  connection?.transport?.close?.();
}

function setMissionStatus(message, isError = false) {
  elements.missionStatus.textContent = message;
  elements.missionStatus.classList.toggle("is-error", isError);
}

function setPartyStatus(message, isError = false) {
  elements.partyStatus.textContent = message;
  elements.partyStatus.classList.toggle("is-error", isError);
}

function setSceneStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle("is-error", isError);
}

function readDebugMode() {
  try {
    const params = new URLSearchParams(window.location.search);
    const storage = window.sessionStorage;
    if (params.get("debug") === "1") {
      storage.setItem("magus-debug", "1");
      return true;
    }
    return storage.getItem("magus-debug") === "1";
  } catch {
    return false;
  }
}

function appTitle(state) {
  const missionTitle = state?.mission?.title;
  if (typeof missionTitle === "string" && missionTitle !== "") {
    return missionTitle;
  }
  const campaign = campaignConnection?.state;
  if (campaign && typeof campaign.title === "string" && campaign.title !== "") {
    return campaign.title;
  }
  const stateCampaign = state?.campaign?.title;
  if (typeof stateCampaign === "string" && stateCampaign !== "") {
    return stateCampaign;
  }
  const missionId = state?.mission?.id;
  if (typeof missionId === "string" && missionId !== "") {
    if (
      missionEntry !== null &&
      missionEntry.id === missionId &&
      typeof missionEntry.title === "string"
    ) {
      return missionEntry.title;
    }
    const entry = Array.isArray(missionList)
      ? missionList.find((item) => item?.id === missionId)
      : null;
    if (entry && typeof entry.title === "string") {
      return entry.title;
    }
  }
  if (
    missionEntry !== null &&
    (currentScreen === "party" || currentScreen === "loadout") &&
    typeof missionEntry.title === "string"
  ) {
    return missionEntry.title;
  }
  return "";
}

function appSnapshot() {
  const state = mission === null ? null : mission.state();
  const camera = state?.camera ?? renderer?.getCameraView?.() ?? null;
  const openPanels = [];
  if (mission !== null) {
    if (mission.isCharacterSheetOpen?.()) {
      openPanels.push("character-sheet");
    }
    if (mission.isPowerPanelOpen?.()) {
      openPanels.push("power");
    }
  }
  if (targetActionMenu.isOpen()) {
    openPanels.push("target-actions");
  }
  if (savePanel.isOpen?.()) {
    openPanels.push("save");
  }
  if (activeConfirmDialog !== null) {
    openPanels.push("confirm");
  }
  if (feedback?.isOpen?.()) {
    openPanels.push("feedback");
  }
  if (playPanel?.isOpen?.()) {
    openPanels.push("claude-panel");
  }
  return {
    gameId: currentGameId,
    screen: currentScreen,
    title: appTitle(state),
    scene: typeof state?.sceneName === "string" ? state.sceneName : "",
    mission: state,
    camera,
    openPanels,
  };
}

function renderCaptureFrame() {
  if (mission !== null) {
    mission.renderNow?.();
    return;
  }
  if (renderer !== null && playback !== null && hud !== null) {
    drawFrame(1);
  }
}

function feedbackVisible() {
  return true;
}

function updateFeedbackVisibility() {
  feedback?.setVisible?.(feedbackVisible());
}

function openAgentGame(gameId) {
  if (typeof gameId !== "string" || gameId === "") {
    return;
  }
  const target = attachUrl(gameId);
  if (mission !== null || currentGameId !== null || campaignConnection !== null) {
    showConfirmDialog({
      titleText: "Játék váltása",
      questionText:
        "Claude új játékot nyitott. Az aktuális játékod helyett az új játék nyílik meg. Folytatod?",
      confirmText: "Átváltás",
      cancelText: "Mégse",
      onConfirm: () => {
        window.location.assign(target);
      },
    });
    return;
  }
  window.location.assign(target);
}

async function initBugReporter({ mode, status = null, staticInfo = null }) {
  try {
    const { createBugReporterRuntime } = await import("./feedback/runtime.js");
    const result = createBugReporterRuntime({
      document, window, mode, status, staticInfo, errorCollector,
      render: renderCaptureFrame, snapshot: appSnapshot,
      state: () => (mission === null ? null : mission.state()),
      journal: () => (typeof mission?.journal === "function" ? mission.journal() : null),
      setModalOpen: (open) => {
        if (open) clearPanInput();
        mission?.setModalOpen?.("feedback", open);
      },
    });
    errorCollector = result.errorCollector;
    feedback = result.feedback;
    feedback.setVisible(true);
    return result;
  } catch {
    return null;
  }
}

async function initServerFeatures() {
  let status = null;
  try {
    const response = await fetch("/api/play/status", { cache: "no-store", credentials: "same-origin" });
    if (response.ok) status = await response.json();
  } catch {
    status = null;
  }
  if (status !== null && typeof status === "object") {
    serverStatus = status;
    debugMode = readDebugMode();
  }
  const reporter = await initBugReporter({
    mode: "server", status: serverStatus, staticInfo: { bugReportUrl: window.MAGUS_BUG_REPORT_URL ?? null },
  });
  if (status === null || typeof status !== "object" || reporter === null) return;
  try {
    const panelModule = await import("./play-panel.js");
    playPanel = panelModule.createPlayPanel({
      document,
      window,
      context: appSnapshot,
      openGame: openAgentGame,
      capture: reporter.capture,
    });
    playPanel.refresh();
  } catch {
    return;
  }
}

function userSpeedFactor() {
  return SPEED_FACTORS[elements.speed.value] ?? 1;
}

function speedFactor() {
  return userSpeedFactor();
}

function applyPlaybackSpeed(factor = speedFactor()) {
  const target = 1 / factor;
  if (renderer?.getTimeScale?.() !== target) {
    renderer?.setTimeScale?.(target);
  }
}

function replayDescriptor(beat, fighters) {
  if (beat.kind === "attack") {
    return attackCinematic({ attack: beat.attack ?? null, fighters });
  }
  if (beat.kind === "damage") {
    return damageCinematic({
      attack: beat.attack ?? null,
      location: beat.location ?? null,
      damage: beat.damage ?? null,
      fighters,
    });
  }
  if (beat.kind === "feint_bonus") {
    return feintDamage({
      attack: beat.attack ?? null,
      feint: beat.feint ?? null,
      fighters,
    });
  }
  if (beat.kind === "initiative") {
    return initiativeCinematic({
      initiative: beat.initiative ?? null,
      fighters,
      hidden: new Set(),
    });
  }
  if (beat.kind === "power") {
    return powerCinematic(beat.power ?? null, fighters);
  }
  if (beat.kind === "power_resist") {
    return powerResistCinematic(beat.resist ?? null, fighters);
  }
  return cinematicFor(beat.kind, {
    fighters,
    wear: beat.wear ?? null,
    check: beat.check ?? null,
    changes: beat.changes ?? null,
    status: beat.status ?? null,
  });
}

function replayBeat(beat) {
  if (beat.type === "card") {
    rollFeed.push(beat.event, fighterNameMap(response?.fighters), beat.lifetimeMs * userSpeedFactor());
    return null;
  }
  if (beat.type === "camera_release") {
    replayCinematic.releaseCamera(renderer);
    return null;
  }
  if (beat.type === "cinematic") {
    if (renderer === null) {
      return null;
    }
    const live = playback.state().fighters;
    const fighters = (response?.fighters ?? []).map((fighter) => ({
      ...fighter,
      position: live[fighter.id]?.pos ?? fighter.position,
    }));
    const descriptor = replayDescriptor(beat, fighters);
    if (descriptor === null) {
      return null;
    }
    if (
      !cinematicDetailAllowed(beat.kind, {
        mode: cinematicDetail,
        notable: descriptor.notable === true,
      })
    ) {
      return null;
    }
    return replayCinematic.play(descriptor, {
      scene3d: renderer,
      holdCamera: beatHoldsCamera(beat),
    });
  }
  return null;
}

function updatePlayButton() {
  elements.playToggle.textContent = playing ? "Szünet" : "Lejátszás";
  elements.playToggle.setAttribute("aria-pressed", String(playing));
  if (sceneLabel !== "") {
    let state = "⏸ Szünet";
    if (playing) {
      state = "▶ Lejátszás";
    } else if (playbackAtEnd()) {
      state = "■ Vége";
    }
    setSceneStatus(`${state} · ${sceneLabel}`);
  }
}

function playbackAtEnd() {
  if (playback === null || pacer === null) {
    return false;
  }
  return playback.done() && (pacer.isFinished() || pacer.pausedTween(speedFactor()) === null);
}

function pause() {
  playing = false;
  if (pacer !== null) {
    pacer.pause(performance.now());
  }
  updatePlayButton();
}

function syncReplayLog(state) {
  if (response === null || playback === null) {
    return;
  }
  if (replayLog === null || state.index < replayLogSeen - 1) {
    replayLog = createMissionLog(response.fighters ?? [], new Set(), response.scene ?? null);
    replayLogSeen = 0;
  }
  replayLogSeen = revealCombatLog(replayLog, playback, replayLogSeen, {
    fighters: response.fighters ?? [],
    hidden: new Set(),
  });
}

function drawFrame(tween) {
  if (playback === null || renderer === null || hud === null) {
    return;
  }
  const state = playback.state();
  renderer.draw(state, tween, !playing);
  if (state.index !== lastHudIndex) {
    const event = state.event ?? state.lastEvent;
    if (state.index > lastHudIndex && event && event.type !== "none") {
      sound.playEvent(event);
    }
    syncReplayLog(state);
    hud.update(state, null, replayLog);
    lastHudIndex = state.index;
    updateReplaySheet();
  }
  if (playbackAtEnd() && !playing) {
    ensureEndCard();
    endCard.hidden = false;
  } else {
    hideEndCard();
  }
}

function syncZoomGauge() {
  const zoom = mission !== null ? mission.getZoom() : renderer?.getZoom() ?? null;
  if (zoom !== null) {
    zoomGauge.update(zoom);
  }
}

function tick(now) {
  requestAnimationFrame(tick);
  if (panInput.active() && !canPanFromKeyboard(document.activeElement)) {
    clearPanInput();
  }
  if (mission !== null) {
    mission.tick(now);
    syncZoomGauge();
    return;
  }
  tickScene(now);
  syncZoomGauge();
}

function tickScene(now) {
  if (playback === null || renderer === null || hud === null) {
    return;
  }
  const factor = speedFactor();
  applyPlaybackSpeed(factor);
  if (pacer !== null && factor !== lastSpeedFactor) {
    pacer.retime(now, lastSpeedFactor, factor);
    lastSpeedFactor = factor;
  }
  let tween = 1;
  if (playing && pacer !== null) {
    tween = pacer.advance(now, factor);
    if (pacer.isFinished()) {
      pause();
    }
  } else if (pacer !== null) {
    tween = pacer.pausedTween(factor) ?? 1;
  }
  drawFrame(tween);
}

function togglePlay() {
  if (playback === null || pacer === null) {
    return;
  }
  if (playing) {
    pause();
    return;
  }
  if (playbackAtEnd()) {
    replayCinematic.clear();
    applyPlaybackSpeed();
    playback.seek(-1);
    lastHudIndex = -2;
  }
  hideEndCard();
  playing = true;
  pacer.resume(performance.now());
  updatePlayButton();
}

function stepForward() {
  if (playback === null) {
    return;
  }
  hideEndCard();
  pause();
  replayCinematic.clear();
  applyPlaybackSpeed();
  playback.step();
  pacer?.clearPause();
  updatePlayButton();
}

function stepBack() {
  if (playback === null) {
    return;
  }
  hideEndCard();
  pause();
  replayCinematic.clear();
  applyPlaybackSpeed();
  playback.stepBack();
  pacer?.clearPause();
  updatePlayButton();
}

let currentScreen = "title";
let titleLoaderState = createTitleLoaderState();

function setTitleLoaderState(patch) {
  titleLoaderState = { ...titleLoaderState, ...patch };
  renderTitleLoader();
}

function renderTitleLoader() {
  const view = titleLoaderView(titleLoaderState);
  if (elements.titleLoader !== null) {
    elements.titleLoader.hidden = !view.visible;
  }
  if (elements.titleLoaderLabel !== null) {
    elements.titleLoaderLabel.textContent = view.labelText;
  }
  if (elements.engineProgress !== null) {
    elements.engineProgress.value = view.percent;
  }
  if (elements.engineRetry !== null) {
    elements.engineRetry.hidden = !view.showRetry;
  }
  if (elements.engineReplayFallback !== null) {
    elements.engineReplayFallback.hidden = !view.showReplayFallback;
  }
  if (elements.titleLoaderStatus !== null) {
    elements.titleLoaderStatus.textContent = view.statusText;
  }
  if (elements.enterGame !== null) {
    elements.enterGame.disabled = view.enterDisabled;
  }
  if (elements.continueButton !== null) {
    elements.continueButton.disabled = view.continueDisabled;
  }
}

renderTitleLoader();

function clearTitleMessage() {
  if (elements.titleMessage !== null) {
    elements.titleMessage.textContent = "";
    elements.titleMessage.hidden = true;
  }
}

function showScreen(name) {
  clearPanInput();
  currentScreen = name;
  menuMusic.setScreen(name);
  if (elements.menuSoundToggle !== null) {
    elements.menuSoundToggle.hidden = name === "scene";
  }
  const screens = {
    title: elements.titleScreen,
    missions: elements.missionScreen,
     party: elements.partyScreen,
    loadout: elements.loadoutScreen,
    "world-map": elements.worldMapScreen,
    creator: elements.creatorScreen,
    scene: elements.sceneScreen,
  };
  for (const [key, screen] of Object.entries(screens)) {
    if (screen !== null) {
      screen.hidden = key !== name;
    }
  }
  if (name === "party") {
    heroPreviewStage?.resume();
  } else {
    heroPreviewStage?.pause();
  }
  if (name === "title") {
    syncContinueButton();
  } else {
    clearTitleMessage();
  }
  if (name !== "scene" && currentDebugSense) {
    currentDebugSense = false;
    updateFeedbackVisibility();
  }
  playPanel?.refresh?.();
}

function dismissTitleScreen() {
  if (titleLoaderView(titleLoaderState).enterDisabled) {
    return;
  }
  sound.play("ui_click");
  showScreen("missions");
  syncMissionMode();
}

function showScene() {
  missionScreenToken += 1;
  showScreen("scene");
}

function hideToast() {
  if (toastEl !== null) {
    toastEl.hidden = true;
  }
  if (toastTimer !== null) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
}

function clearSceneArtifacts() {
  targetActionMenu.close();
  weaponHud?.update(null);
  elements.portraits.replaceChildren();
  elements.log.replaceChildren();
  replayLog = null;
  replayLogSeen = 0;
  elements.round.textContent = "";
  clearInitiativeStrip();
}

function clearInitiativeStrip() {
  if (elements.initiative !== null && elements.initiative !== undefined) {
    elements.initiative.replaceChildren();
    elements.initiative.hidden = true;
  }
}

function disposePortraitIcons() {
  portraitIcons?.dispose();
  portraitIcons = null;
}

function leaveScene() {
  loadSeq += 1;
  closeReplaySheet();
  replaySheetHeroId = null;
  replayPlayerSide = null;
  rollFeed.clear();
  replayCinematic.clear();
  renderer?.setTimeScale?.(1);
  pause();
  if (mission !== null) {
    mission.stop();
    mission = null;
  }
  closeAttachConnection();
  if (attachedFight !== null) {
    attachedFight.element?.remove?.();
    attachedFight = null;
  }
  renderGuide(null);
  elements.sceneScreen.classList.remove("is-combat");
  if (elements.missionAbort !== null) {
    elements.missionAbort.hidden = true;
    elements.missionAbort.textContent = "Küldetés feladása";
  }
  if (elements.missionMoney !== null) {
    elements.missionMoney.hidden = true;
  }
  if (elements.missionInventory !== null) {
    elements.missionInventory.hidden = true;
  }
  abilityOpen = null;
  lastRequestId = null;
  hideToast();
  hideEndCard();
  playback = null;
  pacer = null;
  renderer?.dispose();
  renderer = null;
  hud = null;
  response = null;
  sceneLabel = "";
  disposePortraitIcons();
  clearSceneArtifacts();
  weaponHud?.update(null);
  elements.abilityBar.replaceChildren();
  elements.abilityBar.hidden = true;
  if (elements.powersFavorites !== null) {
    elements.powersFavorites.replaceChildren();
    elements.powersFavorites.hidden = true;
  }
  if (elements.castPrompt !== null) {
    elements.castPrompt.replaceChildren();
    elements.castPrompt.hidden = true;
  }
  if (elements.actionBanner !== null) {
    elements.actionBanner.hidden = true;
  }
  elements.replayControls.hidden = true;
  elements.round.hidden = false;
  lastSeenSaveCount = 0;
  if (elements.missionSaveButton !== null) {
    elements.missionSaveButton.hidden = true;
    elements.missionSaveButton.disabled = true;
    elements.missionSaveButton.title = "";
  }
  syncContinueButton();
}

function showMissions() {
  leaveScene();
  closeCampaignConnection();
  disposeHeroPreview();
  showScreen("missions");
  syncMissionMode();
}

let activeConfirmDialog = null;

function showConfirmDialog(options) {
  clearPanInput();
  if (activeConfirmDialog !== null) {
    activeConfirmDialog.close?.();
    mission?.setModalOpen?.("confirm", false);
  }
  activeConfirmDialog = createConfirmDialog({
    container: document.body,
    ...options,
    onConfirm: () => {
      activeConfirmDialog = null;
      mission?.setModalOpen?.("confirm", false);
      options.onConfirm?.();
    },
    onCancel: () => {
      activeConfirmDialog = null;
      mission?.setModalOpen?.("confirm", false);
      options.onCancel?.();
    },
  });
  mission?.setModalOpen?.("confirm", true);
  return activeConfirmDialog;
}

function resumeAutosave() {
  const record = readSave(safeStorage(), "autosave");
  if (record === null) {
    savePanel.open({ mode: "load" });
    return;
  }
  startMissionFromSave(record.snapshot);
}

function showConnectionLost() {
  leaveScene();
  closeCampaignConnection();
  disposeHeroPreview();
  showScreen("missions");
  syncMissionMode();
  activeConfirmDialog?.close?.();
  mission?.setModalOpen?.("confirm", false);
  activeConfirmDialog = createConnectionLostDialog(document.body, {
    onContinue: () => {
      activeConfirmDialog = null;
      resumeAutosave();
    },
    onMissions: () => {
      activeConfirmDialog = null;
      showMissions();
    },
  });
}

function disposeHeroPreview() {
  heroPreviewStage?.dispose();
  heroPreviewStage = null;
}

async function attachHeroPreviews(panel, roster) {
  const seq = ++previewLoadSeq;
  try {
    if (assets === null) {
      assets = await loadAssets3d();
    }
  } catch {
    return;
  }
  if (seq !== previewLoadSeq || missionPanel !== panel) {
    return;
  }
  disposeHeroPreview();
  heroPreviewStage = createHeroPreviewStage(assets, roster);
  panel.setPreviewStage(heroPreviewStage);
  if (currentScreen !== "party") {
    heroPreviewStage.pause();
  }
}

function ensureToast() {
  if (toastEl === null) {
    toastEl = document.createElement("div");
    toastEl.className = "scene-toast";
    toastEl.setAttribute("role", "status");
    toastEl.hidden = true;
    elements.sceneScreen.append(toastEl);
  }
}

function ensureEndCard() {
  if (endCard !== null) {
    return;
  }
  endCard = document.createElement("section");
  endCard.className = "end-card";
  endCard.hidden = true;
  const banner = document.createElement("p");
  banner.className = "end-banner";
  banner.textContent = "A visszajátszás véget ért.";
  const actions = document.createElement("div");
  actions.className = "end-actions";
  const replayButton = document.createElement("button");
  replayButton.type = "button";
  replayButton.textContent = "Visszajátszás";
  replayButton.addEventListener("click", () => {
    hideEndCard();
    togglePlay();
  });
  actions.append(replayButton);
  endCard.append(banner, actions);
  elements.sceneScreen.append(endCard);
}

function hideEndCard() {
  if (endCard !== null) {
    endCard.hidden = true;
  }
}

function showReplayChrome() {
  weaponHud?.update(null);
  elements.replayControls.hidden = false;
  elements.abilityBar.replaceChildren();
  elements.abilityBar.hidden = true;
  clearInitiativeStrip();
  ensureToast();
  ensureEndCard();
  hideToast();
  hideEndCard();
}

function buildScene(fight) {
  renderer?.dispose();
  renderer = createScene3d(elements.canvas, elements.overlay, assets, fight, {
    initialView: null,
    onTap: null,
    onRightClick: null,
    playerSide: replayPlayerSide,
  });
}

function replaySheetHeroes() {
  const fighters = Array.isArray(response?.fighters) ? response.fighters : [];
  const live = playback?.state()?.fighters ?? {};
  return fighters
    .filter(
      (fighter) =>
        fighter.side === replayPlayerSide &&
        fighter.character_sheet !== null &&
        fighter.character_sheet !== undefined,
    )
    .map((fighter) => ({
      id: fighter.id,
      name: fighter.name,
      sheet: overlaySheet(fighter.character_sheet, live[fighter.id]),
      fighterState: live[fighter.id] ?? null,
    }));
}

function replaySheetSignatureOf(heroes) {
  return heroes
    .map((hero) => {
      const fighter = hero.fighterState ?? {};
      return [
        hero.id,
        hero.name,
        fighter.ep,
        fighter.fp,
        fighter.armorSfe,
        fighter.armorDestroyed,
        fighter.rageActive,
        fighter.rageRoundsLeft,
        fighter.stance,
        fighter.defenceWeapon,
        fighter.offHand,
        JSON.stringify(fighter.powerPools ?? null),
        JSON.stringify(fighter.powerActive ?? null),
        JSON.stringify(fighter.powerPending ?? null),
        JSON.stringify(fighter.disabled ?? null),
        JSON.stringify(fighter.status_effects ?? null),
      ].join(":");
    })
    .join("|");
}

function replaySheetPortraitIcon(hero) {
  const fighter = (response?.fighters ?? []).find((entry) => entry.id === hero?.id);
  return fighter === undefined ? null : (portraitIcons?.iconFor(fighter) ?? null);
}

function ensureReplaySheetPanel() {
  if (replaySheetPanel !== null) {
    return replaySheetPanel;
  }
  replaySheetPanel = createCharacterSheetPanel({
    container: elements.sceneScreen,
    onClose: () => {
      replaySheetSignature = null;
    },
    onSelectHero: (heroId) => {
      replaySheetHeroId = heroId;
    },
    portraitIcon: (hero) => replaySheetPortraitIcon(hero),
    weaponIcon: () => null,
  });
  return replaySheetPanel;
}

function replaySheetView(heroId = null) {
  const heroes = replaySheetHeroes();
  const requested = typeof heroId === "string" ? heroId : replaySheetHeroId;
  const selectedId = heroes.some((hero) => hero.id === requested)
    ? requested
    : (heroes[0]?.id ?? null);
  return { heroes, selectedId };
}

function openReplaySheet(heroId = null) {
  if (typeof heroId === "string") {
    replaySheetHeroId = heroId;
  }
  const view = replaySheetView(heroId);
  replaySheetHeroId = view.selectedId;
  const panel = ensureReplaySheetPanel();
  panel.open(view);
  replaySheetSignature = replaySheetSignatureOf(view.heroes);
}

function closeReplaySheet() {
  if (replaySheetPanel === null) {
    return;
  }
  replaySheetPanel.close();
  replaySheetSignature = null;
}

function replaySheetToggle(heroId = null) {
  if (replaySheetPanel !== null && replaySheetPanel.isOpen()) {
    closeReplaySheet();
    return;
  }
  openReplaySheet(heroId);
}

function updateReplaySheet() {
  if (replaySheetPanel === null || !replaySheetPanel.isOpen()) {
    return;
  }
  const view = replaySheetView();
  const signature = replaySheetSignatureOf(view.heroes);
  if (signature === replaySheetSignature) {
    return;
  }
  replaySheetPanel.update(view);
  replaySheetSignature = signature;
}

function enterReplay(fight, playerSide) {
  closeReplaySheet();
  replaySheetHeroId = null;
  replayPlayerSide = playerSide;
  rollFeed.clear();
  response = fight;
  replayLog = createMissionLog(fight.fighters ?? [], new Set(), fight.scene ?? null);
  replayLogSeen = 0;
  playback = createPlayback(fight);
  timeline = createTimeline();
  timeline.add(fight.events ?? []);
  pacer = createPacer({ playback, durationOf: eventDuration, beats: timeline, onBeat: replayBeat });
  buildScene(fight);
  replayCinematic.clear();
  applyPlaybackSpeed();
  disposePortraitIcons();
  portraitIcons = createPortraitIcons(assets);
  hud = createHud(elements, fight, playerSide, null, {
    portraitIcon: (fighter) => portraitIcons.iconFor(fighter),
    onOpenSheet: (id) => replaySheetToggle(id),
  });
  playing = false;
  lastHudIndex = -2;
  sceneLabel = `${fight.scene.name} · seed ${fight.seed}`;
  showReplayChrome();
  updatePlayButton();
  drawFrame(1);
}

async function loadFight(sceneId, seed, playerSide) {
  const requestId = ++loadSeq;
  sceneLabel = "";
  pause();
  setSceneStatus("Harc betöltése…");
  try {
    const data = await fetchFight(sceneId, seed);
    if (requestId !== loadSeq) {
      return;
    }
    if (assets === null) {
      assets = await loadAssets3d();
      if (requestId !== loadSeq) {
        return;
      }
    }
    enterReplay(data, playerSide);
  } catch (error) {
    if (requestId !== loadSeq) {
      return;
    }
    setSceneStatus(error.message, true);
  }
}

function separator() {
  const node = document.createElement("span");
  node.className = "ability-sep";
  return node;
}

function moveFlyout(state) {
  const flyout = document.createElement("div");
  flyout.className = "ability-flyout";
  for (const mode of MOVE_MODE_ORDER) {
    if (mode === state.moveMode) {
      continue;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.moveMode = mode;
    button.textContent = `${MODE_ICONS[mode]} ${MODE_NAMES[mode]}`;
    button.addEventListener("click", () => {
      abilityOpen = null;
      mission?.chooseMoveMode(mode);
    });
    flyout.append(button);
  }
  return flyout;
}

function potionFlyout(entry) {
  const flyout = document.createElement("div");
  flyout.className = "ability-flyout";
  const tiers = Array.isArray(entry.tiers) ? entry.tiers : [];
  for (const option of tiers.filter((tier) => !Number.isInteger(tier.count) || tier.count > 0)) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.potionTier = option.tier;
    button.disabled = !option.legal;
    if (!option.legal && option.reason) {
      button.title = option.reason;
    }
    const icon = document.createElement("span");
    icon.className = "potion-icon";
    icon.innerHTML = potionIcon(option.tier);
    const content = document.createElement("span");
    content.className = "potion-option-content";
    const name = typeof option.name === "string" && option.name !== ""
      ? option.name
      : (POTION_TIER_NAMES[option.tier] ?? option.tier);
    const label = document.createElement("span");
    label.className = "potion-option-name";
    label.textContent = `${name} (${option.count})`;
    content.append(label);
    for (const [kind, text] of potionDetailLines(option)) {
      const detailNode = document.createElement("span");
      detailNode.className = `potion-option-${kind}`;
      detailNode.textContent = text;
      content.append(detailNode);
    }
    button.append(icon, content);
    button.addEventListener("click", () => {
      const sent = mission?.choosePotion(option.tier);
      if (sent !== false) {
        abilityOpen = null;
      }
    });
    flyout.append(button);
  }
  return flyout;
}

function shieldFlyout(entry) {
  const flyout = document.createElement("div");
  flyout.className = "ability-flyout shield-flyout";
  const info = document.createElement("div");
  info.className = "shield-flyout-info";
  info.textContent =
    `Statikus ${entry.static} · Dinamikus ${entry.dynamic} · ` +
    `Aura ${entry.aura} · Összesen ${entry.total}`;
  flyout.append(info);
  const row = document.createElement("label");
  row.className = "shield-flyout-row";
  row.textContent = "Védelem: ";
  const input = document.createElement("input");
  input.type = "number";
  input.className = "shield-amount";
  input.min = "1";
  input.step = "1";
  input.value = "1";
  input.max = String(Math.max(entry.max_raise, entry.max_lower, 1));
  row.append(input);
  flyout.append(row);
  for (const [action, label, enabled, reason] of [
    ["raise", "Erősítés (1 cselekedet)", entry.raise_legal, entry.raise_reason],
    ["lower", "Visszavétel (ingyenes)", entry.lower_legal, entry.lower_reason],
  ]) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.shieldAction = action;
    button.textContent = label;
    button.disabled = !enabled;
    if (!enabled && typeof reason === "string" && reason !== "") {
      button.title = reason;
    }
    button.addEventListener("click", () => {
      const amount = Number.parseInt(input.value, 10);
      const sent = mission?.chooseShield?.(action, amount);
      if (sent !== false) {
        abilityOpen = null;
        syncMission();
      }
    });
    flyout.append(button);
  }
  return flyout;
}

function abilitySlot(entry, state) {
  const wrap = document.createElement("span");
  wrap.className = "ability-slot";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "ability-button";
  button.dataset.ability = entry.id;
  const blocked = !state.answerable || state.actionLocked === true;
  const flyout = entry.id === "move" || entry.id === "potion" || entry.id === "shield";
  const explainOnClick =
    !flyout &&
    !entry.enabled &&
    typeof entry.reason === "string" &&
    entry.reason !== "" &&
    !blocked;
  button.disabled = blocked || (!entry.enabled && !explainOnClick);
  if (explainOnClick) {
    button.setAttribute("aria-disabled", "true");
  }
  if (entry.active) {
    button.classList.add("is-active");
    button.setAttribute("aria-pressed", "true");
  }
  if (!entry.enabled && entry.reason) {
    wrap.title = entry.reason;
    button.title = entry.reason;
  }
  if (entry.enabled && typeof entry.tooltip === "string") {
    wrap.title = entry.tooltip;
    button.title = entry.tooltip;
  }
  if (entry.id === "delay" && entry.enabled) {
    wrap.title = "Feladod a kezdeményezést, és a menet végén következel.";
    button.title = "Feladod a kezdeményezést, és a menet végén következel.";
  }
  const uiHighlights = new Set(
    Array.isArray(state.guide?.highlight?.ui) ? state.guide.highlight.ui : [],
  );
  button.classList.toggle("is-guide-pulse", uiHighlights.has(`ability:${entry.id}`));
  const icon = document.createElement("span");
  icon.className = "ability-icon";
  const label = document.createElement("span");
  label.className = "ability-label";
  let subLine = null;
  if (entry.id === "move") {
    icon.textContent = MODE_ICONS[state.moveMode] ?? MODE_ICONS.walk;
    label.textContent = MODE_NAMES[state.moveMode] ?? MODE_NAMES.walk;
    button.setAttribute("aria-expanded", String(abilityOpen === "move"));
    button.addEventListener("click", () => {
      abilityOpen = abilityOpen === "move" ? null : "move";
      syncMission();
    });
  } else if (entry.id === "potion") {
    icon.innerHTML = potionIcon("normal");
    label.textContent = "Gyógyital";
    button.setAttribute("aria-expanded", String(abilityOpen === "potion"));
    button.addEventListener("click", () => {
      abilityOpen = abilityOpen === "potion" ? null : "potion";
      syncMission();
    });
  } else if (entry.id === "shield") {
    icon.textContent = ABILITY_ICONS.shield;
    label.textContent = ABILITY_LABELS.shield;
    button.setAttribute("aria-expanded", String(abilityOpen === "shield"));
    button.addEventListener("click", () => {
      abilityOpen = abilityOpen === "shield" ? null : "shield";
      syncMission();
    });
  } else {
    icon.textContent = ABILITY_ICONS[entry.id] ?? "";
    const cost =
      (entry.id === "attack" || entry.id === "aim") &&
      Number.isInteger(entry.action_cost) &&
      entry.action_cost > 1
        ? ` (${entry.action_cost} cselekedet)`
        : "";
    label.textContent = `${ABILITY_LABELS[entry.id] ?? entry.id}${cost}`;
    if (typeof entry.bonus === "string" && entry.bonus !== "") {
      subLine = document.createElement("span");
      subLine.className = "ability-bonus";
      subLine.textContent = entry.bonus;
      button.classList.add("has-bonus");
    }
    button.addEventListener("click", () => {
      mission?.chooseAbility(entry.id);
    });
  }
  label.className = abilityLabelClass(label.textContent);
  button.append(icon, label);
  if (subLine !== null) {
    button.append(subLine);
  }
  const accessibleLabel =
    subLine === null ? label.textContent : `${label.textContent}, ${subLine.textContent}`;
  button.setAttribute("aria-label", accessibleLabel);
  if (button.title === "") {
    button.title = accessibleLabel;
  }
  wrap.append(button);
  if (entry.id === "move" && abilityOpen === "move") {
    wrap.append(moveFlyout(state));
  }
  if (entry.id === "potion" && abilityOpen === "potion") {
    wrap.append(potionFlyout(entry));
  }
  if (entry.id === "shield" && abilityOpen === "shield") {
    wrap.append(shieldFlyout(entry));
  }
  return wrap;
}

function renderPowerFavorites() {
  const container = elements.powersFavorites;
  if (container === null) {
    return;
  }
  const view = mission?.powerPanelView?.() ?? null;
  container.replaceChildren();
  if (view === null) {
    container.hidden = true;
    return;
  }
  const favorites = (view.rows ?? []).filter((row) => row.favorite === true);
  if (favorites.length === 0) {
    container.hidden = true;
    return;
  }
  for (const row of favorites) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "powers-favorite-button";
    button.disabled = row.enabled !== true;
    if (row.enabled !== true && typeof row.reason === "string" && row.reason !== "") {
      button.title = row.reason;
    }
    button.textContent = `★ ${row.name}`;
    button.addEventListener("click", () => {
      if (row.enabled !== true) {
        return;
      }
      mission?.choosePower?.(row.id, null, null);
    });
    container.append(button);
  }
  container.hidden = false;
}

function renderAbilityBar(state) {
  if (!Array.isArray(state.bar) || state.bar.length === 0) {
    elements.abilityBar.replaceChildren();
    elements.abilityBar.hidden = true;
    renderPowerFavorites();
    return;
  }
  elements.abilityBar.hidden = false;
  elements.abilityBar.replaceChildren();
  const find = (id) => state.bar.find((entry) => entry.id === id);
  const groups = [];
  const move = find("move");
  if (move !== undefined) {
    groups.push([abilitySlot(move, state)]);
  }
  const actions = [];
  for (const id of [
    "attack",
    "charge",
    "aim",
    "shield_bash",
    "shield",
    "disarm",
    "defend",
    "potion",
    "power",
    "search",
    "enter_combat",
    "exit_combat",
  ]) {
    const entry = find(id);
    if (entry !== undefined) {
      actions.push(abilitySlot(entry, state));
    }
  }
  if (actions.length > 0) {
    groups.push(actions);
  }
  const ending = [find("delay"), find("pass")].filter((entry) => entry !== undefined);
  if (ending.length > 0) {
    groups.push(ending.map((entry) => abilitySlot(entry, state)));
  }
  groups.forEach((group, index) => {
    if (index > 0) {
      elements.abilityBar.append(separator());
    }
    for (const node of group) {
      elements.abilityBar.append(node);
    }
  });
  renderPowerFavorites();
}

function updateToast(state) {
  if (toastEl === null) {
    return;
  }
  if (state.toast === null) {
    toastEl.hidden = true;
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    return;
  }
  toastEl.textContent = state.toast;
  toastEl.hidden = false;
  if (toastTimer !== null) {
    clearTimeout(toastTimer);
  }
  toastTimer = setTimeout(() => {
    toastTimer = null;
    mission?.clearToast();
  }, 3200);
}

function updateActionBanner(state) {
  if (elements.actionBanner === null) {
    return;
  }
  if (typeof state.banner !== "string" || state.banner === "") {
    elements.actionBanner.hidden = true;
    elements.actionBanner.textContent = "";
    return;
  }
  elements.actionBanner.textContent = state.banner;
  elements.actionBanner.hidden = false;
}

function updateStalemateWarning(state) {
  if (elements.stalemateWarning === null) {
    return;
  }
  const text = typeof state.stalemate === "string" ? state.stalemate : "";
  elements.stalemateWarning.textContent = text;
  elements.stalemateWarning.hidden = text === "";
}

function renderGuide(state) {
  if (elements.missionGuide === null) {
    return;
  }
  const guide = state?.guide ?? null;
  const powerNode =
    typeof elements.sceneScreen?.querySelector === "function"
      ? elements.sceneScreen.querySelector('[data-ability="power"]') ?? null
      : null;
  const powerMeditateNode =
    typeof elements.sceneScreen?.querySelector === "function"
      ? elements.sceneScreen.querySelector(".powers-meditate-button") ?? null
      : null;
  if (guide === null) {
    elements.missionGuide.hidden = true;
    elements.missionInventory?.classList.remove("is-guide-pulse");
    elements.rotateLeft?.parentElement?.classList.remove("is-guide-pulse");
    elements.portraits?.classList.remove("is-guide-pulse");
    powerNode?.classList?.remove("is-guide-pulse");
    powerMeditateNode?.classList?.remove("is-guide-pulse");
    return;
  }
  elements.missionGuide.hidden = false;
  elements.missionGuideStep.textContent = `${guide.step}/${guide.total}`;
  elements.missionGuideTitle.textContent = guide.title ?? "";
  elements.missionGuideText.textContent = guide.text ?? "";
  elements.missionGuideAck.hidden = guide.ack !== true;
  const ui = new Set(Array.isArray(guide.highlight?.ui) ? guide.highlight.ui : []);
  elements.missionInventory?.classList.toggle("is-guide-pulse", ui.has("inventory"));
  elements.rotateLeft?.parentElement?.classList.toggle("is-guide-pulse", ui.has("camera"));
  elements.portraits?.classList.toggle("is-guide-pulse", ui.has("portrait"));
  powerNode?.classList?.toggle(
    "is-guide-pulse",
    ui.has("ability:power") || ui.has("ability:cast"),
  );
  powerMeditateNode?.classList?.toggle(
    "is-guide-pulse",
    ui.has("ability:power") || ui.has("ability:meditate"),
  );
}

function renderCastPrompt(state) {
  const container = elements.castPrompt;
  if (container === null) {
    return;
  }
  const cast = state?.cast ?? null;
  if (cast === null || typeof cast !== "object") {
    if (container.hidden !== true) {
      container.replaceChildren();
      container.hidden = true;
    }
    return;
  }
  container.replaceChildren();
  if (typeof cast.hint === "string" && cast.hint !== "") {
    const hint = document.createElement("span");
    hint.className = "cast-prompt-hint";
    hint.textContent = cast.hint;
    container.append(hint);
  }
  if (cast.step === "attribute" && Array.isArray(cast.attributes)) {
    for (const attribute of cast.attributes) {
      if (attribute === null || typeof attribute !== "object") {
        continue;
      }
      const button = document.createElement("button");
      button.type = "button";
      button.className = "cast-attribute-button";
      button.textContent = attribute.label ?? attribute.id ?? "";
      button.disabled = attribute.enabled !== true;
      if (attribute.enabled !== true && typeof attribute.reason === "string" && attribute.reason !== "") {
        button.title = attribute.reason;
      }
      button.addEventListener("click", () => {
        if (attribute.enabled === true) {
          mission?.chooseCastAttribute?.(attribute.id);
        }
      });
      container.append(button);
    }
  }
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "cast-cancel-button";
  cancel.textContent = "Mégse";
  cancel.addEventListener("click", () => {
    mission?.cancelCast?.();
  });
  container.append(cancel);
  container.hidden = false;
}

function syncMission() {
  if (mission === null) {
    return;
  }
  if (
    mission.isModalOpen?.() === true ||
    mission.isDialogueOpen?.() === true ||
    targetActionMenu.isOpen()
  ) {
    clearPanInput();
  }
  const state = mission.state();
  setSceneStatus(state.status);
  if (state.showClock === true) {
    elements.round.hidden = false;
  } else if (state.showClock === false) {
    elements.round.hidden = true;
  }
  elements.sceneScreen.classList.toggle("is-combat", state.showClock === true);
  renderGuide(state);
  renderCastPrompt(state);
  const requestChanged = state.requestId !== lastRequestId;
  if (requestChanged) {
    lastRequestId = state.requestId;
    abilityOpen = null;
  }
  const interrupt = Number.isInteger(state.interrupt) ? state.interrupt : 0;
  if (interrupt !== lastInterrupt) {
    lastInterrupt = interrupt;
    abilityOpen = null;
  }
  if (state.actionLocked === true || state.answerable === false) {
    abilityOpen = null;
  }
  if (targetActionMenu.isOpen() && (state.answerable !== true || requestChanged)) {
    targetActionMenu.close();
  }
  if (elements.viewReturn !== null) {
    const label = typeof state.viewReturnLabel === "string" ? state.viewReturnLabel : "";
    elements.viewReturn.hidden = label === "";
    elements.viewReturn.textContent = label;
  }
  renderAbilityBar(state);
  weaponHud?.update(state?.weaponHud ?? null);
  updateActionBanner(state);
  updateStalemateWarning(state);
  updateToast(state);
  syncSaveControls(state);
  syncDebriefActions(state);
  const debugSense = state?.debugSense === true;
  if (debugSense !== currentDebugSense) {
    currentDebugSense = debugSense;
    updateFeedbackVisibility();
  }
  maybeShowFightEnd();
  playPanel?.refresh?.();
}

function maybeShowFightEnd() {
  const fight = attachedFight;
  if (fight === null || fight.ended === null || fight.element !== null) {
    return;
  }
  if (mission === null || mission.state().playing === true) {
    return;
  }
  const element = document.createElement("section");
  element.className = "end-card";
  const banner = document.createElement("p");
  banner.className = "end-banner";
  banner.textContent = fightOutcomeText(
    fight.ended.outcome,
    fight.ended.fight?.fighters ?? [],
  );
  const actions = document.createElement("div");
  actions.className = "end-actions";
  const exit = document.createElement("button");
  exit.type = "button";
  exit.textContent = "Kilépés";
  exit.addEventListener("click", () => showMissions());
  actions.append(exit);
  element.append(banner, actions);
  elements.sceneScreen.append(element);
  fight.element = element;
  if (elements.missionAbort !== null) {
    elements.missionAbort.hidden = true;
  }
}

function syncSaveControls(state) {
  const button = elements.missionSaveButton;
  if (button !== null) {
    const campaign = state?.campaign ?? null;
    const save = state?.campaignSave ?? { allowed: false, reason: null };
    button.hidden = mission === null || campaign === null;
    button.disabled = save.allowed !== true;
    button.title =
      save.allowed === true ? "" : typeof save.reason === "string" ? save.reason : "";
  }
  const saveCount = Number.isInteger(state?.saveCount) ? state.saveCount : 0;
  if (saveCount !== lastSeenSaveCount) {
    lastSeenSaveCount = saveCount;
    savePanel.refresh();
    syncContinueButton();
  }
}

function insertBeforeMissionBack(panel, node) {
  const back = Array.from(panel.children ?? []).find((child) =>
    nodeHasClass(child, "mission-back"),
  );
  if (back !== undefined && typeof panel.insertBefore === "function") {
    panel.insertBefore(node, back);
    return;
  }
  panel.append(node);
}

function syncDebriefActions(state) {
  const debrief = state?.debrief ?? null;
  if (debrief === null || typeof debrief !== "object") {
    return;
  }
  const sceneScreen = elements.sceneScreen;
  if (sceneScreen === null || typeof sceneScreen.querySelector !== "function") {
    return;
  }
  const panel = sceneScreen.querySelector(".mission-debrief");
  if (panel === null) {
    return;
  }
  const hasCampaign =
    Array.isArray(debrief.heroes) ||
    debrief.tp_gained !== null ||
    debrief.reward_gold !== null ||
    debrief.experience !== null ||
    debrief.save !== null;
  const missionId = typeof state?.mission?.id === "string" ? state.mission.id : "";
  const retrySave =
    (debrief.outcome === "defeat" || debrief.outcome === "abandoned") && missionId !== ""
      ? latestMissionSave(safeStorage(), missionId)
      : null;
  const retrySnapshot = retrySave === null ? null : retrySave.snapshot;
  if (!hasCampaign && retrySnapshot === null && campaignConnection === null) {
    return;
  }
  let actions = panel.querySelector(".mission-debrief-actions");
  if (actions === null) {
    actions = document.createElement("div");
    actions.className = "mission-debrief-actions";
    if (hasCampaign) {
      const sheetButton = document.createElement("button");
      sheetButton.type = "button";
      sheetButton.className = "mission-debrief-sheet";
      sheetButton.textContent = "Karakterlap (C)";
      sheetButton.addEventListener("click", () => {
        mission?.toggleCharacterSheet?.();
      });
      const saveButton = document.createElement("button");
      saveButton.type = "button";
      saveButton.className = "mission-debrief-save";
      saveButton.textContent = "Mentés";
      saveButton.addEventListener("click", () => {
        if (mission?.state?.()?.campaignSave?.allowed === true) {
          savePanel.open({ mode: "save" });
        }
      });
      actions.append(sheetButton, saveButton);
    }
    insertBeforeMissionBack(panel, actions);
  }
  if (
    campaignConnection !== null &&
    actions.querySelector(".mission-debrief-map") === null
  ) {
    const mapButton = document.createElement("button");
    mapButton.type = "button";
    mapButton.className = "mission-debrief-map is-primary";
    mapButton.textContent = "Tovább a térképre";
    mapButton.addEventListener("click", () => {
      returnToCampaignMap();
    });
    insertBeforeMissionBack(actions, mapButton);
  }
  if (retrySnapshot !== null) {
    const retryParts = [slotLabel(retrySave.slot), formatSavedAt(retrySave.savedAt)].filter(
      (part) => typeof part === "string" && part !== "",
    );
    const retryLabel = `Újra a mentéstől: ${retryParts.join(", ")}`;
    let retryButton = actions.querySelector(".mission-debrief-retry");
    if (retryButton === null) {
      retryButton = document.createElement("button");
      retryButton.type = "button";
      retryButton.className = "mission-debrief-retry";
      retryButton.addEventListener("click", () => {
        leaveScene();
        startMissionFromSave(retrySnapshot);
      });
      const first = actions.children?.[0] ?? null;
      if (typeof actions.insertBefore === "function") {
        actions.insertBefore(retryButton, first);
      } else {
        actions.append(retryButton);
      }
    }
    retryButton.textContent = retryLabel;
  }
  const saveButton = actions.querySelector(".mission-debrief-save");
  if (saveButton === null) {
    return;
  }
  const save =
    debrief.save !== null && typeof debrief.save === "object"
      ? debrief.save
      : { allowed: false, reason: null };
  const allowed = save.allowed === true;
  saveButton.hidden = !allowed;
  saveButton.disabled = !allowed;
  saveButton.title =
    allowed ? "" : typeof save.reason === "string" ? save.reason : "";
}

function missionModeSelected() {
  return !staticMode || elements.modeSelect.value === "mission";
}

async function syncMissionMode() {
  const selected = missionModeSelected();
  if (elements.modeField !== null) {
    elements.modeField.hidden = !staticMode;
  }
  if (elements.missionPicker !== null) {
    elements.missionPicker.hidden = !selected;
  }
  if (elements.replayForm !== null) {
    elements.replayForm.hidden = selected;
  }
  if (elements.missionHeading !== null) {
    elements.missionHeading.textContent = selected
      ? "Válassz küldetést"
      : "M.A.G.U.S. taktikai harcszimulátor";
  }
  if (elements.missionTagline !== null) {
    elements.missionTagline.textContent = selected
      ? "Válassz egy kalandot az induláshoz."
      : "Válassz jelenetet, seedet és oldalt.";
  }
  if (elements.standaloneSection !== null) {
    elements.standaloneSection.hidden = !selected;
  }
  renderCampaignMenuNow(selected);
  if (selected) {
    await Promise.all([loadMissionList(), loadCampaignList(), loadChronicleList()]);
  }
}

function renderMissionPicker() {
  if (elements.missionPicker === null) {
    return;
  }
  const panel = createMissionSelectorPanel(missionList, selectMission);
  elements.missionPicker.replaceChildren(panel.element);
}

function loadMissionList() {
  if (missionList.length > 0) {
    if (elements.missionPicker !== null && elements.missionPicker.childElementCount === 0) {
      renderMissionPicker();
    }
    return Promise.resolve();
  }
  if (missionsLoading) {
    return missionsLoadingPromise;
  }
  missionsLoading = true;
  missionsLoadingPromise = (async () => {
    try {
      missionList = await loadMissions(staticMode ? getBrowserEngine() : null);
      if (missionList.length === 0) {
        setMissionStatus("Nincs elérhető küldetés.", true);
        return;
      }
      if (staticMode) {
        setMissionStatus("");
      }
      renderMissionPicker();
    } catch (error) {
      setMissionStatus(error.message, true);
    } finally {
      missionsLoading = false;
      missionsLoadingPromise = null;
    }
  })();
  return missionsLoadingPromise;
}

async function loadCampaignList() {
  if (campaignList.length > 0) {
    renderCampaignMenuNow(missionModeSelected());
    return;
  }
  if (campaignsLoading) {
    return;
  }
  campaignsLoading = true;
  try {
    let data;
    if (staticMode) {
      data = await getBrowserEngine().campaigns();
    } else {
      const response = await fetch("/api/campaigns", { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`A kampányok listáját nem sikerült betölteni (${response.status}).`);
      }
      data = await response.json();
    }
    if (!Array.isArray(data)) {
      throw new Error("A kampányok listája hibás formátumú.");
    }
    campaignList = data;
    renderCampaignMenuNow(missionModeSelected());
  } catch (error) {
    campaignList = [];
    renderCampaignMenuNow(missionModeSelected());
    if (elements.missionStatus !== null) {
      setMissionStatus(error.message, true);
    }
  } finally {
    campaignsLoading = false;
  }
}

async function loadChronicleList() {
  chronicleList = await loadChronicleEntries(staticMode, safeStorage());
  renderCampaignMenuNow(missionModeSelected());
}

function mountCodexOrnaments(container) {
  if (container === null || container.querySelector(":scope > .codex-ornament") !== null) {
    return;
  }
  for (const corner of ["tr", "bl"]) {
    const ornament = document.createElement("img");
    ornament.className = `codex-ornament codex-ornament-${corner}`;
    ornament.src = ornamentIconPath(corner);
    ornament.alt = "";
    ornament.setAttribute("aria-hidden", "true");
    container.append(ornament);
  }
}

for (const selector of [".mission-screen-card", ".party-screen-card", ".loadout-screen-card"]) {
  mountCodexOrnaments(document.querySelector(selector));
}

function renderCampaignMenuNow(visible) {
  renderCampaignMenu(elements, {
    campaigns: campaignList,
    chronicles: chronicleList,
    selectedId: selectedCampaignId,
    chosen: chosenChronicles,
    isStatic: staticMode,
    missionMode: visible,
    communityStatus: communityStatusText,
    communityError: communityStatusError,
    onToggle: (id) => {
      sound.play("ui_click");
      selectedCampaignId = selectedCampaignId === id ? null : id;
      renderCampaignMenuNow(missionModeSelected());
    },
    onSelectChronicle: (entryId, campaign, value) => {
      chosenChronicles = {
        ...chosenChronicles,
        [entryId]: { ...(chosenChronicles[entryId] ?? {}), [campaign]: value },
      };
      renderCampaignMenuNow(missionModeSelected());
    },
    onStart: (entry, heroId) => startCampaign(entry, heroId, null),
    onStartDraft: (entry) => openCreatorForCampaign(entry),
    onExport: (id) => exportCampaignEntry(id),
    onDelete: (id) => deleteCommunityEntry(id),
    onChronicleDownload: (chronicle) => downloadChronicleEntry(chronicle),
    latestSave: (id) => latestCampaignSave(safeStorage(), id),
    onResume: (save) => startMissionFromSave(save.snapshot),
  });
}

async function exportCampaignEntry(campaignId) {
  const entry = campaignList.find((item) => item?.id === campaignId);
  try {
    const result = await exportCampaignBytes(campaignId, {
      isStatic: staticMode,
      version: entry?.version,
      engine: getBrowserEngine(),
    });
    downloadBlob(result.blob, result.filename);
  } catch (error) {
    setMissionStatus(error instanceof Error ? error.message : "Az export nem sikerült.", true);
  }
}

function deleteCommunityEntry(campaignId) {
  const title = campaignTitle(campaignList, campaignId);
  showConfirmDialog({
    titleText: "Kampány törlése",
    questionText: `Biztosan törlöd ezt a kampányt: ${title}?`,
    confirmText: "Törlés",
    cancelText: "Mégse",
    onConfirm: () => {
      void (async () => {
        try {
          await deleteCampaign(campaignId);
          communityStatusText = `Törölve: ${title}`;
          communityStatusError = false;
          campaignList = [];
          selectedCampaignId = null;
          await loadCampaignList();
        } catch (error) {
          communityStatusText =
            error instanceof Error ? error.message : "A törlés nem sikerült.";
          communityStatusError = true;
          renderCampaignMenuNow(missionModeSelected());
        }
      })();
    },
    onCancel: () => {},
  });
}

async function downloadChronicleEntry(chronicle) {
  try {
    await downloadChronicle(chronicle);
  } catch (error) {
    setMissionStatus(
      error instanceof Error ? error.message : "A krónika letöltése nem sikerült.",
      true,
    );
  }
}

function campaignChronicleValues(entry) {
  return chronicleImportValues(
    entry,
    chosenChronicles[entry?.id] ?? {},
    chronicleList,
    staticMode,
  );
}

async function importCommunityFile(file, confirm = false) {
  communityStatusText = "Csomag importálása…";
  communityStatusError = false;
  renderCampaignMenuNow(missionModeSelected());
  try {
    const result = await postCommunityPackage(file, confirm);
    if (result.status === "confirm") {
      communityStatusText = "";
      renderCampaignMenuNow(missionModeSelected());
      showConfirmDialog({
        titleText: "Kampány lecserélése",
        questionText: result.body?.error ?? "Már van ilyen kampány. Lecseréled?",
        confirmText: "Lecserélem",
        cancelText: "Mégse",
        onConfirm: () => {
          void importCommunityFile(file, true);
        },
        onCancel: () => {},
      });
      return;
    }
    const body = result.body;
    communityStatusText = `Telepítve: ${body?.title ?? body?.imported ?? "kampány"}${
      body?.version ? ` (${body.version})` : ""
    }`;
    communityStatusError = false;
    campaignList = [];
    selectedCampaignId = null;
    await loadCampaignList();
    await loadChronicleList();
  } catch (error) {
    communityStatusText =
      error instanceof Error ? error.message : "Az import nem sikerült.";
    communityStatusError = true;
    renderCampaignMenuNow(missionModeSelected());
  }
}

async function importChronicleFile(file) {
  try {
    await importChronicle(file, staticMode, safeStorage());
    await loadChronicleList();
  } catch (error) {
    setMissionStatus(
      error instanceof Error ? error.message : "A krónika betöltése nem sikerült.",
      true,
    );
  }
}

function installCampaignMenuControls() {
  if (elements.communityImportButton !== null && elements.communityImportInput !== null) {
    elements.communityImportButton.addEventListener("click", () => {
      sound.play("ui_click");
      elements.communityImportInput.click();
    });
    elements.communityImportInput.addEventListener("change", () => {
      const file = elements.communityImportInput.files?.[0];
      elements.communityImportInput.value = "";
      if (file) {
        void importCommunityFile(file, false);
      }
    });
  }
  if (elements.chronicleLoadInput !== null) {
    elements.chronicleLoadInput.addEventListener("change", () => {
      const file = elements.chronicleLoadInput.files?.[0];
      elements.chronicleLoadInput.value = "";
      if (file) {
        void importChronicleFile(file);
      }
    });
  }
}

function ensureWorldMap() {
  if (worldMap === null && elements.worldMapRoot !== null) {
    worldMap = createWorldMap({
      container: elements.worldMapRoot,
      onTravel: (locationId, party) => {
        startCampaignMission(locationId, party);
      },
      onSave: () => {
        if (campaignConnection !== null) {
          campaignConnection.session.missionSave();
        }
      },
      onOpenHero: () => {},
      onBack: () => {
        requestCampaignBack();
      },
      onLevelUpPreview: (heroId, selection) => {
        if (campaignConnection !== null) {
          campaignConnection.session.levelUpPreview(heroId, selection);
        }
      },
      onLevelUpCommit: (heroId, selection) => {
        if (campaignConnection !== null) {
          campaignConnection.session.levelUpCommit(heroId, selection);
        }
      },
    });
  }
  return worldMap;
}

function closeCampaignConnection() {
  const connection = campaignConnection;
  campaignConnection = null;
  if (worldMap !== null) {
    worldMap.close();
  }
  if (connection !== null) {
    connection.transport?.close?.();
  }
}

function closeCreator() {
  const active = creator;
  creator = null;
  const connection = creatorConnection;
  creatorConnection = null;
  if (active !== null) {
    active.close?.();
  }
  if (connection !== null) {
    connection.transport?.close?.();
  }
}

async function openCreatorForCampaign(entry) {
  if (typeof entry?.id !== "string" || elements.creatorRoot === null) {
    return;
  }
  sound.play("ui_click");
  const transport = staticMode ? getBrowserEngine().transport() : serverTransport();
  const session = createSession(transport);
  const connection = { session, transport };
  creatorConnection = connection;
  elements.creatorRoot.textContent = "Karakterkészítő betöltése...";
  showScreen("creator");
  let previewAssets = assets;
  if (previewAssets === null) {
    try {
      previewAssets = await loadAssets3d();
      assets = previewAssets;
    } catch {
      previewAssets = null;
    }
  }
  if (creatorConnection !== connection) {
    connection.transport?.close?.();
    return;
  }
  creator = openCreator(
    {
      container: elements.creatorRoot,
      session,
      storage: safeStorage(),
      assets: previewAssets,
      defaultClassId: campaignDefaultClass(entry),
      campaign: entry,
    },
    {
      onReady: (draft) => {
        closeCreator();
        startCampaign(entry, "", draft);
      },
      onClose: () => {
        closeCreator();
        showScreen("missions");
      },
    },
  );
  session.on("error", (error) => {
    if (creatorConnection === connection) {
      handleCreatorError(error?.message ?? "A karakterkészítés nem sikerült.");
    }
  });
  session.on("disconnect", () => {
    if (creatorConnection !== connection) {
      return;
    }
    closeCreator();
    showConnectionLost();
  });
}

function handleCreatorError(message) {
  if (creator === null || typeof creator.showError !== "function") {
    setMissionStatus(message, true);
    return;
  }
  creator.showError(message);
}

function handleCampaignState(message) {
  if (campaignConnection === null) {
    return;
  }
  if (mission !== null && !campaignMapRequested && !campaignConnection.mapRequested) {
    if (campaignConnection.hubMission === true) {
      leaveScene();
    } else {
      rejoinGame();
      return;
    }
  }
  campaignConnection.mapRequested = false;
  const state =
    message?.finished === true && campaignConnection.debrief !== null
      ? { ...message, debrief: campaignConnection.debrief }
      : message;
  if (message?.finished !== true) {
    campaignConnection.debrief = null;
  }
  campaignConnection.state = state;
  if (message?.chronicle !== null && typeof message?.chronicle === "object") {
    storeLocalChronicle(safeStorage(), message.chronicle);
    const chronicleId = `${message.chronicle.campaign}-${message.chronicle.ending}`;
    if (!chronicleList.some((item) => item.id === chronicleId)) {
      chronicleList = [
        ...chronicleList,
        { ...message.chronicle, id: chronicleId, source: "local" },
      ];
    }
  }
  const map = ensureWorldMap();
  if (map !== null) {
    map.update(state);
  }
  if (mission === null && currentScreen !== "world-map") {
    showScreen("world-map");
  }
  if (campaignConnection.joined === true && currentScreen === "world-map") {
    signalReady();
  }
  syncContinueButton();
}

function handleCampaignInvalid(message) {
  if (campaignConnection === null || mission !== null) {
    return;
  }
  const reason =
    typeof message?.reason === "string" && message.reason !== ""
      ? message.reason
      : "A kampány művelet nem sikerült.";
  const map = ensureWorldMap();
  if (map !== null) {
    map.setError(reason);
  }
}

function installCampaignHandlers(connection) {
  const { session } = connection;
  if (connection.rejoinWatched !== true) {
    connection.rejoinWatched = true;
    watchRejoin(session, connection);
  }
  session.on("campaign_state", handleCampaignState);
  session.on("mission_debrief", (message) => {
    if (campaignConnection === connection) {
      connection.debrief = message;
    }
  });
  session.on("level_up_preview", (message) => {
    if (campaignConnection === connection && currentScreen === "world-map") {
      worldMap?.setLevelUpPreview(message);
    }
  });
  session.on("level_up_applied", () => {
    if (campaignConnection === connection && currentScreen === "world-map") {
      worldMap?.completeLevelUp();
    }
  });
  session.on("save_snapshot", (message) => {
    if (
      campaignConnection === connection &&
      message?.snapshot !== null &&
      typeof message?.snapshot === "object"
    ) {
      connection.saved = true;
    }
    if (
      campaignConnection !== connection ||
      currentScreen !== "world-map" ||
      mission !== null ||
      message?.snapshot === null ||
      typeof message?.snapshot !== "object"
    ) {
      return;
    }
    try {
      writeSave(connection.storage, "autosave", message.snapshot);
      worldMap?.setStatus("Állás elmentve.");
      syncContinueButton();
    } catch (error) {
      worldMap?.setError(error instanceof Error ? error.message : "A mentés nem sikerült.");
    }
  });
  session.on("invalid", (message) => {
    if (campaignConnection === connection) {
      handleCampaignInvalid(message);
    }
  });
  session.on("error", (error) => {
    if (campaignConnection === connection) {
      handleCampaignInvalid({ reason: error?.message ?? "" });
    }
  });
  session.on("disconnect", () => {
    if (campaignConnection !== connection) {
      return;
    }
    if (mission !== null) {
      return;
    }
    showConnectionLost();
  });
  return connection;
}

function createCampaignConnection(options = {}) {
  closeCampaignConnection();
  const joined = options.joined === true;
  const transport =
    options.transport ?? (staticMode ? getBrowserEngine().transport() : serverTransport());
  const session = options.session ?? createSession(transport);
  const connection = {
    session,
    transport,
    state: null,
    saved: false,
    debrief: null,
    joined,
    storage: joined ? memoryStorage() : safeStorage(),
    traveling: false,
    mapRequested: false,
  };
  campaignConnection = connection;
  installCampaignHandlers(connection);
  return connection;
}

function beginCampaign(entry, heroId, draft) {
  sound.play("ui_click");
  campaignMapRequested = false;
  campaignTravelPending = false;
  createCampaignConnection();
  showScreen("world-map");
  const map = ensureWorldMap();
  map?.update(null);
  map?.setStatus("Kampány betöltése…");
  const chronicles = campaignChronicleValues(entry);
  const payload = { campaign: entry.id };
  if (draft !== null) {
    payload.draft = draft;
  } else {
    payload.hero = heroId;
  }
  if (chronicles.length === 1) {
    payload.chronicle = chronicles[0];
  } else if (chronicles.length > 1) {
    payload.chronicles = chronicles;
  }
  campaignConnection.session.campaignStart(payload);
}

function startCampaign(entry, heroId, draft = null) {
  if (typeof entry?.id !== "string") {
    return;
  }
  if (draft === null && (typeof heroId !== "string" || heroId === "")) {
    return;
  }
  if (autosaveExists(safeStorage())) {
    showConfirmDialog({
      titleText: "Új kampány indítása",
      questionText:
        "Van egy korábbi játék automatikus mentése. Az új kampány felülírja. Folytatod?",
      confirmText: "Új kampány indítása",
      cancelText: "Mégse",
      onConfirm: () => beginCampaign(entry, heroId, draft),
      onCancel: () => showMissions(),
    });
    return;
  }
  beginCampaign(entry, heroId, draft);
}

function requestCampaignBack() {
  if (campaignConnection !== null && campaignConnection.saved !== true) {
    showConfirmDialog({
      titleText: "Elhagyod a kampányt?",
      questionText:
        "Az új kampány még nincs elmentve. Biztosan visszatérsz a küldetésekhez?",
      confirmText: "Vissza a küldetésekhez",
      cancelText: "Maradok",
      onConfirm: () => showMissions(),
      onCancel: () => {},
    });
    return;
  }
  showMissions();
}

function prepareCampaignMissionScene() {
  campaignTravelPending = false;
  campaignMapRequested = false;
  abilityOpen = null;
  lastRequestId = null;
  lastSeenSaveCount = 0;
  clearSceneArtifacts();
  elements.replayControls.hidden = true;
  elements.abilityBar.replaceChildren();
  elements.abilityBar.hidden = true;
  clearInitiativeStrip();
  ensureToast();
  hideToast();
}

function openCampaignLoadout(locationId, location, party) {
  sound.play("ui_click");
  loadoutIcons.ensure();
  const panel = campaignLoadoutPanel({
    location,
    party,
    roster: campaignLocationRoster(campaignConnection.state),
    onBack: () => {
      sound.play("ui_click");
      showScreen("world-map");
    },
    onStart: (loadout) => {
      void startCampaignMission(locationId, party, loadout);
    },
    weaponIcon: loadoutIcons.weaponIcon,
    portraitIcon: loadoutIcons.portraitIcon,
  });
  loadoutPanel = panel;
  elements.loadoutSetup?.replaceChildren(panel.element);
  showScreen("loadout");
}

async function startCampaignMission(locationId, party, loadout = null) {
  if (campaignConnection === null) {
    return;
  }
  loadoutIcons.dispose();
  const location = campaignLocation(campaignConnection.state, locationId);
  if (location?.loadout && loadout === null) {
    openCampaignLoadout(locationId, location, party);
    return;
  }
  campaignConnection.hubMission = location?.hub === true;
  campaignTravelPending = true;
  campaignMapRequested = false;
  campaignConnection.traveling = true;
  leaveScene();
  showScene();
  try {
    if (assets === null) {
      assets = await loadAssets3d();
    }
  } catch (error) {
    campaignConnection.traveling = false;
    campaignTravelPending = false;
    showScreen("world-map");
    ensureWorldMap()?.setError(error.message);
    return;
  }
  const roster = Array.isArray(campaignConnection.state?.roster)
    ? campaignConnection.state.roster
    : [];
  const scout =
    protagonistId(campaignConnection.state) ??
    roster.find((hero) => hero?.protagonist === true)?.id ??
    party[0] ??
    "";
  prepareCampaignMissionScene();
  mission = createMission({
    canvas: elements.canvas,
    overlay: elements.overlay,
    sceneScreen: elements.sceneScreen,
    elements,
    assets,
    missionId: locationId,
    party,
    scout,
    storage: safeStorage(),
    sharedSession: campaignConnection.session,
    joined: campaignConnection.joined === true,
    attach: false,
    campaignTravel: {
      location: locationId,
      party,
      ...(loadout !== null ? { loadout } : {}),
    },
    onExit: showMissions,
    onInvalidStart: (reason) => {
      leaveScene();
      showScreen(loadout !== null ? "loadout" : "world-map");
      (loadout !== null ? loadoutPanel : ensureWorldMap())?.showError(reason);
    },
    onDisconnect: () => {
      showConnectionLost();
    },
    onUpdate: syncMission,
    onEvents: handleSceneEvents,
    onRollCard: (event, names, lifetimeMs) => rollFeed.push(event, names, lifetimeMs),
    onEventSound: (event) => sound.playEvent(event),
    onOpenTargetMenu: handleTargetMenuOpen,
    setStatus: setSceneStatus,
    voice,
    getCinematicDetail: () => cinematicDetail,
  });
  campaignConnection.traveling = false;
  mission.start();
  syncMission();
}

function returnToCampaignMap() {
  if (campaignConnection === null) {
    return;
  }
  campaignMapRequested = true;
  campaignTravelPending = false;
  campaignConnection.mapRequested = true;
  campaignConnection.traveling = false;
  leaveScene();
  showScreen("world-map");
  ensureWorldMap()?.setStatus("Térkép betöltése…");
  campaignConnection.session.campaignMap();
}

function openCampaignMapSnapshot(snapshot) {
  sound.play("ui_click");
  savePanel.close();
  campaignMapRequested = true;
  createCampaignConnection();
  if (campaignConnection !== null) {
    campaignConnection.saved = true;
  }
  showScreen("world-map");
  const map = ensureWorldMap();
  map?.update(null);
  map?.setStatus("Mentés betöltése…");
  campaignConnection.session.missionLoad(snapshot);
}

async function openCampaignMissionSnapshot(snapshot) {
  const missionId = typeof snapshot.missionId === "string" ? snapshot.missionId : "";
  const party = Array.isArray(snapshot.party)
    ? snapshot.party.filter((id) => typeof id === "string" && id !== "")
    : [];
  const scout =
    typeof snapshot.scout === "string" && snapshot.scout !== ""
      ? snapshot.scout
      : (party[0] ?? "");
  const seed = Number.isInteger(snapshot.seed) ? snapshot.seed : undefined;
  if (mission !== null) {
    leaveScene();
  }
  sound.play("ui_click");
  savePanel.close();
  createCampaignConnection();
  if (campaignConnection !== null) {
    campaignConnection.saved = true;
  }
  elements.replayControls.hidden = true;
  showScene();
  try {
    if (assets === null) {
      assets = await loadAssets3d();
    }
  } catch (error) {
    closeCampaignConnection();
    showScreen("missions");
    setMissionStatus(error.message, true);
    return;
  }
  prepareCampaignMissionScene();
  mission = createMission({
    canvas: elements.canvas,
    overlay: elements.overlay,
    sceneScreen: elements.sceneScreen,
    elements,
    assets,
    missionId,
    party,
    scout,
    seed,
    loadSnapshot: snapshot,
    storage: safeStorage(),
    sharedSession: campaignConnection.session,
    joined: campaignConnection.joined === true,
    onExit: showMissions,
    onInvalidStart: (reason) => {
      leaveScene();
      closeCampaignConnection();
      showScreen("title");
      syncContinueButton();
      savePanel.open({ mode: "load" });
      savePanel.showError(reason);
    },
    onDisconnect: () => {
      showConnectionLost();
    },
    onUpdate: syncMission,
    onEvents: handleSceneEvents,
    onRollCard: (event, names, lifetimeMs) => rollFeed.push(event, names, lifetimeMs),
    onEventSound: (event) => sound.playEvent(event),
    onOpenTargetMenu: handleTargetMenuOpen,
    setStatus: setSceneStatus,
    voice,
    getCinematicDetail: () => cinematicDetail,
  });
  mission.startLoad(snapshot);
  syncMission();
}

function selectMission(entry) {
  sound.play("ui_click");
  missionEntry = entry;
  loadoutPanel = null;
  loadoutIcons.dispose();
  loadoutParty = [];
  loadoutScout = "";
  if (elements.loadoutSetup !== null) {
    elements.loadoutSetup.replaceChildren();
  }
  setPartyStatus("");
  if (elements.partyMissionTitle !== null) {
    elements.partyMissionTitle.textContent = entry.title ?? entry.id;
  }
  if (elements.partyMissionSubtitle !== null) {
    const subtitle = entry.subtitle ?? "";
    elements.partyMissionSubtitle.textContent = subtitle;
    elements.partyMissionSubtitle.hidden = subtitle === "";
  }
  showScreen("party");
  buildMissionPanel();
}

function buildMissionPanel() {
  if (elements.missionSetup === null || missionEntry === null) {
    return;
  }
  disposeHeroPreview();
  elements.missionSetup.replaceChildren();
  missionPanel = createPartyPanel(missionEntry.party, ({ party, scout }) => {
    if (missionEntry.party?.loadout) {
      openLoadout(party, scout);
      return;
    }
    startMission(party, scout);
  });
  elements.missionSetup.append(missionPanel.element);
  attachHeroPreviews(missionPanel, missionEntry.party.roster);
}

function openLoadout(party, scout) {
  if (missionEntry === null || !missionEntry.party?.loadout) {
    return;
  }
  sound.play("ui_click");
  loadoutParty = [...party];
  loadoutScout = scout;
  loadoutIcons.ensure();
  if (loadoutPanel === null) {
    loadoutPanel = createLoadoutPanel({
      rules: missionEntry.party.loadout,
      party,
      heroes: missionEntry.party.roster,
      onBack: () => {
        sound.play("ui_click");
        showScreen("party");
      },
      onStart: (loadout) => {
        loadoutIcons.dispose();
        startMission(loadoutParty, loadoutScout, loadout);
      },
      weaponIcon: loadoutIcons.weaponIcon,
      portraitIcon: loadoutIcons.portraitIcon,
    });
  } else {
    loadoutPanel.setParty(party, missionEntry.party.roster);
  }
  if (elements.loadoutSetup !== null) {
    elements.loadoutSetup.replaceChildren(loadoutPanel.element);
  }
  showScreen("loadout");
}

function returnToMissions() {
  sound.play("ui_click");
  disposeHeroPreview();
  setPartyStatus("");
  showScreen("missions");
}

function launchMission({
  missionId,
  party,
  scout,
  seed,
  loadout = null,
  preview = null,
  onExit = showMissions,
  onInvalidStart,
  transport = null,
  sharedSession = null,
  attach = false,
  joined = attach,
  storage = null,
  playerSide = undefined,
}) {
  abilityOpen = null;
  lastRequestId = null;
  lastSeenSaveCount = 0;
  clearSceneArtifacts();
  elements.replayControls.hidden = true;
  elements.abilityBar.replaceChildren();
  elements.abilityBar.hidden = true;
  clearInitiativeStrip();
  ensureToast();
  hideToast();
  mission = createMission({
    canvas: elements.canvas,
    overlay: elements.overlay,
    sceneScreen: elements.sceneScreen,
    elements,
    assets,
    missionId,
    party,
    scout,
    seed,
    loadout,
    preview,
    playerSide,
    storage: storage ?? safeStorage(),
    onExit,
    onInvalidStart,
    sharedSession,
    attach,
    joined,
    onDisconnect: () => {
      showConnectionLost();
    },
    onUpdate: syncMission,
    onEvents: handleSceneEvents,
    onRollCard: (event, names, lifetimeMs) => rollFeed.push(event, names, lifetimeMs),
    onEventSound: (event) => sound.playEvent(event),
    onOpenTargetMenu: handleTargetMenuOpen,
    setStatus: setSceneStatus,
    transport:
      sharedSession !== null
        ? null
        : (transport ??
          (staticMode ? getBrowserEngine().transport() : serverTransport())),
    voice,
    getCinematicDetail: () => cinematicDetail,
  });
  mission.start();
  syncMission();
}

async function startMission(party, scout, loadout = null) {
  if (missionEntry === null) {
    return;
  }
  sound.play("ui_click");
  const rawSeed = elements.seed.value.trim();
  const seed = rawSeed === "" ? undefined : Number(rawSeed);
  if (seed !== undefined && (!Number.isInteger(seed) || seed < 0)) {
    if (currentScreen === "loadout") {
      loadoutPanel?.showError("A seed csak nemnegatív egész szám lehet.");
    } else {
      setPartyStatus("A seed csak nemnegatív egész szám lehet.", true);
    }
    return;
  }
  if (partyErrors(missionEntry.party, party, scout).length > 0) {
    missionPanel?.showError("");
    return;
  }
  setPartyStatus("");
  elements.replayControls.hidden = true;
  showScene();
  try {
    if (assets === null) {
      assets = await loadAssets3d();
    }
  } catch (error) {
    if (loadout !== null && loadout !== undefined) {
      showScreen("loadout");
      loadoutPanel?.showError(error.message);
    } else {
      setPartyStatus(error.message, true);
      showScreen("party");
    }
    return;
  }
  launchMission({
    missionId: missionEntry.id,
    party,
    scout,
    seed,
    loadout,
    onInvalidStart: (reason) => {
      leaveScene();
      if (loadout !== null && loadout !== undefined) {
        showScreen("loadout");
        loadoutPanel?.showError(reason);
      } else {
        showScreen("party");
        missionPanel?.showError(reason);
      }
    },
  });
}

async function startMissionFromSave(snapshot) {
  if (snapshot === null || typeof snapshot !== "object" || Array.isArray(snapshot)) {
    savePanel.open({ mode: "load" });
    savePanel.showError("A mentés sérült vagy hiányos.");
    return;
  }
  if (snapshot.phase === "map") {
    openCampaignMapSnapshot(snapshot);
    return;
  }
  if (snapshot.world !== undefined && snapshot.world !== null) {
    openCampaignMissionSnapshot(snapshot);
    return;
  }
  const missionId = typeof snapshot.missionId === "string" ? snapshot.missionId : "";
  if (missionId === "") {
    savePanel.open({ mode: "load" });
    savePanel.showError("A mentésből hiányzik a küldetés azonosítója.");
    return;
  }
  const party = Array.isArray(snapshot.party)
    ? snapshot.party.filter((id) => typeof id === "string" && id !== "")
    : [];
  const scout =
    typeof snapshot.scout === "string" && snapshot.scout !== ""
      ? snapshot.scout
      : (party[0] ?? "");
  const seed = Number.isInteger(snapshot.seed) ? snapshot.seed : undefined;
  if (mission !== null) {
    leaveScene();
  }
  sound.play("ui_click");
  savePanel.close();
  elements.replayControls.hidden = true;
  showScene();
  try {
    if (assets === null) {
      assets = await loadAssets3d();
    }
  } catch (error) {
    setMissionStatus(error.message, true);
    showScreen("missions");
    return;
  }
  abilityOpen = null;
  lastRequestId = null;
  lastSeenSaveCount = 0;
  clearSceneArtifacts();
  elements.replayControls.hidden = true;
  elements.abilityBar.replaceChildren();
  elements.abilityBar.hidden = true;
  clearInitiativeStrip();
  ensureToast();
  hideToast();
  mission = createMission({
    canvas: elements.canvas,
    overlay: elements.overlay,
    sceneScreen: elements.sceneScreen,
    elements,
    assets,
    missionId,
    party,
    scout,
    seed,
    loadSnapshot: snapshot,
    storage: safeStorage(),
    onExit: showMissions,
    onInvalidStart: (reason) => {
      leaveScene();
      showScreen("title");
      syncContinueButton();
      savePanel.open({ mode: "load" });
      savePanel.showError(reason);
    },
    onDisconnect: () => {
      showConnectionLost();
    },
    onUpdate: syncMission,
    onEvents: handleSceneEvents,
    onRollCard: (event, names, lifetimeMs) => rollFeed.push(event, names, lifetimeMs),
    onEventSound: (event) => sound.playEvent(event),
    onOpenTargetMenu: handleTargetMenuOpen,
    setStatus: setSceneStatus,
    transport: staticMode ? getBrowserEngine().transport() : serverTransport(),
    voice,
    getCinematicDetail: () => cinematicDetail,
  });
  mission.startLoad(snapshot);
  syncMission();
}

elements.partyForm.addEventListener("submit", (event) => {
  event.preventDefault();
  missionPanel?.start();
});
elements.replayForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const scene = currentScene(scenes, elements.scene);
  if (scene === undefined) {
    setMissionStatus("Nincs kiválasztott jelenet.", true);
    return;
  }
  const seed = Number(elements.replaySeed.value);
  if (!Number.isInteger(seed) || seed < 0) {
    setMissionStatus("A seed csak nemnegatív egész szám lehet.", true);
    return;
  }
  setMissionStatus("");
  const playerSide = elements.side.value || scene.player_side;
  showScene();
  loadFight(scene.id, seed, playerSide);
});
if (elements.partyBack !== null) {
  elements.partyBack.addEventListener("click", returnToMissions);
}

elements.scene.addEventListener("change", () => {
  const scene = currentScene(scenes, elements.scene);
  if (scene !== undefined) {
    applySeedBounds(elements.replaySeed, scene);
    fillSideOptions(elements.side, scene);
  }
});
if (elements.modeSelect !== null) {
  elements.modeSelect.addEventListener("change", () => {
    setMissionStatus("");
    syncMissionMode();
  });
}
function handleSoundToggleClick() {
  sound.toggleMuted();
  if (sound.isMuted()) {
    voice.stop();
  }
  syncSoundToggle();
  sound.play("ui_click");
}
if (elements.soundToggle !== null) {
  elements.soundToggle.addEventListener("click", handleSoundToggleClick);
}
if (elements.menuSoundToggle !== null) {
  elements.menuSoundToggle.addEventListener("click", handleSoundToggleClick);
}
if (elements.engineRetry !== null) {
  elements.engineRetry.addEventListener("click", () => {
    preloadStaticEngine();
  });
}
if (elements.engineReplayFallback !== null) {
  elements.engineReplayFallback.addEventListener("click", () => {
    elements.modeSelect.value = "replay";
    showScreen("missions");
    syncMissionMode();
  });
}
if (elements.enterGame !== null) {
  elements.enterGame.addEventListener("click", dismissTitleScreen);
}
if (elements.continueButton !== null) {
  elements.continueButton.addEventListener("click", () => {
    if (titleLoaderView(titleLoaderState).enterDisabled) {
      return;
    }
    sound.play("ui_click");
    savePanel.open({ mode: "load" });
  });
}
if (elements.missionSaveButton !== null) {
  elements.missionSaveButton.addEventListener("click", () => {
    if (mission === null) {
      return;
    }
    savePanel.open({ mode: "save" });
  });
}
if (elements.viewReturn !== null) {
  elements.viewReturn.addEventListener("click", () => {
    mission?.returnToActor?.();
  });
}
elements.menu.addEventListener("click", () => {
  if (mission !== null) {
    mission.requestExit();
    return;
  }
  showMissions();
});
elements.playToggle.addEventListener("click", togglePlay);
elements.stepBack.addEventListener("click", stepBack);
elements.stepForward.addEventListener("click", stepForward);
elements.logToggle.addEventListener("click", () => {
  const open = elements.logCard.classList.toggle("is-open");
  elements.logToggle.setAttribute("aria-expanded", String(open));
  elements.logToggle.textContent = open ? "Napló ▴" : "Napló ▾";
  if (open) {
    elements.log.scrollTop = elements.log.scrollHeight;
  }
});
elements.rotateLeft.addEventListener("click", () => {
  if (mission !== null) {
    mission.rotate(-1);
    return;
  }
  renderer?.rotate(-1);
});
elements.rotateRight.addEventListener("click", () => {
  if (mission !== null) {
    mission.rotate(1);
    return;
  }
  renderer?.rotate(1);
});
const PAN_STEP_PX = 120;
const panInput = createPanInputState();

function editableElement(node) {
  const tag = typeof node?.tagName === "string" ? node.tagName.toUpperCase() : "";
  return (
    tag === "INPUT" ||
    tag === "SELECT" ||
    tag === "TEXTAREA" ||
    node?.isContentEditable === true
  );
}

function applyPanInput() {
  const vector = panInput.vector();
  if (mission !== null) {
    mission.setPanDirection?.(vector.x, vector.y);
    return;
  }
  renderer?.setPanDirection?.(vector.x, vector.y);
}

function clearPanInput() {
  if (!panInput.clear()) {
    return;
  }
  applyPanInput();
}

function handleTargetMenuOpen(actions, screenPos) {
  if (Array.isArray(actions) && actions.length > 0) {
    clearPanInput();
    targetActionMenu.open(actions, { screenPos });
  } else {
    targetActionMenu.close();
  }
}

function panStep(x, y) {
  const dx = x * PAN_STEP_PX;
  const dy = y * PAN_STEP_PX;
  if (mission !== null) {
    mission.panBy?.(dx, dy);
    return;
  }
  renderer?.panBy?.(dx, dy);
}

function replayPanCenter() {
  if (renderer === null || playback === null) {
    return;
  }
  const state = playback.state();
  const event = state.lastEvent ?? state.event ?? null;
  const fighters = Array.isArray(response?.fighters) ? response.fighters : [];
  let chosen = null;
  for (const id of [event?.actor, event?.target]) {
    if (typeof id !== "string" || id === "") {
      continue;
    }
    const fighter = fighters.find(
      (entry) => entry?.id === id && entry.side === replayPlayerSide,
    );
    if (fighter !== undefined) {
      chosen = fighter;
      break;
    }
  }
  if (chosen === null) {
    chosen =
      fighters.find(
        (entry) =>
          entry?.side === replayPlayerSide &&
          state.fighters?.[entry.id]?.alive !== false,
      ) ?? null;
  }
  if (chosen === null) {
    return;
  }
  const position =
    state.fighters?.[chosen.id]?.pos ??
    state.fighters?.[chosen.id]?.position ??
    chosen.position;
  if (!Array.isArray(position) || position.length < 2) {
    return;
  }
  renderer.centerOnCell([Math.round(position[0]), Math.round(position[1])], {
    durationMs: 450,
  });
}

function centerView() {
  if (mission !== null) {
    mission.panCenter?.();
    return;
  }
  replayPanCenter();
}

function stopPanButton(button) {
  if (!panInput.releaseButton(button)) {
    return;
  }
  applyPanInput();
}

function startPanButton(button, x, y, event) {
  if (event?.button !== undefined && event.button !== 0) {
    return;
  }
  panInput.pressButton(button, x, y);
  applyPanInput();
}

function wirePanButton(button, x, y) {
  if (button === null) {
    return;
  }
  button.addEventListener("pointerdown", (event) => startPanButton(button, x, y, event));
  for (const type of ["pointerup", "pointercancel", "pointerleave"]) {
    button.addEventListener(type, () => stopPanButton(button));
  }
  button.addEventListener("click", (event) => {
    if (Number(event.detail) === 0) {
      panStep(x, y);
    }
  });
}

wirePanButton(elements.panUp, 0, -1);
wirePanButton(elements.panLeft, -1, 0);
wirePanButton(elements.panRight, 1, 0);
wirePanButton(elements.panDown, 0, 1);
if (elements.panCenter !== null) {
  elements.panCenter.addEventListener("click", () => centerView());
}

function canPanFromKeyboard(target) {
  if (currentScreen !== "scene") {
    return false;
  }
  if (targetActionMenu.isOpen()) {
    return false;
  }
  if (activeConfirmDialog !== null || savePanel.isOpen?.() || playPanel?.isOpen?.()) {
    return false;
  }
  if (editableElement(target)) {
    return false;
  }
  if (typeof document !== "undefined" && editableElement(document.activeElement)) {
    return false;
  }
  if (replaySheetPanel !== null && replaySheetPanel.isOpen?.()) {
    return false;
  }
  if (mission !== null) {
    if (mission.isModalOpen?.() === true) {
      return false;
    }
    if (mission.isDialogueOpen?.() === true) {
      return false;
    }
    if (mission.isCharacterSheetOpen?.() === true) {
      return false;
    }
  }
  return true;
}
if (elements.missionAbort !== null) {
  elements.missionAbort.addEventListener("click", () => {
    const fight = attachedFight;
    if (fight !== null) {
      showConfirmDialog({
        titleText: "Elhagyod a harcot?",
        questionText: "A harc véget ér, az eredménye nem marad meg.",
        confirmText: "Igen, kilépek",
        cancelText: "Maradok",
        onConfirm: () => {
          fight.session.abort();
          showMissions();
        },
      });
      return;
    }
    mission?.requestAbort();
  });
}
if (elements.missionGuideAck !== null) {
  elements.missionGuideAck.addEventListener("click", () => mission?.ackGuide());
}
window.addEventListener("keydown", (event) => {
  if (shouldPreventHeldPanRepeat(event, (key) => panInput.keyHeld(key))) {
    event.preventDefault();
  }
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) {
    return;
  }
  if (feedback?.isOpen?.()) {
    return;
  }
  const shortcutTarget = event.target;
  if (
    shortcutTarget?.closest?.(
      ".play-drawer, .feedback-dialog, .play-panel-button, .feedback-button",
    )
  ) {
    return;
  }
  if (event.key === "Escape" && targetActionMenu.isOpen()) {
    event.preventDefault();
    targetActionMenu.close({ restoreFocus: true });
    return;
  }
  if (event.key === "Escape") {
    if (mission !== null && mission.returnToActor?.()) {
      event.preventDefault();
      return;
    }
    if (mission !== null && mission.cancelCast()) {
      event.preventDefault();
      return;
    }
    if (mission !== null && mission.isCharacterSheetOpen()) {
      event.preventDefault();
      mission.closeCharacterSheet();
      return;
    }
    if (mission !== null && mission.isPowerPanelOpen()) {
      event.preventDefault();
      mission.closePower();
      return;
    }
    if (replaySheetPanel !== null && replaySheetPanel.isOpen()) {
      event.preventDefault();
      closeReplaySheet();
      return;
    }
  }
  const target = event.target;
  const tag = typeof target?.tagName === "string" ? target.tagName.toUpperCase() : "";
  if (
    tag === "INPUT" ||
    tag === "SELECT" ||
    tag === "TEXTAREA" ||
    target?.isContentEditable === true
  ) {
    return;
  }
  if (event.key === DEBUG_SENSE_KEY) {
    if (mission !== null) {
      event.preventDefault();
      mission.toggleDebugSense();
    }
    return;
  }
  if (elements.titleScreen !== null && !elements.titleScreen.hidden) {
    if (tag === "BUTTON") {
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      if (titleLoaderView(titleLoaderState).enterDisabled) {
        return;
      }
      event.preventDefault();
      dismissTitleScreen();
    }
    return;
  }
  if (targetActionMenu.isOpen()) {
    targetActionMenu.handleKeydown(event);
    return;
  }
  if (isPanKey(event.key) && canPanFromKeyboard(target)) {
    event.preventDefault();
    if (panInput.pressKey(event.key)) {
      applyPanInput();
    }
    return;
  }
  if (currentScreen === "party" && event.key === "Escape") {
    event.preventDefault();
    returnToMissions();
    return;
  }
  if (currentScreen === "scene" && (event.key === "c" || event.key === "C")) {
    if (mission !== null) {
      event.preventDefault();
      clearPanInput();
      mission.toggleCharacterSheet();
      return;
    }
    if (playback !== null) {
      event.preventDefault();
      replaySheetToggle();
      return;
    }
  }
  if (currentScreen === "scene" && (event.key === "p" || event.key === "P")) {
    if (mission !== null) {
      event.preventDefault();
      clearPanInput();
      mission.togglePower();
      return;
    }
  }
  if (currentScreen === "scene" && (event.key === "k" || event.key === "K")) {
    if (mission !== null) {
      event.preventDefault();
      mission.chooseAbility("search");
      return;
    }
  }
  if (mission !== null) {
    if (event.key === "q" || event.key === "Q") {
      mission.rotate(-1);
    } else if (event.key === "e" || event.key === "E") {
      mission.rotate(1);
    }
    return;
  }
  if (renderer === null) {
    return;
  }
  if (event.key === "q" || event.key === "Q") {
    renderer.rotate(-1);
  } else if (event.key === "e" || event.key === "E") {
    renderer.rotate(1);
  }
});
window.addEventListener("keyup", (event) => {
  if (!isPanKey(event.key)) {
    return;
  }
  if (panInput.releaseKey(event.key)) {
    event.preventDefault();
    applyPanInput();
  }
});
window.addEventListener("blur", clearPanInput);
elements.canvas.addEventListener("mousemove", (event) => {
  mission?.hoverAt({ x: event.clientX, y: event.clientY });
});
elements.canvas.addEventListener("mouseleave", () => {
  mission?.hoverAt({ x: -1, y: -1 });
});
elements.canvas.addEventListener("click", (event) => {
  if (
    shouldIgnoreSyntheticClick(Number(elements.canvas.dataset.lastTouchAt || 0), performance.now())
  ) {
    return;
  }
  mission?.clickAt({ x: event.clientX, y: event.clientY }, event);
});

function endPreview(reason, isError, keepPreview = false) {
  missionScreenToken += 1;
  const token = missionScreenToken;
  leaveScene();
  if (!keepPreview) {
    clearPreviewState(document, window.history, window.location);
  }
  showScreen("missions");
  const synced = syncMissionMode();
  setMissionStatus(reason, isError);
  synced.then(() => {
    if (token === missionScreenToken) {
      setMissionStatus(reason, isError);
    }
  });
}

async function launchPreview(options) {
  elements.replayControls.hidden = true;
  showScene();
  if (assets === null) {
    assets = await loadAssets3d();
  }
  launchMission({
    ...options,
    onExit: () => endPreview("A próbajáték véget ért.", false, true),
    onInvalidStart: (reason) => endPreview(reason, true),
  });
}

function runPreview(id) {
  return startPreview({
    id,
    fetchImpl: (...args) => window.fetch(...args),
    document,
    reload: () => window.location.reload(),
    launch: launchPreview,
    fail: (reason) => endPreview(reason, true),
  });
}

async function loadAttachAssets(transport, id) {
  try {
    if (assets === null) {
      assets = await loadAssets3d();
    }
  } catch {
    transport.close();
    if (currentGameId === id) {
      currentGameId = null;
    }
    showAttachFailure();
    return false;
  }
  if (transport.isClosed()) {
    if (currentGameId === id) {
      currentGameId = null;
    }
    showAttachFailure();
    return false;
  }
  return true;
}

function attachMissionFailure() {
  leaveScene();
  closeCampaignConnection();
  closeAttachConnection();
  showAttachFailure();
}

async function campaignIdsForAttach() {
  if (campaignList.length > 0) {
    return campaignList;
  }
  try {
    const response = await fetch("/api/campaigns", { cache: "no-store" });
    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data)) {
        campaignList = data;
      }
    }
  } catch {
    return campaignList;
  }
  return campaignList;
}

async function attachMissionGame(attach, transport, first) {
  showScene();
  if (!(await loadAttachAssets(transport, attach.id))) {
    return;
  }
  const session = createSession(transport);
  const connection = {
    transport,
    session,
    state: null,
    saved: false,
    debrief: null,
    joined: true,
    storage: memoryStorage(),
    traveling: false,
    mapRequested: false,
  };
  attachConnection = connection;
  connection.rejoinWatched = true;
  watchRejoin(session, connection);
  session.on("mission_state", (message) => {
    if (campaignConnection === connection) {
      return;
    }
    if (message?.campaign === null || typeof message?.campaign !== "object") {
      return;
    }
    if (typeof message.campaign.id !== "string" || message.campaign.id === "") {
      return;
    }
    void (async () => {
      const campaigns = await campaignIdsForAttach();
      if (attachedCampaignId(message, campaigns) === null) {
        return;
      }
      if (attachConnection !== connection || campaignConnection === connection) {
        return;
      }
      attachConnection = null;
      closeCampaignConnection();
      campaignConnection = connection;
      installCampaignHandlers(connection);
    })();
  });
  launchMission({
    missionId: typeof first?.mission === "string" ? first.mission : "",
    party: Array.isArray(first?.party) ? first.party : [],
    scout: typeof first?.scout === "string" ? first.scout : "",
    seed: Number.isInteger(first?.seed) ? first.seed : undefined,
    sharedSession: session,
    attach: true,
    joined: true,
    onExit: showMissions,
    onInvalidStart: () => attachMissionFailure(),
  });
  transport.release();
  syncMission();
}

function attachCampaignGame(transport) {
  showScreen("world-map");
  const map = ensureWorldMap();
  map?.update(null);
  map?.setStatus("Kapcsolódás…");
  createCampaignConnection({ transport, joined: true });
  transport.release();
}

async function attachFightGame(attach, transport, first) {
  showScene();
  if (!(await loadAttachAssets(transport, attach.id))) {
    return;
  }
  const session = createSession(transport);
  const connection = {
    transport,
    session,
    state: null,
    saved: false,
    debrief: null,
    joined: true,
    storage: memoryStorage(),
    traveling: false,
    mapRequested: false,
  };
  attachConnection = connection;
  const fight = { session, ended: null, element: null };
  attachedFight = fight;
  session.on("end", (message) => {
    fight.ended = message;
  });
  if (elements.missionAbort !== null) {
    elements.missionAbort.textContent = "Harc elhagyása";
    elements.missionAbort.hidden = false;
  }
  launchMission({
    missionId: "",
    party: [],
    scout: "",
    sharedSession: session,
    attach: true,
    joined: true,
    playerSide: fightPlayerSide(first?.fighters),
    onExit: showMissions,
    onInvalidStart: () => attachMissionFailure(),
  });
  transport.release();
  syncMission();
}

async function startAttach(attach) {
  showScreen("attaching");
  if (attach.spectator) {
    enterSpectatorMode();
  }
  const raw = serverTransport({ id: attach.id, spectator: attach.spectator });
  const transport = attachTransport(raw, { spectator: attach.spectator });
  let first;
  try {
    const rawMessage = await transport.waitFirst(ATTACH_TIMEOUT_MS);
    first = typeof rawMessage === "string" ? JSON.parse(rawMessage) : rawMessage;
    if (first === null || typeof first !== "object" || Array.isArray(first)) {
      throw new Error("invalid");
    }
  } catch {
    transport.close();
    if (currentGameId === attach.id) {
      currentGameId = null;
    }
    showAttachFailure();
    return;
  }
  if (transport.isClosed()) {
    if (currentGameId === attach.id) {
      currentGameId = null;
    }
    showAttachFailure();
    return;
  }
  if (first.type === "mission_loaded") {
    await attachMissionGame(attach, transport, first);
    return;
  }
  if (first.type === "campaign_state") {
    attachCampaignGame(transport);
    return;
  }
  if (first.type === "started") {
    await attachFightGame(attach, transport, first);
    return;
  }
  transport.close();
  if (currentGameId === attach.id) {
    currentGameId = null;
  }
  showAttachFailure();
}

async function preloadStaticEngine() {
  let unsubscribe = () => {};
  setTitleLoaderState({
    phase: "loading",
    percent: 2,
    stage: "Játékmotor indítása…",
    error: "",
    canReplayFallback: false,
  });
  try {
    const engine = getBrowserEngine();
    unsubscribe = engine.onProgress(({ percent, stage }) => {
      setTitleLoaderState({ percent, stage });
    });
    await engine.warmup();
    setTitleLoaderState({ percent: 98, stage: "Küldetések betöltése…" });
    await Promise.all([loadMissionList(), loadCampaignList()]);
    unsubscribe();
    setTitleLoaderState({
      phase: "ready",
      percent: 100,
      stage: "",
      error: "",
      canReplayFallback: false,
    });
  } catch (error) {
    unsubscribe();
    if (scenesPromise !== null) {
      try {
        await scenesPromise;
      } catch {
        scenes = [];
      }
    }
    setTitleLoaderState({
      phase: "error",
      error: error instanceof Error && error.message !== "" ? error.message : String(error),
      canReplayFallback: scenes.length > 0,
    });
  }
}

async function start() {
  try {
    staticMode = await isStaticMode();
  } catch (error) {
    setMissionStatus(error.message, true);
    return;
  }
  fillModeOptions(elements.modeSelect, staticMode);
  installCampaignMenuControls();
  if (!staticMode) {
    const attach = attachRequest(window.location.search);
    if (shouldInitServerFeatures(attach)) {
      await initServerFeatures();
    } else {
      await initBugReporter({ mode: "server" });
    }
    if (attach !== null) {
      await startAttach(attach);
      return;
    }
    const preview = previewId(window.location.search);
    if (preview !== null) {
      await runPreview(preview);
      return;
    }
    syncMissionMode();
    legalUi.maybeOpenStartupDisclaimer();
    return;
  }
  await initBugReporter({ mode: "static", staticInfo: await staticMeta() });
  scenesPromise = availableScenes().then((loaded) => {
    scenes = Array.isArray(loaded) ? loaded : [];
    return scenes;
  });
  const preloadPromise = preloadStaticEngine();
  try {
    await scenesPromise;
  } catch (error) {
    scenes = [];
    setMissionStatus(error.message, true);
    await preloadPromise;
    return;
  }
  if (scenes.length === 0) {
    setMissionStatus("Nincs elérhető jelenet.", true);
    await preloadPromise;
    return;
  }
  fillSceneOptions(elements.scene, scenes);
  const first = scenes[0];
  elements.scene.value = first.id;
  applySeedBounds(elements.replaySeed, first);
  fillSideOptions(elements.side, first);
  await preloadPromise;
  if (!titleLoaderView(titleLoaderState).enterDisabled) {
    legalUi.maybeOpenStartupDisclaimer();
  }
}

syncContinueButton();
requestAnimationFrame(tick);
start();
