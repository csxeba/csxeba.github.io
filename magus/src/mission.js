import { activePowerEntry } from "./power-countdown-model.js";
import { createPlayback } from "./playback.js";
import { createPacer } from "./pacing.js";
import { createScene3d as defaultCreateScene3d } from "./scene3d.js";
import { exitMarkers } from "./scene3d-model.js";
import { createHud } from "./hud.js";
import { createPortraitIcons } from "./portrait-icons.js";
import { createWeaponIcons } from "./weapon-icons.js";
import { createInteractive } from "./interactive.js";
import { createDiceCinematic } from "./dice-cinematic.js";
import { createTimeline, beatHoldsCamera, ROLL_CARD_MS } from "./combat-timeline-model.js";
import {
  attackCinematic,
  damageCinematic,
  feintDamage,
  initiativeCinematic,
} from "./attack-cinematic-model.js";
import { cinematicFor, powerCinematic, powerResistCinematic } from "./dice-cinematic-model.js";
import { cinematicDetailAllowed, isCertainCheck } from "./cinematic-mode-model.js";
import { createCharacterSheetPanel } from "./character-sheet.js";
import { disabledMap, sheetHeader } from "./character-sheet-model.js";
import { tpBreakdownLines } from "./debrief-model.js";
import { createSession, webSocketTransport } from "./session.js";
import { pathHasDisplacement } from "./anim-model.js";
import { alignMoveEvent } from "./explore-motion.js";
import {
  MOVE_MODES,
  directionBetween,
  forceOpenIntent,
  lockpickIntent,
  pickpocketIntent,
  searchIntent,
} from "./decision-model.js";
import { actionIntent, targetActions } from "./target-actions.js";
import {
  gatherFireIntent,
  loadFavorites,
  meditateIntent,
  mergePowerState,
  powerPanelModel,
  powerUser,
  prayIntent,
  toggleFavorite,
} from "./powers-model.js";
import {
  castAdvance,
  castAllowedCells,
  castApplyPreview,
  castAutoChooseTarget,
  castChooseAttribute,
  castChooseTarget,
  castClickCell,
  castFlow,
  castHover,
  castHoverTarget,
  castPreviewIntensity,
  castPreviewMatches,
  castRefresh,
  castSetIntensity,
  castTargetMarkers,
  exploreCastIntent,
} from "./cast-target-model.js";
import { createPowerPanel } from "./power-panel.js";
import {
  ABORT_VOICE,
  applyExploreState,
  combatHiddenFighters,
  createExploreStateGate,
  createSensedMarkTracker,
  sensedMarks,
  debriefView,
  dialogueParticipants,
  exploreAbilityBar,
  exploreClick,
  exploreExtras,
  exploreHudState,
  explorePotions,
  exploreTargets,
  exploreResponse,
  exitAt,
  hoverHint,
  hudSignature,
  inventoryView,
  liveExploreState,
  markerActorId,
  mergeExploreState,
  rightClickIntent,
  selectHero,
  targetAt,
} from "./mission-model.js";
import {
  createBarkToast,
  createBriefingPanel,
  createDebriefPanel,
  createHintPanel,
  createInventoryPanel,
} from "./mission-panels.js";
import { createConversationSubtitle } from "./conversation-subtitle.js";
import { createDialoguePanel } from "./dialogue-panel.js";
import { createServiceController } from "./service-panel.js";
import {
  exploreDrawChoice,
  exploreMoveForecast,
  exploreWeaponHudModel,
} from "./explore-hud-model.js";
import {
  appendExploreLogEvents,
  createMissionLog,
  revealCombatLog,
  syncMissionLog,
} from "./mission-log.js";
import { karmaDeltaText } from "./karma-model.js";
import { createSteppedClock } from "./stepped-clock.js";
import { createMissionRunes } from "./mission-runes.js";
import { absentFighterIds, createSiegeSpeed, goalsAtRound, pendingWaves } from "./siege-model.js";
import { createSiegeUi } from "./siege-ui.js";
import { hiddenInterveners, intervenerMarkers, intervenerRunes } from "./intervener-model.js";
import {
  debriefExperienceText,
  editableTarget,
  explorationEventDuration,
  fighterSignature,
  hasClassToken,
  heroAtCell,
  insertBeforeMissionBack,
  sceneSignature,
  screenPositionOf,
  targetCellSignature,
} from "./mission-helpers.js";
import { writeSave } from "./save-store.js";
import { gameSocketUrl, memoryStorage, newGameId, signalReady } from "./live-game.js";

const HERO_SIDE = "hosok";
const DEFAULT_MOVE_MODE = "walk";
export const DEBUG_SENSE_KEY = "F3";
const NOTICE_HIGHLIGHT_MS = 2000;
const DOOR_OPENING_INTENTS = new Set(["interact", "lockpick", "force_open"]);
const SKIP_PLAYBACK_KEYS = new Set([" ", "Space", "Spacebar", "Enter", "Escape"]);
const IMMEDIATE_SESSION_TYPES = new Set(["disconnect", "server_error", "error"]);
const EXPLORATION_CARD_TYPES = new Set([
  "initiative",
  "attack",
  "damage",
  "shield_bash",
  "disarm",
]);

export function attachedCampaignId(message, campaigns) {
  const campaign = message?.campaign;
  if (campaign === null || typeof campaign !== "object" || Array.isArray(campaign)) {
    return null;
  }
  const id = campaign.id;
  if (typeof id !== "string" || id === "" || !Array.isArray(campaigns)) {
    return null;
  }
  return campaigns.some((entry) => entry && typeof entry === "object" && entry.id === id)
    ? id
    : null;
}

export async function loadMissions(source = null) {
  if (source !== null) {
    let data;
    try {
      data = await source.missions();
    } catch (error) {
      if (error instanceof Error && error.message !== "") {
        throw error;
      }
      throw new Error("A küldetések listája nem érhető el.");
    }
    if (!Array.isArray(data)) {
      throw new Error("A küldetések listája hibás formátumú.");
    }
    return data;
  }
  let response;
  try {
    response = await fetch("/api/missions");
  } catch {
    throw new Error("A küldetések listája nem érhető el.");
  }
  if (!response.ok) {
    throw new Error(`A küldetések listáját nem sikerült betölteni (${response.status}).`);
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("A küldetések listája nem érvényes JSON.");
  }
  if (!Array.isArray(data)) {
    throw new Error("A küldetések listája hibás formátumú.");
  }
  return data;
}

export function createMission(options) {
  const {
    canvas,
    overlay,
    sceneScreen,
    elements,
    assets,
    missionId,
    party,
    scout,
    seed,
    loadout = null,
    preview = null,
    playerSide = HERO_SIDE,
    attach = false,
    joined = attach,
    onExit = () => {},
    onInvalidStart = () => {},
    onDisconnect = () => {},
    onUpdate = () => {},
    onEvents = null,
    onRollCard = () => {},
    onEventSound = () => {},
    onOpenTargetMenu = () => {},
    setStatus = () => {},
    transport: providedTransport = null,
    sharedSession = null,
    campaignTravel = null,
    schemas = undefined,
    clockNow = () => performance.now(),
    createRenderer = defaultCreateScene3d,
    voice = { play() {}, stop() {} },
    getCinematicDetail = () => "full",
    dialogueGuardMs = undefined,
    loadSnapshot = null,
    storage = globalThis.localStorage,
  } = options;

  const portraitIcons = createPortraitIcons(assets);
  const weaponIcons = createWeaponIcons(assets);
  const hudOptions = {
    portraitIcon: (fighter) => portraitIcons.iconFor(fighter),
    weaponIcon: (weapon) => weaponIcons.iconFor(weapon),
    onOpenSheet: (id) => toggleCharacterSheet(id),
  };
  const ownedTransport = sharedSession === null;
  const transport = ownedTransport
    ? (providedTransport ?? webSocketTransport(gameSocketUrl(newGameId())))
    : null;
  const autosaveStorage = joined ? memoryStorage() : storage;
  if (elements.missionInventory !== null) {
    elements.missionInventory.onclick = () => toggleInventory();
  }
  const session = sharedSession ?? createSession(transport, schemas);
  const bark = createBarkToast(sceneScreen);
  const cinematic = createDiceCinematic(sceneScreen, {
    portraitIcon: (entry) => {
      const roster = combatActive ? combatRoster : (latestState?.fighters ?? []);
      const fighter = roster.find((candidate) => candidate.id === entry?.id) ?? null;
      return fighter === null ? null : portraitIcons.iconFor(fighter);
    },
  });
  const panels = {
    briefing: null,
    dialogue: null,
    debrief: null,
    inventory: null,
    hint: null,
    power: null,
    service: null,
  };

  let renderer = null;
  const subtitle = createConversationSubtitle(sceneScreen, {
    anchorFor: (event) => {
      if (renderer === null) {
        return null;
      }
      if (typeof event?.actor === "string" && event.actor !== "") {
        const point = renderer.screenPointOf?.(event.actor);
        if (point !== null && point !== undefined) {
          return point;
        }
      }
      const cell = event?.data?.cell;
      if (!Array.isArray(cell)) {
        return null;
      }
      const point = renderer.cellScreenPoint?.(cell);
      return point === null || point === undefined ? null : { x: point.x, y: point.y - 28 };
    },
  });
  let playback = null;
  let pacer = null;
  let hud = null;
  let interactive = null;
  let combatPlayback = null;
  let combatActive = false;
  let exploreTimeline = null;
  let combatFow = null;
  let combatRoster = [];
  let combatGoals = [];
  let combatWaves = [];
  const siegeUi = createSiegeUi({
    panel: elements.objectivePanel ?? null,
    list: elements.objectiveList ?? null,
    banner: elements.waveBanner ?? null,
    nameOf: (id) => combatRoster.find((fighter) => fighter?.id === id)?.name ?? null,
    playerSide,
  });
  let playing = false;
  let attackPlaybackActive = false;
  let pendingCombat = null;
  let pendingMissionState = null;
  const pendingKarmaShifts = [];
  let skipKeyHandler = null;
  let skipKeyTarget = null;
  let explorePaceFactor = 1;
  let lastHudIndex = -2;
  let lastHudSignature = null;
  let lastHudRequestKey = "";
  let latestState = null;
  let clockOffset = null;
  let holdStartedAt = null;
  const steppedClock = createSteppedClock(clockNow);
  const runes = createMissionRunes(clockNow);
  let moveMode = DEFAULT_MOVE_MODE;
  let hover = null;
  let toast = null;
  let debugSense = false;
  let targetMenuOpen = false;
  let targetMenuTarget = null;
  let targetMenuCell = null;
  let targetMenuScreenPos = null;
  let noticeHighlight = null;
  let phase = "starting";
  let phaseBeforeHint = null;
  let stopped = false;
  let cinematicHoldCount = 0;
  let cinematicHoldGeneration = 0;
  let sceneKey = null;
  let fighterKey = null;
  let currentSceneId = null;
  let savedCameraView = null;
  let exitConfirm = null;
  let pendingApproach = null;
  const openModals = new Set();
  let explorePauseSent = false;
  let selectedHero = null;
  let missionLog = createMissionLog();
  let previewPlayback = null;
  let previewName = "";
  let sceneViewSeen = null;
  let sceneName = "";
  let combatLogSeen = 0;
  let exploreLogSeen = 0;
  let lastHudLogLength = -1;
  let lastHudState = null;
  let allEvents = [];
  const pendingEvents = [];
  const queuedExploreEvents = [];
  const pendingBarks = [];
  const exploreGate = createExploreStateGate();
  const sensedTracker = createSensedMarkTracker();
  let previewFighters = [];
  let dialogueSpeakerId = null;
  let dialogueSubmitted = false;
  let money = { silver: 0, gold: 0 };
  let lastStateMessage = null;
  let pendingSceneView = null;
  let pendingHint = null;
  let pendingDialogue = null;
  let pendingDebrief = null;
  let activeGuide = null;
  let pendingGuide = undefined;
  let unsubscribeGuide = null;
  let unsubscribers = [];
  let combatVision = { source: null, seen: null, visible: null };
  let sheetPanel = null;
  let sheetHeroId = null;
  let sheetSignature = null;
  let levelUpPreview = null;
  let pendingSaveSlot = null;
  let saveInFlight = false;
  let queuedAutosave = false;
  let saveCount = 0;
  let lastSaveError = null;
  let saveBannerMessage = null;
  let saveBannerNode = null;
  let saveBannerTextNode = null;
  let autosaveScene = null;
  let skipInitialAutosave = loadSnapshot !== null;
  let debriefFields = null;
  let debriefExperienceLine = null;
  let debriefSaveStatusLine = null;
  let debriefSaveDefaultText = "";
  let combatNoticeLogged = false;
  let started = false;
  let pendingLoad = loadSnapshot;
  let missionMeta = {
    id: missionId,
    title: "",
    party: Array.isArray(party) ? [...party] : [],
    scout,
    seed,
    phase: "starting",
  };
  let powerSignature = null;
  const powerEventOverrides = new Map();
  let exploreCast = null;
  let castPreviewTimer = null;
  let castPreviewKey = null;
  let exploreHazards = [];
  let potionConfirmTier = null;
  const sheetRefs = new WeakMap();
  let sheetRefCounter = 0;
  let exploreSeenCache = { source: null, seen: null };
  let exploreExtrasCache = {
    state: null,
    hoverKey: null,
    targetKey: null,
    selected: null,
    debugSense: null,
    extras: null,
  };
  const playedExploreChecks = new WeakSet();
  let exitsCache = { state: null, markers: null };
  let hiddenCache = { roster: null, fow: null, index: -2, syncRevision: -1, value: null };
  let readySignaled = false;
  let localChoiceSerial = 0;

  function signalSceneReady() {
    if (!joined || readySignaled) {
      return;
    }
    readySignaled = true;
    signalReady();
  }

  function currentServerNow() {
    const fallback = (holdStartedAt === null ? clockNow() : holdStartedAt) + (clockOffset ?? 0);
    return steppedClock.now(latestState) ?? fallback;
  }

  function currentLiveState() {
    if (latestState === null) {
      return null;
    }
    const time = clockOffset === null ? latestState.now_ms : currentServerNow();
    return liveExploreState(latestState, time);
  }

  function cellKeySet(cells) {
    const keys = new Set();
    for (const cell of cells) {
      keys.add(`${cell[0]},${cell[1]}`);
    }
    return keys;
  }

  function combatVisionSets() {
    if (combatFow !== combatVision.source) {
      combatVision = {
        source: combatFow,
        seen: Array.isArray(combatFow?.seen_cells) ? cellKeySet(combatFow.seen_cells) : null,
        visible: Array.isArray(combatFow?.visible_cells)
          ? cellKeySet(combatFow.visible_cells)
          : null,
      };
    }
    return combatVision;
  }

  function exploreSeen(state) {
    const source = state?.seen ?? null;
    if (source !== exploreSeenCache.source) {
      exploreSeenCache = {
        source,
        seen: Array.isArray(source) ? cellKeySet(source) : null,
      };
    }
    return exploreSeenCache.seen;
  }

  function exploreExitMarkers(state) {
    if (state !== exitsCache.state) {
      exitsCache = {
        state,
        markers: exitMarkers(state?.scene, state?.exits),
      };
    }
    return exitsCache.markers;
  }

  function liveFighters() {
    if (!combatActive && previewPlayback === null) {
      const live = currentLiveState();
      return live?.fighters ?? previewFighters;
    }
    const source = combatActive ? combatRoster : previewFighters;
    const playbackState = combatActive ? combatPlayback?.state() : previewPlayback.state();
    if (playbackState === null || playbackState === undefined) {
      return source;
    }
    return source.map((fighter) => {
      const current = playbackState.fighters[fighter.id];
      return Array.isArray(current?.pos) ? { ...fighter, position: current.pos } : fighter;
    });
  }

  function hiddenFightersFor(fightState) {
    if (
      combatRoster === hiddenCache.roster &&
      combatFow === hiddenCache.fow &&
      fightState.index === hiddenCache.index &&
      fightState.syncRevision === hiddenCache.syncRevision
    ) {
      return hiddenCache.value;
    }
    hiddenCache = {
      roster: combatRoster,
      fow: combatFow,
      index: fightState.index,
      syncRevision: fightState.syncRevision,
      value: new Set([
        ...combatHiddenFighters(combatRoster, fightState, combatFow, playerSide),
        ...absentFighterIds(fightState),
        ...hiddenInterveners(fightState),
      ]),
    };
    return hiddenCache.value;
  }

  function explorationAttackPending() {
    if (combatActive || previewPlayback !== null || playback === null) {
      return false;
    }
    if (attackPlaybackActive) {
      return true;
    }
    const index = playback.state().index;
    for (let i = index + 1; i < allEvents.length; i += 1) {
      if (allEvents[i]?.type === "attack" || allEvents[i]?.type === "power_attack") {
        return true;
      }
    }
    return false;
  }

  function combatStartWaitsForExploration() {
    return (
      !combatActive &&
      previewPlayback === null &&
      playback !== null &&
      (playing || explorationAttackPending())
    );
  }

  function clearPendingCombat() {
    pendingCombat = null;
  }

  function alignedExploreEvents(events, live) {
    if (!Array.isArray(live?.fighters)) {
      return events;
    }
    const positions = new Map();
    for (const fighter of live.fighters) {
      if (typeof fighter?.id === "string" && Array.isArray(fighter.position)) {
        positions.set(fighter.id, fighter.position);
      }
    }
    if (positions.size === 0) {
      return events;
    }
    let changed = false;
    const aligned = events.map((event) => {
      if (event?.type !== "move" || typeof event.actor !== "string") {
        return event;
      }
      const position = positions.get(event.actor);
      if (position === undefined) {
        return event;
      }
      const next = alignMoveEvent(event, position);
      if (next !== event) {
        changed = true;
      }
      return next;
    });
    return changed ? aligned : events;
  }

  function pendingCombatLive(live) {
    const started = pendingCombat?.started;
    if (live === null || live === undefined || !started) {
      return live;
    }
    const positions = new Map();
    for (const fighter of started.fighters ?? []) {
      if (typeof fighter?.id === "string" && Array.isArray(fighter.position)) {
        positions.set(fighter.id, fighter.position);
      }
    }
    if (positions.size === 0) {
      return live;
    }
    let changed = false;
    const fighters = (live.fighters ?? []).map((fighter) => {
      const position = positions.get(fighter.id);
      if (position === undefined) {
        return fighter;
      }
      changed = true;
      return {
        ...fighter,
        position: [position[0], position[1]],
        plan: null,
        moving: null,
      };
    });
    return changed ? { ...live, fighters } : live;
  }

  function applyStateMessage(message) {
    lastStateMessage = message;
    money = {
      silver: Number.isInteger(message.silver) ? message.silver : 0,
      gold: Number.isInteger(message.gold) ? message.gold : 0,
    };
    showMoney();
    updateInventory();
    notify();
  }

  function applyPendingMissionState() {
    if (pendingMissionState === null) {
      return;
    }
    const message = pendingMissionState;
    pendingMissionState = null;
    applyStateMessage(message);
  }

  function applyKarmaShift(message) {
    const text = karmaDeltaText(message);
    if (text === "") {
      return;
    }
    toast = text;
    missionLog.appendLine(text);
    notify();
  }

  function flushPendingKarmaShifts() {
    if (pendingKarmaShifts.length === 0) {
      return;
    }
    const items = pendingKarmaShifts.splice(0);
    for (const message of items) {
      applyKarmaShift(message);
    }
  }

  function finishExplorationPlayback() {
    attackPlaybackActive = false;
    if (stopped || combatActive || previewPlayback !== null) {
      return;
    }
    if (pendingCombat !== null) {
      applyPendingMissionState();
      flushPendingKarmaShifts();
      const pending = pendingCombat;
      pendingCombat = null;
      flushPendingBarks();
      const queue = pending.queue.splice(0);
      for (const deliver of queue) {
        if (stopped) {
          return;
        }
        deliver();
      }
      drainDeferredMessages();
      return;
    }
    flushDeferredExploreState();
    applyPendingMissionState();
    flushPendingKarmaShifts();
    flushPendingBarks();
    drainDeferredMessages();
  }

  function skipExplorationPlayback() {
    if (stopped || combatActive) {
      return false;
    }
    if (pendingCombat === null && !explorationAttackPending()) {
      return false;
    }
    if (cinematicHoldCount <= 0) {
      return false;
    }
    cinematic.clear();
    return true;
  }

  function drainDeferredMessages() {
    flushPendingBarks();
    if (
      pendingSceneView === null &&
      pendingHint === null &&
      pendingDialogue === null &&
      pendingDebrief === null &&
      pendingGuide === undefined
    ) {
      return;
    }
    if (combatBusy()) {
      return;
    }
    if (pendingDebrief !== null) {
      const message = pendingDebrief;
      pendingDebrief = null;
      handleDebrief(message);
      return;
    }
    if (pendingSceneView !== null) {
      const message = pendingSceneView;
      pendingSceneView = null;
      handleSceneView(message);
    }
    if (pendingHint !== null && !combatAwaitingDecision()) {
      const message = pendingHint;
      pendingHint = null;
      handleHint(message);
    }
    if (pendingGuide !== undefined && panels.hint === null) {
      activeGuide = pendingGuide;
      pendingGuide = undefined;
      notify();
    }
    if (pendingDialogue !== null) {
      const message = pendingDialogue;
      pendingDialogue = null;
      handleDialogue(message);
    }
  }

  function exploreExtrasFor(rawState, liveState, hoverValue) {
    const hoverKey = Array.isArray(hoverValue)
      ? `${hoverValue[0]},${hoverValue[1]}`
      : null;
    const targetKey = targetCellSignature(liveState);
    if (
      rawState === exploreExtrasCache.state &&
      hoverKey === exploreExtrasCache.hoverKey &&
      targetKey === exploreExtrasCache.targetKey &&
      selectedHero === exploreExtrasCache.selected &&
      debugSense === exploreExtrasCache.debugSense
    ) {
      return exploreExtrasCache.extras;
    }
    const source = liveState ?? rawState;
    const extras = exploreExtras(source, hoverValue, selectedHero, { debugSense });
    const seen = rawState === null ? null : exploreSeen(rawState);
    if (seen !== null) {
      extras.seen = seen;
    }
    exploreExtrasCache = {
      state: rawState,
      hoverKey,
      targetKey,
      selected: selectedHero,
      debugSense,
      extras,
    };
    return extras;
  }

  function closeTargetMenu() {
    if (!targetMenuOpen) {
      return;
    }
    targetMenuOpen = false;
    targetMenuTarget = null;
    targetMenuCell = null;
    targetMenuScreenPos = null;
    onOpenTargetMenu(null, null);
  }

  function clearCastPreviewTimer() {
    if (castPreviewTimer !== null) {
      clearTimeout(castPreviewTimer);
      castPreviewTimer = null;
    }
    castPreviewKey = null;
  }

  function castPreviewSelector(flow) {
    if (flow === null || flow === undefined) {
      return null;
    }
    if (flow.step === "cell" && Array.isArray(flow.hover) && flow.hover.length === 2) {
      return {
        selector: { cell: [flow.hover[0], flow.hover[1]] },
        key: `cell:${flow.hover[0]},${flow.hover[1]}`,
      };
    }
    if (flow.step === "target" && typeof flow.hoverTarget === "string" && flow.hoverTarget !== "") {
      return { selector: { target: flow.hoverTarget }, key: `target:${flow.hoverTarget}` };
    }
    return null;
  }

  function exploreCastMatchesSelector(flow, selector) {
    const pick = castPreviewSelector(flow);
    if (pick === null) {
      return false;
    }
    const left = pick.selector;
    if (selector.cell !== undefined) {
      return (
        Array.isArray(left.cell) &&
        Array.isArray(selector.cell) &&
        left.cell[0] === selector.cell[0] &&
        left.cell[1] === selector.cell[1]
      );
    }
    return left.target === selector.target;
  }

  function scheduleExploreCastPreview() {
    const flow = exploreCast;
    const actor = selectedHero;
    const pick = castPreviewSelector(flow);
    if (
      pick === null ||
      typeof actor !== "string" ||
      actor === "" ||
      !answering() ||
      typeof session.castPreview !== "function"
    ) {
      clearCastPreviewTimer();
      return;
    }
    const power = flow.option.power;
    const intensity = castPreviewIntensity(flow);
    const key = `${actor}|${power}|${intensity}|${pick.key}`;
    if (key === castPreviewKey) {
      return;
    }
    clearCastPreviewTimer();
    castPreviewKey = key;
    castPreviewTimer = setTimeout(() => {
      castPreviewTimer = null;
      if (
        exploreCast === null ||
        exploreCast.option.power !== power ||
        castPreviewIntensity(exploreCast) !== intensity ||
        selectedHero !== actor ||
        castPreviewKey !== key ||
        !exploreCastMatchesSelector(exploreCast, pick.selector)
      ) {
        return;
      }
      session.castPreview({
        actor,
        power,
        intensity,
        ...pick.selector,
      });
    }, 80);
  }

  function handleExploreCastPreview(message) {
    if (
      exploreCast === null ||
      combatActive ||
      pendingCombat !== null ||
      stopped ||
      typeof message?.actor !== "string" ||
      message.actor !== selectedHero ||
      !castPreviewMatches(exploreCast, message)
    ) {
      return;
    }
    exploreCast = castApplyPreview(exploreCast, message);
    notify();
  }

  function actionIntentFor(action) {
    if (
      action === null ||
      typeof action !== "object" ||
      typeof action.target !== "string" ||
      action.target === ""
    ) {
      return null;
    }
    if (action.kind === "lockpick") {
      return lockpickIntent(selectedHero, action.target);
    }
    if (action.kind === "force_open") {
      return forceOpenIntent(selectedHero, action.target);
    }
    if (action.kind === "pickpocket") {
      return pickpocketIntent(selectedHero, action.target);
    }
    return actionIntent(action, selectedHero);
  }

  function sendTargetAction(action) {
    if (
      typeof selectedHero !== "string" ||
      selectedHero === "" ||
      action === null ||
      typeof action !== "object" ||
      action.enabled !== true
    ) {
      return;
    }
    if (
      action.kind === "select_hero" &&
      typeof action.target === "string" &&
      action.target !== ""
    ) {
      closeTargetMenu();
      chooseHero(action.target);
      return;
    }
    const intent = actionIntentFor(action);
    if (intent === null) {
      return;
    }
    closeTargetMenu();
    sendIntent(intent);
  }

  function searchArea() {
    if (combatActive || !answering() || typeof selectedHero !== "string") {
      return false;
    }
    const options = latestState?.options?.[selectedHero] ?? null;
    if (
      options === null ||
      typeof options !== "object" ||
      !Object.prototype.hasOwnProperty.call(options, "search")
    ) {
      return false;
    }
    const reason = options.search;
    if (reason !== null && reason !== undefined) {
      toast = reason;
      notify();
      return false;
    }
    return sendIntent(searchIntent(selectedHero));
  }

  function cellsForTarget(target) {
    const scene = latestState?.scene;
    if (scene === null || scene === undefined || typeof target !== "string") {
      return [];
    }
    const object = (scene.objects ?? []).find((item) => item?.id === target);
    if (object !== undefined && Array.isArray(object.pos)) {
      return [[object.pos[0], object.pos[1]]];
    }
    const door = (scene.doors ?? []).find((item) => item?.id === target);
    if (door !== undefined && Array.isArray(door.cells)) {
      return door.cells
        .filter((cell) => Array.isArray(cell) && cell.length === 2)
        .map((cell) => [cell[0], cell[1]]);
    }
    return [];
  }

  function noticeCellsOf(event) {
    const data = event?.data ?? {};
    if (Array.isArray(data.cells) && data.cells.length > 0) {
      return data.cells
        .filter((cell) => Array.isArray(cell) && cell.length === 2)
        .map((cell) => [cell[0], cell[1]]);
    }
    return cellsForTarget(event?.target);
  }

  function rememberNotice(event) {
    const cells = noticeCellsOf(event);
    const target =
      typeof event?.target === "string" && cells.length === 0 ? event.target : null;
    if (cells.length === 0 && target === null) {
      return;
    }
    const until = clockNow() + NOTICE_HIGHLIGHT_MS;
    if (noticeHighlight !== null && clockNow() < noticeHighlight.until) {
      const seen = new Set(noticeHighlight.cells.map((cell) => `${cell[0]},${cell[1]}`));
      const merged = [...noticeHighlight.cells];
      for (const cell of cells) {
        const key = `${cell[0]},${cell[1]}`;
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(cell);
        }
      }
      const targets = [...noticeHighlight.targets];
      if (target !== null && !targets.includes(target)) {
        targets.push(target);
      }
      noticeHighlight = { cells: merged, targets, until };
      return;
    }
    noticeHighlight = { cells, targets: target === null ? [] : [target], until };
  }

  function activeNoticeCells() {
    if (noticeHighlight === null || clockNow() >= noticeHighlight.until) {
      return [];
    }
    const cells = noticeHighlight.cells.map((cell) => [cell[0], cell[1]]);
    for (const target of noticeHighlight.targets) {
      const resolved = cellsForTarget(target);
      if (resolved.length > 0) {
        cells.push(...resolved);
      }
    }
    return cells;
  }

  function toggleDebugSense() {
    debugSense = !debugSense;
    exploreExtrasCache = {
      state: null,
      hoverKey: null,
      targetKey: null,
      selected: null,
      debugSense: null,
      extras: null,
    };
    if (
      !combatActive &&
      previewPlayback === null &&
      playback !== null &&
      pacer !== null &&
      latestState !== null &&
      renderer !== null
    ) {
      drawExploration(1);
    }
    notify();
  }

  function currentCampaign() {
    const campaign = lastStateMessage?.campaign;
    return campaign !== null && typeof campaign === "object" ? campaign : null;
  }

  function campaignSaveStatus() {
    if (
      phase === "debrief" &&
      debriefFields !== null &&
      debriefFields.save !== null &&
      typeof debriefFields.save === "object"
    ) {
      return debriefFields.save;
    }
    const save = lastStateMessage?.campaign?.save;
    if (save !== null && typeof save === "object") {
      return save;
    }
    return { allowed: false, reason: null };
  }

  function extractDebriefFields(message) {
    if (message === null || typeof message !== "object") {
      return null;
    }
    const has = (key) => Object.prototype.hasOwnProperty.call(message, key);
    return {
      outcome: message.outcome ?? null,
      headline: typeof message.headline === "string" ? message.headline : null,
      text: typeof message.text === "string" ? message.text : null,
      silver: Number.isInteger(message.silver) ? message.silver : null,
      gold: Number.isInteger(message.gold) ? message.gold : null,
      modifiers: Array.isArray(message.modifiers) ? message.modifiers : null,
      voice: Array.isArray(message.voice) ? message.voice : null,
      fallen: Array.isArray(message.fallen) ? message.fallen : null,
      wounded: Array.isArray(message.wounded) ? message.wounded : null,
      heroes: Array.isArray(message.heroes) ? message.heroes : null,
      tp_gained: has("tp_gained") && Number.isInteger(message.tp_gained) ? message.tp_gained : null,
      reward_gold:
        has("reward_gold") && Number.isInteger(message.reward_gold) ? message.reward_gold : null,
      experience:
        has("experience") && message.experience !== null && typeof message.experience === "object"
          ? message.experience
          : null,
      karma_changes:
        has("karma_changes") && Array.isArray(message.karma_changes)
          ? message.karma_changes.filter(
              (entry) => typeof entry === "string" && entry !== "",
            )
          : null,
      save:
        has("save") && message.save !== null && typeof message.save === "object"
          ? message.save
          : null,
    };
  }

  function debriefHasCampaign(fields) {
    if (fields === null || typeof fields !== "object") {
      return false;
    }
    return (
      Array.isArray(fields.heroes) ||
      fields.tp_gained !== null ||
      fields.reward_gold !== null ||
      fields.experience !== null ||
      (Array.isArray(fields.karma_changes) && fields.karma_changes.length > 0) ||
      fields.save !== null
    );
  }

  function appendDebriefCampaign(panel, fields) {
    if (!debriefHasCampaign(fields)) {
      return;
    }
    const block = document.createElement("div");
    block.className = "mission-debrief-campaign";
    const addLine = (className, text) => {
      if (typeof text !== "string" || text === "") {
        return null;
      }
      const line = document.createElement("p");
      line.className = className;
      line.textContent = text;
      block.append(line);
      return line;
    };
    if (fields.tp_gained !== null) {
      addLine("mission-debrief-tp", `TP nyereség: ${fields.tp_gained}`);
    }
    if (Array.isArray(fields.heroes)) {
      for (const entry of fields.heroes) {
        if (entry === null || typeof entry !== "object") {
          continue;
        }
        const name =
          typeof entry.character_sheet?.name === "string" && entry.character_sheet.name !== ""
            ? entry.character_sheet.name
            : (typeof entry.id === "string" ? entry.id : "");
        if (Number.isInteger(entry.tp_gained)) {
          addLine(
            "mission-debrief-hero-tp",
            `${name}: +${entry.tp_gained} TP`,
          );
          for (const line of tpBreakdownLines(entry.tp_breakdown)) {
            addLine("mission-debrief-tp-breakdown", line);
          }
        }
        if (entry.can_level_up === true) {
          addLine(
            "mission-debrief-levelup",
            `${name}: Szintlépés`,
          );
        }
      }
    }
    if (fields.reward_gold !== null && fields.reward_gold !== 0) {
      addLine("mission-debrief-gold", `Arany jutalom: ${fields.reward_gold}`);
    }
    if (fields.experience !== null) {
      const line = addLine(
        "mission-debrief-experience",
        debriefExperienceText(fields.experience),
      );
      if (line !== null) {
        debriefExperienceLine = line;
      }
    }
    if (Array.isArray(fields.karma_changes) && fields.karma_changes.length > 0) {
      const totals = [];
      const karma = currentCampaign()?.karma;
      if (karma !== null && karma !== undefined && typeof karma === "object") {
        if (typeof karma.label === "string" && karma.label !== "") {
          totals.push(karma.label);
        } else if (typeof karma.order_label === "string" && Number.isInteger(karma.order_chaos)) {
          totals.push(`${karma.order_label} ${Math.abs(karma.order_chaos)}`);
        }
        if (
          (typeof karma.label !== "string" || karma.label === "") &&
          typeof karma.life_label === "string" &&
          Number.isInteger(karma.life_death)
        ) {
          totals.push(`${karma.life_label} ${Math.abs(karma.life_death)}`);
        }
      }
      const suffix = totals.length > 0 ? ` (összesen: ${totals.join(", ")})` : "";
      addLine(
        "mission-debrief-karma",
        `Jellemváltozás: ${fields.karma_changes.join(", ")}${suffix}`,
      );
    }
    if (fields.save !== null) {
      const saveText =
        fields.save.allowed === true
          ? "A mentés elérhető."
          : (typeof fields.save.reason === "string" ? fields.save.reason : "");
      const line = addLine("mission-debrief-save-status", saveText);
      debriefSaveStatusLine = line;
      debriefSaveDefaultText = saveText;
      if (line !== null && lastSaveError !== null) {
        line.textContent = lastSaveError;
      }
    }
    insertBeforeMissionBack(panel, block);
  }

  function handleKarmaShift(message) {
    if (pendingCombat !== null || explorationAttackPending()) {
      pendingKarmaShifts.push(message);
      return;
    }
    applyKarmaShift(message);
  }

  function handleLevelUpPreview(message) {
    levelUpPreview = message ?? null;
    sheetPanel?.setLevelUpPreview?.(message ?? null);
    notify();
  }

  function applyHeroSheet(heroId, sheet) {
    if (typeof heroId !== "string" || heroId === "" || sheet === null || typeof sheet !== "object") {
      return;
    }
    const replace = (fighter) =>
      fighter?.id === heroId ? { ...fighter, character_sheet: sheet } : fighter;
    if (latestState !== null && Array.isArray(latestState.fighters)) {
      latestState = { ...latestState, fighters: latestState.fighters.map(replace) };
    }
    if (Array.isArray(previewFighters)) {
      previewFighters = previewFighters.map(replace);
    }
    if (Array.isArray(combatRoster)) {
      combatRoster = combatRoster.map(replace);
    }
    if (debriefFields !== null && Array.isArray(debriefFields.heroes)) {
      debriefFields = {
        ...debriefFields,
        heroes: debriefFields.heroes.map((entry) =>
          entry?.id === heroId ? { ...entry, character_sheet: sheet } : entry,
        ),
      };
    }
  }

  function refreshHudFromState() {
    if (latestState === null || combatActive || phase === "debrief") {
      return;
    }
    const response = exploreResponse(latestState);
    hud = createHud(elements, response, playerSide, chooseHero, hudOptions);
    hud?.setSelected(selectedHero);
    lastHudIndex = -2;
    lastHudSignature = null;
    lastHudRequestKey = "";
    lastHudLogLength = -1;
  }

  function updateDebriefExperience(sheet) {
    if (
      phase !== "debrief" ||
      debriefFields === null ||
      debriefFields.experience === null ||
      typeof debriefFields.experience !== "object"
    ) {
      return;
    }
    const level = sheetHeader(sheet).level;
    if (!Number.isInteger(level)) {
      return;
    }
    debriefFields = {
      ...debriefFields,
      experience: { ...debriefFields.experience, level },
    };
    if (debriefExperienceLine !== null) {
      debriefExperienceLine.textContent = debriefExperienceText(debriefFields.experience);
    }
  }

  function handleLevelUpApplied(message) {
    levelUpPreview = null;
    sheetPanel?.setLevelUpPreview?.(null);
    applyHeroSheet(message?.hero_id, message?.sheet);
    sheetPanel?.completeLevelUp?.();
    updateDebriefExperience(message?.sheet);
    sheetSignature = null;
    updateCharacterSheet();
    refreshHudFromState();
    requestAutosave();
    notify();
  }

  function levelUpAllowed() {
    if (stopped) {
      return false;
    }
    if (phase === "debrief") {
      return true;
    }
    return answering();
  }

  function requestLevelUpPreview(heroId, selection) {
    if (!levelUpAllowed() || typeof heroId !== "string" || heroId === "") {
      return false;
    }
    if (selection === null || typeof selection !== "object") {
      return false;
    }
    session.levelUpPreview(heroId, selection);
    return true;
  }

  function requestLevelUpCommit(heroId, selection) {
    if (!levelUpAllowed() || typeof heroId !== "string" || heroId === "") {
      return false;
    }
    if (selection === null || typeof selection !== "object") {
      return false;
    }
    session.levelUpCommit(heroId, selection);
    return true;
  }

  function sendSave(slot) {
    if (stopped) {
      return false;
    }
    saveInFlight = true;
    pendingSaveSlot = slot;
    session.missionSave();
    return true;
  }

  function requestAutosave() {
    if (stopped) {
      return false;
    }
    if (phase === "debrief" && debriefFields?.outcome !== "victory") {
      return false;
    }
    if (campaignSaveStatus().allowed !== true) {
      return false;
    }
    if (saveInFlight) {
      queuedAutosave = true;
      return false;
    }
    return sendSave("autosave");
  }

  function requestSave(slot) {
    if (stopped) {
      return false;
    }
    const status = campaignSaveStatus();
    if (status.allowed !== true) {
      if (typeof status.reason === "string" && status.reason !== "") {
        toast = status.reason;
        notify();
      }
      return false;
    }
    if (saveInFlight) {
      return false;
    }
    const targetSlot = typeof slot === "string" && slot !== "" ? slot : "manual-1";
    return sendSave(targetSlot);
  }

  function maybeAutosaveScene(sceneId) {
    if (typeof sceneId !== "string" || sceneId === "") {
      return;
    }
    if (skipInitialAutosave) {
      skipInitialAutosave = false;
      autosaveScene = sceneId;
      return;
    }
    if (autosaveScene === sceneId) {
      return;
    }
    autosaveScene = sceneId;
    requestAutosave();
  }

  function handleSaveSnapshot(message) {
    const snapshot = message?.snapshot;
    if (snapshot === null || typeof snapshot !== "object") {
      return;
    }
    const slot = typeof pendingSaveSlot === "string" ? pendingSaveSlot : "autosave";
    pendingSaveSlot = null;
    saveInFlight = false;
    try {
      writeSave(joined && slot === "autosave" ? autosaveStorage : storage, slot, snapshot);
    } catch (error) {
      const detail =
        error instanceof Error && error.message !== ""
          ? error.message
          : "A mentés nem sikerült.";
      const sentence = /[.!?]$/.test(detail) ? detail : `${detail}.`;
      const failure = `A mentés nem sikerült: ${sentence} A korábbi mentésed megmaradt.`;
      lastSaveError = failure;
      saveBannerMessage = failure;
      if (debriefSaveStatusLine !== null) {
        debriefSaveStatusLine.textContent = failure;
      }
      toast = error instanceof Error && error.message !== "" ? error.message : "A mentés nem sikerült.";
      queuedAutosave = false;
      notify();
      return;
    }
    lastSaveError = null;
    if (debriefSaveStatusLine !== null) {
      debriefSaveStatusLine.textContent = debriefSaveDefaultText;
    }
    saveCount += 1;
    if (typeof snapshot.missionId === "string" && snapshot.missionId !== "") {
      missionMeta = { ...missionMeta, id: snapshot.missionId };
    }
    toast = "Állás elmentve.";
    if (queuedAutosave) {
      queuedAutosave = false;
      requestAutosave();
    }
    notify();
  }

  function handleMissionLoaded(message) {
    runes.reset();
    steppedClock.reset();
    const loadedPhase = joined
      ? "ready"
      : message?.phase === "debrief"
        ? "debrief"
        : "exploration";
    missionMeta = {
      id: typeof message?.mission === "string" && message.mission !== "" ? message.mission : missionMeta.id,
      title: typeof message?.title === "string" ? message.title : missionMeta.title,
      party: Array.isArray(message?.party) ? [...message.party] : missionMeta.party,
      scout: typeof message?.scout === "string" ? message.scout : missionMeta.scout,
      seed: Number.isInteger(message?.seed) ? message.seed : missionMeta.seed,
      phase: loadedPhase,
    };
    phase = loadedPhase;
    closeExitConfirm();
    closeHint();
    endDialogue();
    hidePanel("briefing");
    hidePanel("debrief");
    pendingApproach = null;
    debriefFields = null;
    levelUpPreview = null;
    skipInitialAutosave = true;
    autosaveScene = null;
    const lines =
      joined && Array.isArray(message?.log)
        ? message.log.filter((line) => typeof line === "string" && line !== "")
        : [];
    if (lines.length > 0) {
      missionLog.clear();
      missionLog.appendLines(lines);
    } else {
      missionLog.appendLine("Betöltött állás.");
    }
    notify();
  }

  function resetForLoad() {
    subtitle.hide();
    runes.reset();
    steppedClock.reset();
    resetCinematicHold();
    pendingApproach = null;
    pendingDialogue = null;
    pendingDebrief = null;
    pendingGuide = undefined;
    closeTargetMenu();
    closeCharacterSheet();
    hideAllPanels();
    freezeCombat();
    clearPendingCombat();
    pendingMissionState = null;
    pendingKarmaShifts.length = 0;
    attackPlaybackActive = false;
    latestState = null;
    lastStateMessage = null;
    previewFighters = [];
    previewPlayback = null;
    playback = null;
    pacer = null;
    exploreTimeline = null;
    allEvents = [];
    exploreLogSeen = 0;
    missionLog.clear();
    dialogueSubmitted = false;
    pendingEvents.length = 0;
    queuedExploreEvents.length = 0;
    pendingBarks.length = 0;
    exploreGate.clear();
    toast = null;
    debriefFields = null;
    debriefSaveStatusLine = null;
    debriefSaveDefaultText = "";
    levelUpPreview = null;
    pendingSaveSlot = null;
    saveInFlight = false;
    queuedAutosave = false;
    lastSaveError = null;
    saveBannerMessage = null;
    syncSaveBanner();
    autosaveScene = null;
    skipInitialAutosave = true;
    phase = "starting";
    missionMeta = {
      id: missionId,
      title: missionMeta.title,
      party: Array.isArray(party) ? [...party] : [],
      scout,
      seed,
      phase: "starting",
    };
  }

  function startLoad(snapshot) {
    if (stopped) {
      return false;
    }
    if (snapshot === null || typeof snapshot !== "object" || Array.isArray(snapshot)) {
      handleInvalid({ reason: "A mentés sérült vagy hiányos." });
      return false;
    }
    if (!started) {
      pendingLoad = snapshot;
      start();
      return true;
    }
    resetForLoad();
    session.missionLoad(snapshot);
    return true;
  }

  function stateExtras() {
    return {
      campaign: currentCampaign(),
      campaignSave: campaignSaveStatus(),
      debrief: debriefFields,
      levelUpPreview,
      levelUp: levelUpPreview,
      saveCount,
      saveError: saveBannerMessage,
      sceneName: sceneName || previewName,
      mission: {
        id: missionMeta.id,
        title: missionMeta.title,
        party: [...missionMeta.party],
        scout: missionMeta.scout,
        seed: missionMeta.seed,
        phase,
      },
      interrupt: localChoiceSerial,
    };
  }

  function syncSaveBanner() {
    if (saveBannerMessage === null) {
      if (saveBannerNode !== null) {
        saveBannerNode.remove?.();
        if (typeof saveBannerNode.remove !== "function") {
          sceneScreen.removeChild?.(saveBannerNode);
        }
        saveBannerNode = null;
        saveBannerTextNode = null;
      }
      return;
    }
    if (saveBannerNode === null) {
      const node = document.createElement("div");
      node.className = "save-error-banner";
      node.setAttribute("role", "alert");
      const text = document.createElement("span");
      text.className = "save-error-text";
      const dismiss = document.createElement("button");
      dismiss.type = "button";
      dismiss.className = "save-error-dismiss";
      dismiss.textContent = "Bezár";
      dismiss.addEventListener("click", () => {
        saveBannerMessage = null;
        syncSaveBanner();
        notify();
      });
      node.append(text, dismiss);
      sceneScreen.append(node);
      saveBannerNode = node;
      saveBannerTextNode = text;
    }
    if (saveBannerTextNode !== null) {
      saveBannerTextNode.textContent = saveBannerMessage;
    }
    saveBannerNode.hidden = false;
  }

  function notify() {
    syncSaveBanner();
    onUpdate();
  }

  const services = createServiceController({
    isOpen: () => panels.service !== null,
    present: (panel) => presentPanel("service", panel),
    hide: () => hidePanel("service"),
    requestId: () => latestState?.request_id,
    decide: (id, intent) => session.exploreDecide(id, intent),
  });

  function presentPanel(name, panel) {
    hidePanel(name);
    panel.element.classList.add("mission-overlay");
    panels[name] = panel;
    sceneScreen.append(panel.element);
    if (elements.missionAbort !== null) {
      elements.missionAbort.hidden = false;
    }
    setModalOpen(name, true);
  }

  function hidePanel(name) {
    const panel = panels[name];
    if (panel === null) {
      if (name === "power") {
        powerSignature = null;
      }
      setModalOpen(name, false);
      return;
    }
    if (typeof panel.dispose === "function") {
      panel.dispose();
    }
    panel.element.hidden = true;
    panel.element.remove();
    panels[name] = null;
    if (name === "power") {
      powerSignature = null;
    }
    setModalOpen(name, false);
  }

  function closeHint() {
    phaseBeforeHint = null;
    hidePanel("hint");
  }

  function dismissHint() {
    pendingHint = null;
    if (panels.hint === null) {
      phaseBeforeHint = null;
      return false;
    }
    hidePanel("hint");
    if (phase === "hint") {
      phase =
        phaseBeforeHint === "combat" && !combatActive
          ? "exploration"
          : (phaseBeforeHint ?? phase);
    }
    phaseBeforeHint = null;
    if (pendingGuide !== undefined) {
      activeGuide = pendingGuide;
      pendingGuide = undefined;
    }
    return true;
  }

  function hideAllPanels() {
    hidePanel("briefing");
    hidePanel("dialogue");
    hidePanel("debrief");
    hidePanel("hint");
    hidePanel("inventory");
    hidePanel("power");
    phaseBeforeHint = null;
    activeGuide = null;
    pendingGuide = undefined;
  }

  function endDialogue() {
    const active = panels.dialogue !== null;
    hidePanel("dialogue");
    sceneScreen.classList.remove("is-dialogue");
    dialogueSpeakerId = null;
    dialogueSubmitted = false;
    if (active) {
      voice.stop();
      renderer?.clearFocus({ durationMs: 450 });
    }
  }

  function updateDialogueAnchor() {
    const panel = panels.dialogue;
    if (panel === null || typeof panel.setAnchor !== "function") {
      return;
    }
    const point =
      dialogueSpeakerId === null || renderer === null
        ? null
        : renderer.screenPointOf(dialogueSpeakerId);
    panel.setAnchor(point);
  }

  function handleCombatFow(fow) {
    if (
      fow !== null &&
      fow !== undefined &&
      Array.isArray(fow.seen_cells) &&
      Array.isArray(fow.visible_cells)
    ) {
      combatFow = fow;
    }
  }

  function combatBusy() {
    return interactive !== null && interactive.state().playing === true;
  }

  function combatAwaitingDecision() {
    if (interactive === null) {
      return false;
    }
    const ui = interactive.state();
    return ui.request !== null && ui.request !== undefined && ui.ended === null;
  }

  function flushDeferredExploreState() {
    while (exploreGate.hasPending()) {
      if (
        cinematicHoldCount > 0 ||
        pendingCombat !== null ||
        explorationAttackPending() ||
        combatBusy() ||
        combatAwaitingDecision()
      ) {
        return;
      }
      const message = exploreGate.take();
      if (message === null) {
        return;
      }
      applyExploreStateMessage(message);
    }
  }

  function showBark(message) {
    missionLog.appendLine(message.text);
    bark.show(message.text);
  }

  function flushHeldBarksToLog() {
    if (pendingBarks.length === 0) {
      return;
    }
    for (const message of pendingBarks.splice(0)) {
      missionLog.appendLine(message.text);
    }
  }

  function syncHudLog() {
    if (hud === null || lastHudState === null || missionLog.length === lastHudLogLength) {
      return;
    }
    hud.update(lastHudState, null, missionLog);
    lastHudLogLength = missionLog.length;
  }

  function flushPendingBarks() {
    if (
      pendingBarks.length === 0 ||
      pendingCombat !== null ||
      combatBusy() ||
      combatAwaitingDecision() ||
      explorationAttackPending()
    ) {
      return;
    }
    const items = pendingBarks.splice(0);
    for (const message of items) {
      showBark(message);
    }
  }

  function showMoney() {
    if (elements.missionMoney === null) {
      return;
    }
    elements.missionMoney.textContent = `Ezüst: ${money.silver}, arany: ${money.gold}`;
    elements.missionMoney.hidden = false;
    if (elements.missionInventory !== null) {
      elements.missionInventory.hidden = false;
    }
  }

  function explorationStateForInventory() {
    if (combatActive || phase !== "exploration" || latestState === null) {
      return null;
    }
    return latestState;
  }

  function inventoryCurrentView() {
    return inventoryView(lastStateMessage, explorationStateForInventory());
  }

  function updateInventory() {
    if (panels.inventory !== null) {
      panels.inventory.update(inventoryCurrentView());
    }
  }

  function drinkPotion(actor, tier) {
    if (!answering() || exitConfirm !== null) {
      return false;
    }
    pendingApproach = null;
    const hero = explorePotions(latestState).find((row) => row.id === actor);
    const entry = hero?.tiers.find((row) => row.tier === tier);
    if (entry === undefined || !entry.enabled) {
      toast = entry?.reason ?? "Most nem ihatsz gyógyitalt.";
      notify();
      return false;
    }
    toast = null;
    session.exploreDrink(latestState.request_id, actor, tier);
    notify();
    return true;
  }

  function toggleInventory() {
    if (panels.inventory !== null) {
      hidePanel("inventory");
      return;
    }
    if (activeGuide !== null) {
      session.guideEvent("inventory_open");
    }
    presentPanel(
      "inventory",
      createInventoryPanel(
        inventoryCurrentView(),
        () => hidePanel("inventory"),
        (actor, tier) => choosePotion(tier, actor),
      ),
    );
  }

  function favoritesStorage() {
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  }

  function currentPowerActor() {
    if (combatActive && interactive !== null) {
      return interactive.state()?.request?.actor ?? null;
    }
    return typeof selectedHero === "string" && selectedHero !== "" ? selectedHero : null;
  }

  function normalizeHazards(list) {
    if (!Array.isArray(list)) {
      return [];
    }
    return list
      .filter((hazard) => hazard !== null && typeof hazard === "object")
      .map((hazard) => ({
        id: typeof hazard.id === "string" ? hazard.id : "",
        cells: Array.isArray(hazard.cells)
          ? hazard.cells
              .filter((cell) => Array.isArray(cell) && cell.length === 2)
              .map((cell) => [cell[0], cell[1]])
          : [],
        rounds_left: Number.isInteger(hazard.rounds_left) ? hazard.rounds_left : 0,
        element: typeof hazard.element === "string" ? hazard.element : "none",
        ...(typeof hazard.name === "string" && hazard.name !== ""
          ? { name: hazard.name }
          : {}),
        ...(typeof hazard.damage === "string" && hazard.damage !== ""
          ? { damage: hazard.damage }
          : {}),
        ...(Number.isInteger(hazard.dice) ? { dice: hazard.dice } : {}),
      }));
  }

  function applyExploreHazardEvent(event) {
    const data = event?.data !== null && typeof event?.data === "object" ? event.data : {};
    if (event?.type === "hazard_start") {
      const entry = normalizeHazards([data])[0];
      if (entry !== undefined && entry.id !== "") {
        exploreHazards = [
          ...exploreHazards.filter((hazard) => hazard.id !== entry.id),
          entry,
        ];
      }
    } else if (event?.type === "hazard_end" && typeof data.id === "string") {
      exploreHazards = exploreHazards.filter((hazard) => hazard.id !== data.id);
    }
  }

  function copyPowerLive(powers) {
    if (powers === null || powers === undefined || typeof powers !== "object") {
      return null;
    }
    return {
      pools: Array.isArray(powers.pools)
        ? powers.pools.map((pool) => (pool !== null && typeof pool === "object" ? { ...pool } : pool))
        : [],
      schools: Array.isArray(powers.schools)
        ? powers.schools.map((school) =>
            school !== null && typeof school === "object" ? { ...school } : school,
          )
        : [],
      active: Array.isArray(powers.active)
        ? powers.active.map((entry) =>
            entry !== null && typeof entry === "object" ? { ...entry } : entry,
          )
        : [],
      pending:
        powers.pending !== null &&
        powers.pending !== undefined &&
        typeof powers.pending === "object"
          ? { ...powers.pending }
          : null,
    };
  }

  function powerLiveBase(actor) {
    if (combatActive && interactive !== null) {
      const request = interactive.state()?.request ?? null;
      if (request !== null && request.actor === actor) {
        const requestPowers = copyPowerLive(request.powers);
        if (requestPowers !== null) {
          return requestPowers;
        }
        const sheet = interactive.sheetFor(actor) ?? request.character_sheet ?? null;
        const sheetPowers = copyPowerLive(sheet?.powers);
        if (sheetPowers !== null) {
          return sheetPowers;
        }
      }
    }
    const fighter =
      (latestState?.fighters ?? []).find((entry) => entry?.id === actor) ?? null;
    const fighterPowers = copyPowerLive(fighter?.character_sheet?.powers);
    if (fighterPowers !== null) {
      return fighterPowers;
    }
    const rosterSheet = combatRoster.find((entry) => entry?.id === actor)?.character_sheet ?? null;
    return copyPowerLive(rosterSheet?.powers) ?? { pools: [], schools: [], active: [], pending: null };
  }

  function applyPowerEventOverride(event) {
    if (event === null || typeof event !== "object") {
      return;
    }
    if (
      event.type !== "power_use" &&
      event.type !== "meditate" &&
      event.type !== "pray" &&
      event.type !== "gather_fire" &&
      event.type !== "cast_start" &&
      event.type !== "cast_broken" &&
      event.type !== "psi_shield"
    ) {
      return;
    }
    const actor = typeof event.actor === "string" && event.actor !== "" ? event.actor : null;
    if (actor === null) {
      return;
    }
    const data = event.data !== null && typeof event.data === "object" ? event.data : {};
    const live = powerEventOverrides.get(actor) ?? powerLiveBase(actor);
    if (event.type === "cast_start") {
      if (typeof data.power === "string" && data.power !== "") {
        live.pending = {
          id: data.power,
          name:
            typeof data.name === "string" && data.name !== "" ? data.name : data.power,
        };
      }
      powerEventOverrides.set(actor, live);
      return;
    }
    if (event.type === "cast_broken") {
      live.pending = null;
      powerEventOverrides.set(actor, live);
      return;
    }
    if (data.pools !== null && typeof data.pools === "object" && !Array.isArray(data.pools)) {
      for (const pool of live.pools) {
        if (
          pool !== null &&
          typeof pool === "object" &&
          typeof pool.id === "string" &&
          Number.isInteger(data.pools[pool.id])
        ) {
          pool.current = data.pools[pool.id];
        }
      }
    }
    const poolId = typeof data.pool === "string" && data.pool !== "" ? data.pool : null;
    if (poolId !== null && Number.isInteger(data.points_after)) {
      const pool = live.pools.find((entry) => entry !== null && entry?.id === poolId);
      if (pool !== undefined) {
        pool.current = data.points_after;
      }
    }
    if (event.type === "meditate" || event.type === "pray") {
      powerEventOverrides.set(actor, live);
      return;
    }
    if (event.type === "psi_shield") {
      const psi = live.pools.find((entry) => entry !== null && entry?.id === "psi");
      if (psi !== undefined && Number.isInteger(data.points)) {
        psi.current = data.points;
      }
      powerEventOverrides.set(actor, live);
      return;
    }
    if (event.type === "gather_fire") {
      const psi = live.pools.find((entry) => entry !== null && entry?.id === "psi");
      if (psi !== undefined && Number.isInteger(data.psi_after)) {
        psi.current = data.psi_after;
      }
      const mana = live.pools.find((entry) => entry !== null && entry?.id === "mana");
      if (mana !== undefined && Number.isInteger(data.points_after)) {
        mana.current = data.points_after;
      }
      powerEventOverrides.set(actor, live);
      return;
    }
    const id = typeof data.power === "string" && data.power !== "" ? data.power : null;
    if (id === null) {
      powerEventOverrides.set(actor, live);
      return;
    }
    if (data.active === true) {
      const index = live.active.findIndex((entry) => entry !== null && entry?.id === id);
      const existing = index >= 0 ? live.active[index] : null;
      const entry = activePowerEntry(id, data, existing);
      if (typeof data.detail === "string") {
        entry.detail = data.detail;
      }
      if (index >= 0) {
        live.active[index] = { ...existing, ...entry };
      } else {
        live.active = [...live.active, entry];
      }
      if (live.pending !== null && live.pending.id === id) {
        live.pending = null;
      }
    } else if (data.active === false) {
      live.active = live.active.filter((entry) => entry?.id !== id);
      if (live.pending !== null && live.pending.id === id) {
        live.pending = null;
      }
    }
    powerEventOverrides.set(actor, live);
  }

  function powerPanelView() {
    if (combatActive && interactive !== null) {
      const request = interactive.state()?.request ?? null;
      if (request === null || typeof request !== "object") {
        return null;
      }
      const sheet = interactive.sheetFor(request.actor) ?? request.character_sheet ?? null;
      const full = sheet?.powers ?? null;
      const optionsPowers = Array.isArray(request.options?.powers) ? request.options.powers : [];
      if (
        !powerUser({ character_sheet: sheet }) &&
        (request.powers === null || request.powers === undefined) &&
        optionsPowers.length === 0
      ) {
        return null;
      }
      const live = mergePowerState(
        request.powers ?? null,
        powerEventOverrides.get(request.actor) ?? null,
      );
      const favorites = loadFavorites(favoritesStorage(), request.actor);
      return powerPanelModel(full, optionsPowers, favorites, live);
    }
    if (!answering()) {
      return null;
    }
    const fighter = selectedExplorationActor();
    if (fighter === null) {
      return null;
    }
    const rawOptions = latestState?.options?.[selectedHero] ?? null;
    const options =
      rawOptions !== null && typeof rawOptions === "object" ? rawOptions : {};
    const optionsPowers = Array.isArray(options.powers) ? options.powers : [];
    if (!powerUser(fighter) && optionsPowers.length === 0) {
      return null;
    }
    const full = fighter.character_sheet?.powers ?? null;
    const override = powerEventOverrides.get(selectedHero) ?? null;
    const favorites = loadFavorites(favoritesStorage(), selectedHero);
    const meditate = Object.prototype.hasOwnProperty.call(options, "meditate")
      ? options.meditate
      : undefined;
    const pray = Object.prototype.hasOwnProperty.call(options, "pray")
      ? options.pray
      : undefined;
    const gatherFire = Object.prototype.hasOwnProperty.call(options, "gather_fire")
      ? options.gather_fire
      : undefined;
    return powerPanelModel(full, optionsPowers, favorites, override, meditate, pray, gatherFire);
  }

  function updatePowerPanel() {
    const panel = panels.power;
    if (panel === null) {
      return;
    }
    const view = powerPanelView();
    if (view === null) {
      hidePanel("power");
      return;
    }
    const signature = JSON.stringify(view);
    if (signature === powerSignature) {
      return;
    }
    panel.update(view);
    powerSignature = signature;
  }

  function openPowerPanel() {
    const view = powerPanelView();
    if (view === null) {
      return;
    }
    if (panels.power !== null) {
      updatePowerPanel();
      return;
    }
    const panel = createPowerPanel(view, {
      onClose: () => closePower(),
      onUse: (powerId, intensity) => choosePower(powerId, intensity),
      onMeditate: () => chooseMeditate(),
      onPray: () => choosePray(),
      onGatherFire: () => chooseGatherFire(),
      onToggleFavorite: (powerId) => togglePowerFavorite(powerId),
    });
    presentPanel("power", panel);
    powerSignature = JSON.stringify(view);
  }

  function closePower() {
    hidePanel("power");
  }

  function togglePower() {
    if (panels.power !== null) {
      closePower();
      return;
    }
    openPowerPanel();
  }

  function isPowerPanelOpen() {
    return panels.power !== null;
  }

  function togglePowerFavorite(powerId) {
    const actor = currentPowerActor();
    if (typeof actor !== "string" || actor === "") {
      return;
    }
    toggleFavorite(favoritesStorage(), actor, powerId);
    powerSignature = null;
    updatePowerPanel();
    notify();
  }

  function fighterAtCellList(fighters, cell) {
    for (const fighter of Array.isArray(fighters) ? fighters : []) {
      if (fighter === null || typeof fighter !== "object" || fighter.alive === false) {
        continue;
      }
      const position = fighter.position;
      if (
        Array.isArray(position) &&
        position.length === 2 &&
        Math.round(position[0]) === cell[0] &&
        Math.round(position[1]) === cell[1]
      ) {
        return fighter;
      }
    }
    return null;
  }

  function fighterAtCellAny(live, cell) {
    return fighterAtCellList(live?.fighters ?? [], cell);
  }

  function explorationCastContext() {
    const live = currentLiveState() ?? latestState;
    const actor = selectedExplorationActor();
    return {
      fighters: live?.fighters ?? [],
      playerSide: HERO_SIDE,
      actorId: selectedHero,
      actorName: actor?.name ?? selectedHero,
    };
  }

  function exploreCastState() {
    if (exploreCast === null) {
      return null;
    }
    const option = exploreCast.option;
    let hint = exploreCast.hint;
    if (exploreCast.step === "attribute") {
      hint = hint ?? "Válassz tulajdonságot.";
    } else if (exploreCast.step === "target") {
      hint =
        hint ??
        (option.target.startsWith("ally") || option.target === "self_or_ally_touch"
          ? "Válassz szövetségest."
          : "Válassz célpontot.");
    } else if (exploreCast.step === "cell") {
      hint = hint ?? "Válassz mezőt.";
    }
    return {
      step: exploreCast.step,
      power: option.power,
      name: option.name,
      intensity: exploreCast.intensity,
      attribute: exploreCast.attribute,
      attributes: option.attributes.map((entry) => ({ ...entry })),
      target: option.target,
      targets: option.targets.map((entry) => ({ ...entry })),
      allowedCells: castAllowedCells(exploreCast).map((entry) => [entry[0], entry[1]]),
      cells: castAllowedCells(exploreCast).map((entry) => [entry[0], entry[1]]),
      hover: Array.isArray(exploreCast.hover)
        ? [exploreCast.hover[0], exploreCast.hover[1]]
        : null,
      areaCells: exploreCast.areaCells.map((entry) => [entry[0], entry[1]]),
      affected: exploreCast.affected.map((entry) => ({ ...entry })),
      affectedIds: [...exploreCast.affectedIds],
      harmful: exploreCast.harmful === true,
      hitChance: exploreCast.hitChance,
      overhitChance: exploreCast.overhitChance ?? null,
      resistChance: exploreCast.resistChance,
      needsConfirm: exploreCast.needsConfirm === true,
      confirming: exploreCast.confirming === true,
      reason: exploreCast.reason ?? null,
      hint,
      targetMarkers: castTargetMarkers(exploreCast),
    };
  }

  function completeExploreCast(flow) {
    clearCastPreviewTimer();
    if (typeof flow.reason === "string" && flow.reason !== "") {
      toast = flow.reason;
      notify();
      return false;
    }
    exploreCast = null;
    const sent = sendIntent(exploreCastIntent(selectedHero, flow));
    updatePowerPanel();
    notify();
    return sent;
  }

  function choosePower(powerId, intensity = null, attribute = null) {
    if (typeof powerId !== "string" || powerId === "") {
      return false;
    }
    if (combatActive && interactive !== null) {
      const sent = interactive.choosePower(powerId, intensity, attribute);
      if (sent) {
        closePower();
      }
      updatePowerPanel();
      return sent;
    }
    if (!answering() || typeof selectedHero !== "string") {
      return false;
    }
    const options = latestState?.options?.[selectedHero] ?? null;
    const list = Array.isArray(options?.powers) ? options.powers : [];
    const option =
      list.find((entry) => entry?.power === powerId || entry?.id === powerId) ?? null;
    if (option === null) {
      toast = "Ez a képesség most nem használható.";
      notify();
      return false;
    }
    if (option.enabled !== true) {
      toast = option.reason ?? "Ez a képesség most nem használható.";
      notify();
      return false;
    }
    const maxIntensity =
      Number.isInteger(option.max_intensity) && option.max_intensity > 0
        ? option.max_intensity
        : 1;
    if (intensity !== null && (!Number.isInteger(intensity) || intensity < 1)) {
      toast = "Ez a képesség most nem használható.";
      notify();
      return false;
    }
    const chosenIntensity = Number.isInteger(intensity)
      ? Math.min(intensity, maxIntensity)
      : null;
    let flow = castFlow(option);
    if (chosenIntensity !== null) {
      flow = castSetIntensity(flow, chosenIntensity);
    }
    if (flow.step === "intensity") {
      flow = castAdvance(flow, chosenIntensity ?? undefined);
    }
    const beforeAttribute = flow.intensity;
    if (typeof attribute === "string" && attribute !== "" && flow.step === "attribute") {
      const attributeOption =
        flow.option.attributes.find((entry) => entry.id === attribute) ?? null;
      if (attributeOption === null || attributeOption.enabled !== true) {
        toast = attributeOption?.reason ?? option.reason ?? "Ez a képesség most nem használható.";
        notify();
        return false;
      }
      flow = castChooseAttribute(flow, attribute);
    }
    const beforeTarget = flow.intensity;
    flow = castAutoChooseTarget(flow, selectedHero);
    const targetLowered = flow.intensity < beforeTarget;
    const nextIntensity = flow.intensity;
    const lowered = nextIntensity < beforeAttribute;
    const loweredText = targetLowered
      ? `A célpont miatt az erősség ${nextIntensity} lett.`
      : lowered
        ? `A tulajdonság miatt az erősség ${nextIntensity} lett.`
        : null;
    if (flow.step === "ready") {
      const sent = completeExploreCast(flow);
      if (loweredText !== null && sent) {
        toast = loweredText;
        notify();
      }
      if (sent) {
        closePower();
      }
      updatePowerPanel();
      return sent;
    }
    exploreCast = flow;
    hover = null;
    toast = loweredText;
    closePower();
    notify();
    return true;
  }

  function chooseCastAttribute(attributeId) {
    if (typeof attributeId !== "string" || attributeId === "") {
      return false;
    }
    if (combatActive && interactive !== null) {
      const sent = interactive.chooseCastAttribute(attributeId);
      if (sent) {
        closePower();
      }
      updatePowerPanel();
      return sent;
    }
    if (exploreCast === null || exploreCast.step !== "attribute" || !answering()) {
      return false;
    }
    const attribute = exploreCast.option.attributes.find((entry) => entry.id === attributeId) ?? null;
    if (attribute === null || attribute.enabled !== true) {
      toast = attribute?.reason ?? "Ez a tulajdonság most nem választható.";
      notify();
      return false;
    }
    const beforeIntensity = exploreCast.intensity;
    exploreCast = castChooseAttribute(exploreCast, attributeId);
    const beforeTarget = exploreCast.intensity;
    exploreCast = castAutoChooseTarget(exploreCast, selectedHero);
    const targetLowered = exploreCast.intensity < beforeTarget;
    const nextIntensity = exploreCast.intensity;
    const lowered = nextIntensity < beforeIntensity;
    const loweredText = targetLowered
      ? `A célpont miatt az erősség ${nextIntensity} lett.`
      : lowered
        ? `A tulajdonság miatt az erősség ${nextIntensity} lett.`
        : null;
    if (exploreCast.step === "ready") {
      const flow = exploreCast;
      exploreCast = null;
      const sent = completeExploreCast(flow);
      if (loweredText !== null && sent) {
        toast = loweredText;
        notify();
      }
      if (sent) {
        closePower();
      }
      return sent;
    }
    if (loweredText !== null) {
      toast = loweredText;
    }
    closePower();
    if (loweredText !== null || interactive === null) {
      notify();
    }
    return true;
  }

  function cancelCast() {
    if (combatActive && interactive !== null) {
      const cancelled = interactive.cancelCast();
      if (cancelled) {
        updatePowerPanel();
      }
      return cancelled;
    }
    if (exploreCast === null) {
      return false;
    }
    clearCastPreviewTimer();
    exploreCast = null;
    toast = null;
    hover = null;
    notify();
    return true;
  }

  function chooseMeditate() {
    if (combatActive) {
      return false;
    }
    if (!answering() || typeof selectedHero !== "string") {
      return false;
    }
    const options = latestState?.options?.[selectedHero] ?? null;
    if (
      options === null ||
      typeof options !== "object" ||
      !Object.prototype.hasOwnProperty.call(options, "meditate")
    ) {
      return false;
    }
    const reason = options.meditate;
    if (reason !== null && reason !== undefined) {
      toast = reason;
      notify();
      return false;
    }
    const sent = sendIntent(meditateIntent(selectedHero));
    updatePowerPanel();
    return sent;
  }

  function choosePray() {
    if (combatActive) {
      return false;
    }
    if (!answering() || typeof selectedHero !== "string") {
      return false;
    }
    const options = latestState?.options?.[selectedHero] ?? null;
    if (
      options === null ||
      typeof options !== "object" ||
      !Object.prototype.hasOwnProperty.call(options, "pray")
    ) {
      return false;
    }
    const reason = options.pray;
    if (reason !== null && reason !== undefined) {
      toast = reason;
      notify();
      return false;
    }
    const sent = sendIntent(prayIntent(selectedHero));
    updatePowerPanel();
    return sent;
  }

  function chooseGatherFire() {
    if (combatActive) {
      return false;
    }
    if (!answering() || typeof selectedHero !== "string") {
      return false;
    }
    const options = latestState?.options?.[selectedHero] ?? null;
    if (
      options === null ||
      typeof options !== "object" ||
      !Object.prototype.hasOwnProperty.call(options, "gather_fire")
    ) {
      return false;
    }
    const reason = options.gather_fire;
    if (reason !== null && reason !== undefined) {
      toast = reason;
      notify();
      return false;
    }
    const sent = sendIntent(gatherFireIntent(selectedHero));
    updatePowerPanel();
    return sent;
  }

  function hideChrome() {
    if (elements.initiative !== null && elements.initiative !== undefined) {
      elements.initiative.replaceChildren();
      elements.initiative.hidden = true;
    }
    if (elements.missionAbort !== null) {
      elements.missionAbort.hidden = true;
    }
    if (elements.missionMoney !== null) {
      elements.missionMoney.hidden = true;
    }
    if (elements.missionInventory !== null) {
      elements.missionInventory.hidden = true;
    }
    hidePanel("inventory");
    hidePanel("power");
  }

  function buildWorld(response, resetView = false) {
    const sceneId = response.scene.id;
    const keep = !resetView && renderer !== null && sceneId === currentSceneId;
    if (currentSceneId !== null && sceneId !== currentSceneId) {
      closeCharacterSheet();
      hidePanel("power");
    }
    savedCameraView = keep ? renderer.getCameraView() : null;
    cinematic.clear();
    renderer?.dispose();
    renderer = createRenderer(canvas, overlay, assets, response, {
      initialView: savedCameraView,
      onTap: clickAt,
      onRightClick: rightClickCell,
      playerSide,
    });
    currentSceneId = sceneId;
  }

  function closeExitConfirm() {
    if (exitConfirm === null) {
      return;
    }
    exitConfirm.remove();
    exitConfirm = null;
    setModalOpen("exit_confirm", false);
  }

  function showConfirmDialog({ titleText, questionText, confirmText, warningText = null, onConfirm }) {
    closeExitConfirm();
    const panel = document.createElement("section");
    panel.className = "mission-card mission-overlay exit-confirm";
    panel.setAttribute("role", "alertdialog");
    panel.setAttribute("aria-modal", "true");
    const title = document.createElement("h2");
    title.className = "mission-card-title";
    title.textContent = titleText;
    const question = document.createElement("p");
    question.className = "exit-confirm-question";
    question.textContent = questionText;
    const actions = document.createElement("div");
    actions.className = "exit-confirm-actions";
    const confirm = document.createElement("button");
    confirm.type = "button";
    confirm.textContent = confirmText;
    confirm.addEventListener("click", () => {
      closeExitConfirm();
      onConfirm();
    });
    const stay = document.createElement("button");
    stay.type = "button";
    stay.classList.add("exit-confirm-stay");
    stay.textContent = "Maradok";
    stay.addEventListener("click", closeExitConfirm);
    actions.append(confirm, stay);
    panel.append(title, question);
    if (typeof warningText === "string" && warningText !== "") {
      const warning = document.createElement("p");
      warning.className = "exit-confirm-left-behind";
      warning.textContent = warningText;
      panel.append(warning);
    }
    panel.append(actions);
    sceneScreen.append(panel);
    exitConfirm = panel;
    setModalOpen("exit_confirm", true);
  }

  function showExitConfirm(exit, intent) {
    const names = [];
    for (const fighter of latestState?.fighters ?? []) {
      if (fighter?.side !== HERO_SIDE) {
        continue;
      }
      if (typeof fighter.out_reason !== "string" || fighter.out_reason === "") {
        continue;
      }
      const name =
        typeof fighter.name === "string" && fighter.name !== "" ? fighter.name : fighter.id;
      if (typeof name === "string" && name !== "" && !names.includes(name)) {
        names.push(name);
      }
    }
    showConfirmDialog({
      titleText: "Elhagyod ezt a helyszínt?",
      questionText: `${exit.label ?? exit.id}?`,
      confirmText: "Igen, tovább",
      warningText:
        names.length > 0 ? `Itt marad, mert nem tud továbbmenni: ${names.join(", ")}.` : null,
      onConfirm: () => sendIntent(intent),
    });
  }

  function requestExit() {
    if (stopped) {
      return;
    }
    if (phase === "debrief") {
      leaveMission();
      return;
    }
    showConfirmDialog({
      titleText: "Elhagyod a küldetést?",
      questionText: "A küldetésben elért haladás elvész, és visszatérsz a küldetésválasztóba.",
      confirmText: "Igen, kilépek",
      onConfirm: () => leaveMission(),
    });
  }

  function requestAbort() {
    if (stopped || phase === "debrief") {
      return;
    }
    showConfirmDialog({
      titleText: "Feladod a küldetést?",
      questionText: "A küldetés itt véget ér, és a jutalom elvész. Az utolsó mentésed megmarad.",
      confirmText: "Igen, feladom",
      onConfirm: () => abort(),
    });
  }

  function explorationClockRunning() {
    return (
      !stopped &&
      !combatActive &&
      latestState !== null &&
      phase !== "debrief" &&
      phase !== "briefing" &&
      phase !== "starting"
    );
  }

  function modalOpen() {
    return openModals.size > 0;
  }

  function syncExplorePause() {
    const shouldPause = modalOpen() && explorationClockRunning();
    if (shouldPause === explorePauseSent) {
      return;
    }
    explorePauseSent = shouldPause;
    if (started && !stopped) {
      session.explorePause(shouldPause);
    }
  }

  function setModalOpen(name, open) {
    if (typeof name !== "string" || name === "") {
      return;
    }
    if (open) {
      pendingApproach = null;
      openModals.add(name);
    } else {
      openModals.delete(name);
    }
    syncExplorePause();
  }

  function answering() {
    return (
      !stopped &&
      pendingCombat === null &&
      !explorationAttackPending() &&
      !combatActive &&
      phase === "exploration" &&
      latestState !== null
    );
  }

  function sendIntent(intent) {
    if (exitConfirm !== null || !answering() || intent === null) {
      return false;
    }
    const door = doorLeadingAway(intent);
    if (door !== null) {
      showConfirmDialog({
        titleText: "Elhagyod ezt a helyszínt?",
        questionText: `${door.name}: ha kinyílik, a csapat azonnal továbbmegy.`,
        confirmText: "Igen, tovább",
        onConfirm: () => dispatchIntent(intent),
      });
      return false;
    }
    return dispatchIntent(intent);
  }

  function doorLeadingAway(intent) {
    if (!DOOR_OPENING_INTENTS.has(intent.type)) {
      return null;
    }
    const doors = latestState?.scene?.doors ?? [];
    return doors.find((door) => door.id === intent.target && door.leads_away === true) ?? null;
  }

  function dispatchIntent(intent) {
    if (!answering()) {
      return false;
    }
    pendingApproach = null;
    closeTargetMenu();
    toast = null;
    session.exploreDecide(latestState.request_id, intent);
    notify();
    return true;
  }

  function chooseHero(heroId) {
    if (latestState === null || pendingCombat !== null || explorationAttackPending()) {
      return;
    }
    const fighter = (latestState.fighters ?? []).find((entry) => entry?.id === heroId) ?? null;
    if (typeof fighter?.out_reason === "string" && fighter.out_reason !== "") {
      toast = fighter.out_reason;
      notify();
      return;
    }
    pendingApproach = null;
    const previousSelected = selectedHero;
    const next = selectHero(latestState, selectedHero, heroId);
    if (next === selectedHero) {
      return;
    }
    selectedHero = next;
    closeTargetMenu();
    clearCastPreviewTimer();
    exploreCast = null;
    if (activeGuide !== null && heroId !== previousSelected) {
      session.guideEvent("select_hero");
    }
    hud?.setSelected(selectedHero);
    updatePowerPanel();
    notify();
  }

  function chooseCombatCharacter(fighterId) {
    if (combatActive) {
      interactive?.chooseCharacter(fighterId);
    }
  }

  function returnToActor() {
    return combatActive && interactive !== null ? interactive.returnToActor() : false;
  }

  function sheetHeroes() {
    if (phase === "debrief" && debriefFields !== null && Array.isArray(debriefFields.heroes)) {
      return debriefFields.heroes
        .filter((entry) => entry?.character_sheet?.attributes)
        .map((entry) => ({
          id: entry.id,
          name: entry.character_sheet.name ?? entry.id,
          sheet: entry.character_sheet,
          fighterState: null,
        }));
    }
    if (combatActive && interactive !== null) {
      return interactive.characterSheets();
    }
    const fighters = Array.isArray(latestState?.fighters) ? latestState.fighters : [];
    return fighters
      .filter((fighter) => fighter?.character_sheet?.attributes)
      .map((fighter) => ({
        id: fighter.id,
        name: fighter.name,
        sheet: fighter.character_sheet,
        fighterState: { ...fighter, disabledMap: disabledMap(fighter) },
      }));
  }

  function sheetRef(value) {
    if (value === null || typeof value !== "object") {
      return String(value);
    }
    let id = sheetRefs.get(value);
    if (id === undefined) {
      sheetRefCounter += 1;
      id = sheetRefCounter;
      sheetRefs.set(value, id);
    }
    return String(id);
  }

  function sheetSignatureOf(heroes) {
    return heroes
      .map((hero) => {
        const fighter = hero.fighterState ?? {};
        return [
          hero.id,
          hero.name,
          sheetRef(hero.sheet),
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
          JSON.stringify(fighter.disabledMap ?? null),
          JSON.stringify(fighter.status_effects ?? null),
        ].join(":");
      })
      .join("|");
  }

  function characterSheetView(heroId = null) {
    const heroes = sheetHeroes();
    const requested = typeof heroId === "string" ? heroId : (sheetHeroId ?? selectedHero);
    const selectedId = heroes.some((hero) => hero.id === requested)
      ? requested
      : (heroes[0]?.id ?? null);
    return { heroes, selectedId };
  }

  function sheetPortraitIcon(hero) {
    const roster = combatActive ? combatRoster : (latestState?.fighters ?? []);
    const fighter = roster.find((entry) => entry.id === hero?.id) ?? hero?.fighterState ?? null;
    return fighter === null ? null : portraitIcons.iconFor(fighter);
  }

  function releaseCharacterSheet() {
    sheetSignature = null;
    setModalOpen("sheet", false);
  }

  function ensureSheetPanel() {
    if (sheetPanel !== null) {
      return sheetPanel;
    }
    sheetPanel = createCharacterSheetPanel({
      container: sceneScreen,
      onClose: () => releaseCharacterSheet(),
      onSelectHero: (heroId) => {
        sheetHeroId = heroId;
      },
      portraitIcon: (hero) => sheetPortraitIcon(hero),
      weaponIcon: (weapon) => weaponIcons.iconFor(weapon),
      onLevelUpPreview: (heroId, selection) => requestLevelUpPreview(heroId, selection),
      onLevelUpCommit: (heroId, selection) => requestLevelUpCommit(heroId, selection),
    });
    return sheetPanel;
  }

  function openCharacterSheet(heroId = null) {
    if (typeof heroId === "string") {
      sheetHeroId = heroId;
    }
    const view = characterSheetView(heroId);
    sheetHeroId = view.selectedId;
    const panel = ensureSheetPanel();
    panel.open(view);
    sheetSignature = sheetSignatureOf(view.heroes);
    setModalOpen("sheet", true);
  }

  function closeCharacterSheet() {
    if (sheetPanel !== null && sheetPanel.isOpen()) {
      sheetPanel.close();
      return;
    }
    releaseCharacterSheet();
  }

  function toggleCharacterSheet(heroId = null) {
    if (sheetPanel !== null && sheetPanel.isOpen()) {
      closeCharacterSheet();
      return;
    }
    openCharacterSheet(heroId);
  }

  function isCharacterSheetOpen() {
    return sheetPanel?.isOpen() === true;
  }

  function updateCharacterSheet() {
    if (sheetPanel === null || !sheetPanel.isOpen()) {
      return;
    }
    const view = characterSheetView();
    const signature = sheetSignatureOf(view.heroes);
    if (signature === sheetSignature) {
      return;
    }
    sheetPanel.update(view);
    sheetSignature = signature;
  }

  function finishCombatLog() {
    if (combatPlayback === null) {
      return;
    }
    const fightState = combatPlayback.state();
    combatLogSeen = revealCombatLog(missionLog, combatPlayback, combatLogSeen, {
      fighters: combatRoster,
      hidden: hiddenFightersFor(fightState),
    });
    combatPlayback = null;
  }

  function explorationFighterNames() {
    const names = new Map();
    const source = latestState?.fighters ?? liveFighters();
    for (const fighter of source ?? []) {
      if (typeof fighter?.id === "string" && fighter.id !== "") {
        names.set(fighter.id, fighter.name ?? fighter.id);
      }
    }
    return names;
  }

  function revealExplorationEvents(events, start, end) {
    let names = null;
    const revealed = [];
    for (let index = start; index < end && index < events.length; index += 1) {
      const event = events[index];
      if (event !== null && typeof event === "object") {
        revealed.push(event);
      }
      if (EXPLORATION_CARD_TYPES.has(event?.type)) {
        names ??= explorationFighterNames();
        onRollCard(event, names, ROLL_CARD_MS);
      }
      if (event?.type === "conversation_line") {
        names ??= explorationFighterNames();
        subtitle.show(event, names);
      }
    }
    const source = latestState?.fighters ?? liveFighters() ?? [];
    appendExploreLogEvents(missionLog, revealed, source, new Set(), latestState?.scene ?? null);
  }

  function revealExplorationPlayback() {
    if (playback === null || cinematicHoldCount > 0) {
      return;
    }
    const applied = playback.state().log.length;
    if (applied <= exploreLogSeen) {
      return;
    }
    const end = Math.min(applied, allEvents.length);
    revealExplorationEvents(allEvents, exploreLogSeen, end);
    exploreLogSeen = end;
  }

  function exploreDescriptorForBeat(beat, live) {
    if (beat.kind === "attack") {
      return attackCinematic({ attack: beat.attack ?? null, fighters: live });
    }
    if (beat.kind === "damage") {
      return damageCinematic({
        attack: beat.attack ?? null,
        location: beat.location ?? null,
        damage: beat.damage ?? null,
        fighters: live,
      });
    }
    if (beat.kind === "feint_bonus") {
      return feintDamage({
        attack: beat.attack ?? null,
        feint: beat.feint ?? null,
        fighters: live,
      });
    }
    if (beat.kind === "initiative") {
      return initiativeCinematic({
        initiative: beat.initiative ?? null,
        fighters: live,
        hidden: new Set(),
      });
    }
    if (beat.kind === "power") {
      return powerCinematic(beat.power ?? null, live);
    }
    if (beat.kind === "power_resist") {
      return powerResistCinematic(beat.resist ?? null, live);
    }
    return cinematicFor(beat.kind, {
      fighters: live,
      wear: beat.wear ?? null,
      check: beat.check ?? null,
      changes: beat.changes ?? null,
      status: beat.status ?? null,
    });
  }

  function resetCinematicHold() {
    cinematicHoldCount = 0;
    cinematicHoldGeneration += 1;
    holdStartedAt = null;
    pendingCombat = null;
  }

  function holdWhile(result) {
    if (
      result === null ||
      result === undefined ||
      typeof result.then !== "function"
    ) {
      return result;
    }
    const generation = cinematicHoldGeneration;
    cinematicHoldCount += 1;
    if (cinematicHoldCount === 1) {
      holdStartedAt = clockNow();
      session.exploreHold(true);
    }
    const release = () => {
      if (stopped || generation !== cinematicHoldGeneration) {
        return;
      }
      cinematicHoldCount = Math.max(0, cinematicHoldCount - 1);
      if (cinematicHoldCount === 0) {
        if (holdStartedAt !== null) {
          if (clockOffset !== null) {
            clockOffset -= Math.max(0, clockNow() - holdStartedAt);
          }
          holdStartedAt = null;
        }
        session.exploreHold(false);
        revealHeldResults();
      }
    };
    result.then(release, release);
    return result;
  }

  function revealHeldResults() {
    if (combatActive) {
      return;
    }
    revealExplorationPlayback();
    flushDeferredExploreState();
    if (pendingCombat === null && !explorationAttackPending()) {
      applyPendingMissionState();
    }
    notify();
  }

  function exploreBeat(beat) {
    if (beat.type === "camera_release") {
      cinematic?.releaseCamera?.(renderer);
      return null;
    }
    if (beat.type === "cinematic") {
      if (cinematic === null || combatActive || stopped || renderer === null) {
        return null;
      }
      const check = beat.check ?? null;
      const checkKind = beat.kind === "skill_check" || beat.kind === "endurance_check";
      if (check !== null && typeof check === "object" && checkKind && playedExploreChecks.has(check)) {
        return null;
      }
      if (checkKind && isCertainCheck(check)) {
        return null;
      }
      const descriptor = exploreDescriptorForBeat(beat, liveFighters());
      if (descriptor === null) {
        return null;
      }
      if (
        !cinematicDetailAllowed(beat.kind, {
          mode: getCinematicDetail(),
          notable: descriptor.notable === true,
        })
      ) {
        return null;
      }
      if (check !== null && typeof check === "object" && checkKind) {
        playedExploreChecks.add(check);
      }
      return holdWhile(
        cinematic.play(descriptor, {
          scene3d: renderer,
          holdCamera: beatHoldsCamera(beat),
        }),
      );
    }
    return null;
  }

  function playExploreCheckCinematic(kind, event) {
    if (
      cinematic === null ||
      combatActive ||
      stopped ||
      renderer === null ||
      event === null ||
      typeof event !== "object" ||
      isCertainCheck(event) ||
      playedExploreChecks.has(event)
    ) {
      return null;
    }
    if (!cinematicDetailAllowed(kind, { mode: getCinematicDetail() })) {
      return null;
    }
    playedExploreChecks.add(event);
    return holdWhile(
      cinematic.play(
        cinematicFor(kind, { check: event, fighters: liveFighters() }),
        { scene3d: renderer, holdCamera: false },
      ),
    );
  }

  function playExplorePowerMeditateCinematic(event) {
    if (
      cinematic === null ||
      combatActive ||
      stopped ||
      renderer === null ||
      event === null ||
      typeof event !== "object"
    ) {
      return null;
    }
    if (!cinematicDetailAllowed("power", { mode: getCinematicDetail() })) {
      return null;
    }
    return holdWhile(
      cinematic.play(powerCinematic(event, liveFighters()), {
        scene3d: renderer,
        holdCamera: false,
      }),
    );
  }

  function buildExploration(message, resumeIndex = -1) {
    siegeUi.clear();
    cinematic.clear();
    renderer?.setTimeScale?.(1);
    const response = exploreResponse(message);
    runes.enter(response.fighters ?? [], currentSceneId !== response.scene?.id);
    buildWorld(response);
    syncMissionLog(missionLog, response.fighters ?? [], new Set(), response.scene ?? null);
    hud = createHud(elements, response, playerSide, chooseHero, hudOptions);
    const pending = pendingEvents.length;
    const firstPending = allEvents.length - pending;
    const clampedResume = Math.max(-1, Math.min(resumeIndex, allEvents.length - 1));
    const base = clampedResume >= 0 ? clampedResume : firstPending - 1;
    playback = createPlayback({
      scene: response.scene,
      fighters: response.fighters,
      events: allEvents,
    });
    playback.seek(base);
    exploreTimeline = createTimeline();
    exploreTimeline.add(allEvents);
    pacer = createPacer({
      playback,
      durationOf: explorationEventDuration,
      beats: exploreTimeline,
      onBeat: exploreBeat,
    });
    playing = allEvents
      .slice(base + 1)
      .some((event) => explorationEventDuration(event) > 0);
    attackPlaybackActive = allEvents
      .slice(base + 1)
      .some((event) => event?.type === "attack" || event?.type === "power_attack");
    explorePaceFactor = 1;
    if (playing) {
      pacer.resetBefore(clockNow());
    } else if (base + 1 < allEvents.length) {
      while (playback.step()) {}
    }
    revealExplorationPlayback();
    lastHudIndex = -2;
    lastHudSignature = null;
    lastHudRequestKey = "";
    lastHudLogLength = -1;
    noticeHighlight = null;
    sceneKey = sceneSignature(message.scene);
    fighterKey = fighterSignature(message.fighters);
    hud?.setSelected(selectedHero);
  }

  function buildCombat(scene, fighters, startedPlayback) {
    previewPlayback = null;
    runes.enterCombat(fighters);
    buildWorld({ scene, fighters });
    syncMissionLog(missionLog, fighters, new Set(), scene);
    hud = createHud(
      elements,
      { scene, fighters },
      playerSide,
      chooseCombatCharacter,
      hudOptions,
    );
    combatPlayback = startedPlayback;
    combatLogSeen = 0;
    lastHudIndex = -2;
    lastHudSignature = null;
    lastHudRequestKey = "";
    lastHudLogLength = -1;
    playing = false;
    sceneName = scene.name ?? "";
    setStatus(scene.name ?? "");
  }

  function activateCombat(pending) {
    pendingCombat = null;
    attackPlaybackActive = false;
    combatActive = true;
    phase = "combat";
    pendingApproach = null;
    syncExplorePause();
    closeTargetMenu();
    exploreGate.clear();
    previewPlayback = null;
    closeHint();
    endDialogue();
    subtitle.hide();
    hidePanel("briefing");
    hidePanel("debrief");
    hidePanel("power");
    powerEventOverrides.clear();
    clearCastPreviewTimer();
    exploreCast = null;
    exploreHazards = [];
    buildCombat(pending.scene, pending.fighters, pending.playback);
    pendingEvents.length = 0;
    renderer?.setTimeScale?.(1);
    interactive?.restart(clockNow());
    updateInventory();
    notify();
  }

  function handleBriefing(message) {
    phase = "briefing";
    combatActive = false;
    closeExitConfirm();
    endDialogue();
    closeHint();
    hidePanel("debrief");
    const panel = createBriefingPanel(message, () => {
      voice.stop();
      hidePanel("briefing");
      phase = "exploration";
      setStatus("");
      session.briefingAccept();
      notify();
    });
    presentPanel("briefing", panel);
    signalSceneReady();
    voice.play(message?.voice);
    notify();
  }

  function handleGuide(message) {
    if ((combatActive && combatBusy()) || panels.hint !== null) {
      pendingGuide = message.guide ?? null;
      return;
    }
    activeGuide = message.guide ?? null;
    notify();
  }

  function handleHint(message) {
    if (combatActive && (combatBusy() || combatAwaitingDecision())) {
      pendingHint = message;
      return;
    }
    if (activeGuide !== null) {
      pendingGuide = activeGuide;
      activeGuide = null;
    }
    if (phase !== "hint") {
      phaseBeforeHint =
        phase === "briefing" || phase === "dialogue" || phase === "debrief"
          ? "exploration"
          : phase;
    }
    phase = "hint";
    closeExitConfirm();
    endDialogue();
    hidePanel("briefing");
    hidePanel("debrief");
    hidePanel("hint");
    const panel = createHintPanel(message, () => {
      if (stopped || panels.hint !== panel) {
        return;
      }
      hidePanel("hint");
      phase =
        phaseBeforeHint === "combat" && !combatActive
          ? "exploration"
          : (phaseBeforeHint ?? phase);
      phaseBeforeHint = null;
      if (pendingGuide !== undefined) {
        activeGuide = pendingGuide;
        pendingGuide = undefined;
      }
      session.hintAck(message.request_id);
      notify();
    });
    presentPanel("hint", panel);
    panel.focus();
    signalSceneReady();
    notify();
  }

  function handleState(message) {
    if (pendingCombat !== null || explorationAttackPending() || cinematicHoldCount > 0) {
      pendingMissionState = message;
      return;
    }
    applyStateMessage(message);
  }

  function snapExploration() {
    if (playback !== null) {
      playback.seek(allEvents.length - 1);
      revealExplorationPlayback();
    }
    playing = false;
    attackPlaybackActive = false;
    explorePaceFactor = 1;
    pendingEvents.length = 0;
    exploreTimeline = null;
    cinematic.clear();
    renderer?.setTimeScale?.(1);
  }

  function flushQueuedExploreEvents() {
    if (queuedExploreEvents.length === 0) {
      return;
    }
    const events = alignedExploreEvents(queuedExploreEvents.splice(0), currentLiveState());
    allEvents = [...allEvents, ...events];
    pendingEvents.push(...events);
  }

  function applyExploreStateMessage(message) {
    if (combatActive && (combatBusy() || combatAwaitingDecision())) {
      exploreGate.offer(message, true);
      return;
    }
    const previousDisplay = steppedClock.now(latestState);
    const previousSceneId = latestState?.scene?.id ?? null;
    const merged = mergeExploreState(latestState, message, selectedHero);
    const state = merged.state;
    powerEventOverrides.clear();
    const wasCombat = combatActive;
    const wasDialogue = phase === "dialogue" || panels.dialogue !== null;
    const sameRequest = merged.repeated && !wasCombat;
    const previousSelected = selectedHero;
    const previousIndex = playback === null ? -1 : playback.state().index;
    let resumeIndex = !wasCombat && previousIndex >= 0 ? previousIndex : -1;
    if (wasCombat) {
      finishCombatLog();
    }
    if (!sameRequest) {
      combatActive = false;
      combatFow = null;
      combatRoster = [];
      phase = "exploration";
      toast = null;
      closeExitConfirm();
      closeHint();
      endDialogue();
    } else if (wasDialogue && dialogueSubmitted) {
      phase = "exploration";
      endDialogue();
    }
    if (!sameRequest || wasCombat || wasDialogue) {
      powerEventOverrides.clear();
    }
    exploreHazards = Array.isArray(state.hazards) ? normalizeHazards(state.hazards) : [];
    latestState = state;
    steppedClock.sync(state, previousDisplay, previousSceneId, wasCombat);
    previewPlayback = null;
    previewName = "";
    previewFighters = Array.isArray(state.fighters) ? state.fighters : [];
    selectedHero = merged.selected;
    const heroChanged = selectedHero !== previousSelected;
    if (wasCombat || wasDialogue || heroChanged) {
      closeTargetMenu();
      clearCastPreviewTimer();
      exploreCast = null;
    } else {
      if (targetMenuOpen && typeof targetMenuTarget === "string") {
        const plan =
          targetMenuCell === null
            ? null
            : exploreClick(latestState, selectedHero, targetMenuCell, moveMode, activeGuide);
        const actions =
          plan?.choice !== null &&
          plan?.choice !== undefined &&
          plan.target?.id === targetMenuTarget
            ? plan.choice.actions
            : targetActions(latestState, targetMenuTarget, selectedHero, activeGuide);
        if (actions.length === 0) {
          const target =
            targetMenuCell === null
              ? null
              : targetAt(latestState, targetMenuCell, selectedHero);
          const reason = target?.reason ?? "Ez a célpont most nem választható.";
          closeTargetMenu();
          toast = reason;
        } else {
          onOpenTargetMenu(actions, targetMenuScreenPos);
        }
      }
      if (exploreCast !== null) {
        const power = exploreCast.option.power;
        const list = latestState?.options?.[selectedHero]?.powers ?? null;
        const option = Array.isArray(list)
          ? (list.find((entry) => entry?.power === power || entry?.id === power) ?? null)
          : null;
        if (option === null || option.enabled !== true) {
          const reason = option?.reason ?? "Ez a képesség most nem használható.";
          clearCastPreviewTimer();
          exploreCast = null;
          toast = reason;
        } else {
          const refreshed = castRefresh(exploreCast, option);
          if (refreshed === null) {
            clearCastPreviewTimer();
            exploreCast = null;
            toast = option.reason ?? "Ez a képesség most nem használható.";
          } else {
            exploreCast = refreshed;
            clearCastPreviewTimer();
            scheduleExploreCastPreview();
          }
        }
      }
    }
    if (!sameRequest) {
      const previousEvents = allEvents;
      const progress = applyExploreState(
        { sceneId: currentSceneId, replayEvents: allEvents, log: missionLog },
        { wasCombat, sceneId: state.scene.id },
      );
      allEvents = progress.replayEvents;
      missionLog = progress.log;
      if (progress.resetReplay) {
        revealExplorationEvents(previousEvents, exploreLogSeen, previousEvents.length);
        exploreLogSeen = 0;
      }
      if (progress.resetReplay || wasDialogue) {
        snapExploration();
        resumeIndex = -1;
      }
      flushQueuedExploreEvents();
    }
    hidePanel("briefing");
    hidePanel("debrief");
    services.sync(state.service ?? null);
    const nextScene = sceneSignature(state.scene);
    const nextFighters = fighterSignature(state.fighters);
    if (
      renderer === null ||
      playback === null ||
      wasCombat ||
      nextScene !== sceneKey ||
      nextFighters !== fighterKey
    ) {
      buildExploration(state, resumeIndex);
    } else {
      renderer.updateScene(state.scene);
    }
    pendingEvents.length = 0;
    currentSceneId = state.scene.id;
    sceneName = state.scene.name ?? "";
    hud?.setSelected(selectedHero);
    setStatus(state.scene.name ?? "");
    syncExplorePause();
    showMoney();
    updateInventory();
    if (elements.missionAbort !== null) {
      elements.missionAbort.hidden = false;
    }
    if (wasCombat) {
      flushPendingBarks();
    }
    updatePowerPanel();
    maybeAutosaveScene(state.scene.id);
    syncExplorePause();
    finishPendingApproach();
    notify();
  }

  function handleExploreState(message) {
    if (
      pendingCombat !== null ||
      explorationAttackPending() ||
      rosterChangesUnderDice(message) ||
      (combatActive && (combatBusy() || combatAwaitingDecision()))
    ) {
      exploreGate.offer(message, true);
      return;
    }
    const immediate = exploreGate.offer(message, false);
    if (immediate !== null) {
      applyExploreStateMessage(immediate);
    }
  }

  function rosterChangesUnderDice(message) {
    return (
      cinematicHoldCount > 0 &&
      !combatActive &&
      renderer !== null &&
      Array.isArray(message.fighters) &&
      fighterSignature(message.fighters) !== fighterKey
    );
  }

  function rebaseExplorationPlayback() {
    if (playback === null || latestState === null || explorationAttackPending()) {
      return;
    }
    while (playback.step()) {}
    revealExplorationPlayback();
    pendingEvents.length = 0;
    playing = false;
    playback.rebaseFighters(currentLiveState().fighters ?? []);
  }

  function handleExploreEvents(message) {
    let events = Array.isArray(message.events) ? message.events : [];
    if (events.length === 0) {
      return;
    }
    if (combatActive) {
      queuedExploreEvents.push(...events);
      return;
    }
    events = alignedExploreEvents(events, currentLiveState());
    runes.apply(events);
    if (events.some((event) => event?.type === "attack" || event?.type === "power_attack")) {
      rebaseExplorationPlayback();
      attackPlaybackActive = true;
    }
    allEvents = [...allEvents, ...events];
    const hasForceOpenCheck = events.some(
      (event) => event?.type === "attribute_check" && event?.data?.reason === "force_open",
    );
    for (const event of events) {
      if (event?.type === "skill_check") {
        playExploreCheckCinematic("skill_check", event);
      } else if (event?.type === "attribute_check") {
        playExploreCheckCinematic("endurance_check", event);
      } else if (event?.type === "force_open" && !hasForceOpenCheck) {
        playExploreCheckCinematic("endurance_check", event);
      } else if (
        event?.type === "power_use" ||
        event?.type === "meditate" ||
        event?.type === "pray" ||
        event?.type === "gather_fire" ||
        event?.type === "cast_start" ||
        event?.type === "cast_broken" ||
        event?.type === "psi_shield"
      ) {
        applyPowerEventOverride(event);
        if (event?.type === "meditate" || event?.type === "pray") {
          playExplorePowerMeditateCinematic(event);
        }
      } else if (
        event?.type === "hazard_start" ||
        event?.type === "hazard_end"
      ) {
        applyExploreHazardEvent(event);
      } else if (event?.type === "notice") {
        rememberNotice(event);
      } else if (event?.type === "search") {
        if (typeof event.text === "string" && event.text !== "") {
          toast = event.text;
        }
      }
    }
    updatePowerPanel();
    onEvents?.(events, latestState?.fighters ?? []);
    const timed = events.some((event) => explorationEventDuration(event) > 0);
    const deferred = timed || playing;
    if (playback === null) {
      if (deferred) {
        pendingEvents.push(...events);
      } else {
        revealExplorationEvents(events, 0, events.length);
        exploreLogSeen = allEvents.length;
      }
      return;
    }
    playback.append(events);
    exploreTimeline?.add(events);
    if (deferred) {
      pendingEvents.push(...events);
    }
    if (timed && !playing) {
      playing = true;
      explorePaceFactor = 1;
      if (renderer?.getTimeScale?.() !== 1) {
        renderer?.setTimeScale?.(1);
      }
      pacer.resetBefore(clockNow());
    } else if (!deferred) {
      while (playback.step()) {}
    }
    revealExplorationPlayback();
    notify();
  }

  function handleBark(message) {
    if (combatActive || pendingCombat !== null || explorationAttackPending()) {
      pendingBarks.push(message);
      return;
    }
    showBark(message);
  }

  function handleSceneView(message) {
    if (combatBusy()) {
      pendingSceneView = message;
      return;
    }
    subtitle.hide();
    clearPendingCombat();
    pendingMissionState = null;
    pendingKarmaShifts.length = 0;
    attackPlaybackActive = false;
    pendingApproach = null;
    phase = "scene_view";
    combatActive = false;
    combatFow = null;
    combatRoster = [];
    closeTargetMenu();
    exploreGate.clear();
    queuedExploreEvents.length = 0;
    toast = null;
    latestState = null;
    clockOffset = null;
    hover = null;
    playing = false;
    playback = null;
    pacer = null;
    exploreTimeline = null;
    cinematic.clear();
    renderer?.setTimeScale?.(1);
    allEvents = [];
    exploreLogSeen = 0;
    pendingEvents.length = 0;
    closeExitConfirm();
    closeHint();
    endDialogue();
    const response = exploreResponse(message);
    sceneViewSeen = Array.isArray(message.seen) ? message.seen : null;
    previewFighters = response.fighters;
    buildWorld(response);
    hud = createHud(elements, response, playerSide, null, hudOptions);
    previewPlayback = createPlayback({
      scene: response.scene,
      fighters: response.fighters,
      events: [],
    });
    previewName = message.scene.name ?? "";
    sceneName = message.scene.name ?? "";
    lastHudIndex = -2;
    lastHudSignature = null;
    lastHudRequestKey = "";
    lastHudLogLength = -1;
    hidePanel("briefing");
    hidePanel("debrief");
    hidePanel("power");
    services.close();
    powerEventOverrides.clear();
    setStatus(message.scene.name ?? "");
    drainDeferredMessages();
    notify();
  }

  function handleDialogue(message) {
    if (combatBusy() || pendingCombat !== null || explorationAttackPending()) {
      pendingDialogue = message;
      return;
    }
    flushHeldBarksToLog();
    syncHudLog();
    phase = "dialogue";
    clearCastPreviewTimer();
    exploreCast = null;
    closeTargetMenu();
    closeExitConfirm();
    hidePanel("briefing");
    hidePanel("debrief");
    services.close();
    closeHint();
    endDialogue();
    subtitle.hide();
    const cast = dialogueParticipants(
      liveFighters(),
      message?.speaker,
      playerSide,
      message?.speaker_name,
    );
    dialogueSpeakerId = cast.npc?.id ?? (cast.isHeroSpeaker ? (cast.hero?.id ?? null) : null);
    const heroName = cast.hero?.name ?? "Hős";
    const panel = createDialoguePanel(
      message,
      { heroName, isHeroSpeaker: cast.isHeroSpeaker, guardMs: dialogueGuardMs },
      (choice) => {
        if (dialogueSubmitted) {
          return;
        }
        dialogueSubmitted = true;
        voice.stop();
        session.dialogueChoose(choice);
        notify();
      },
    );
    panels.dialogue = panel;
    sceneScreen.append(panel.element);
    sceneScreen.classList.add("is-dialogue");
    pendingApproach = null;
    setModalOpen("dialogue", true);
    signalSceneReady();
    voice.play(message?.voice);
    if (elements.missionAbort !== null) {
      elements.missionAbort.hidden = false;
    }
    if (renderer !== null && cast.cells.length > 0) {
      renderer.focusOnCells(cast.cells, { durationMs: 650 });
    }
    updateDialogueAnchor();
    notify();
  }

  function showDebrief(view) {
    phase = "debrief";
    subtitle.hide();
    pendingApproach = null;
    closeTargetMenu();
    previewPlayback = null;
    closeCharacterSheet();
    closeExitConfirm();
    endDialogue();
    closeHint();
    hidePanel("briefing");
    hidePanel("debrief");
    hidePanel("inventory");
    hidePanel("power");
    services.close();
    powerEventOverrides.clear();
    debriefExperienceLine = null;
    debriefSaveStatusLine = null;
    debriefSaveDefaultText = "";
    if (elements.missionInventory !== null) {
      elements.missionInventory.hidden = true;
    }
    const panel = createDebriefPanel(view, leaveMission);
    if (debriefHasCampaign(debriefFields)) {
      appendDebriefCampaign(panel.element, debriefFields);
    }
    presentPanel("debrief", panel);
    if (elements.missionAbort !== null) {
      elements.missionAbort.hidden = true;
    }
    signalSceneReady();
    voice.play(view.voice);
  }

  function leaveMission() {
    clearPendingCombat();
    onExit();
  }

  function freezeCombat() {
    clearPendingCombat();
    pendingMissionState = null;
    pendingKarmaShifts.length = 0;
    pendingBarks.length = 0;
    attackPlaybackActive = false;
    previewPlayback = null;
    exploreGate.clear();
    queuedExploreEvents.length = 0;
    cinematic.clear();
    combatNoticeLogged = false;
    if (combatActive) {
      interactive?.flush();
      finishCombatLog();
    }
    combatActive = false;
    playing = false;
    playback = null;
    pacer = null;
  }

  function handleDebrief(message) {
    activeGuide = null;
    pendingGuide = undefined;
    if (combatBusy() || pendingCombat !== null || explorationAttackPending()) {
      pendingDebrief = message;
      return;
    }
    flushHeldBarksToLog();
    syncHudLog();
    freezeCombat();
    debriefFields = extractDebriefFields(message);
    const moneyMessage =
      message !== null && typeof message === "object" ? { ...message, reward_gold: 0 } : message;
    const view = debriefView(moneyMessage);
    if (view.outcome === "abandoned" && view.voice.length === 0) {
      view.voice = [ABORT_VOICE];
    }
    money = { silver: view.silver, gold: view.gold };
    showMoney();
    showDebrief(view);
    if (message?.save?.allowed === true) {
      requestAutosave();
    }
    notify();
  }

  function handleDisconnect() {
    if (stopped) {
      return;
    }
    stop();
    onDisconnect("A szerverkapcsolat megszakadt, a küldetés félbeszakadt.");
  }

  function handleInvalid(message) {
    const reason = typeof message?.reason === "string" ? message.reason : "";
    if (saveInFlight || pendingSaveSlot !== null) {
      saveInFlight = false;
      pendingSaveSlot = null;
      queuedAutosave = false;
      toast = reason;
      notify();
      return;
    }
    if (combatActive || pendingCombat !== null) {
      return;
    }
    if (phase === "starting") {
      onInvalidStart(reason);
      return;
    }
    toast = reason;
    notify();
  }

  function handleServerError(message) {
    if (stopped) {
      return;
    }
    const reason =
      typeof message?.reason === "string" && message.reason !== ""
        ? message.reason
        : "Váratlan hiba történt. A legutóbbi mentésedtől folytathatod.";
    if (phase === "starting") {
      onInvalidStart(reason);
      return;
    }
    saveInFlight = false;
    pendingSaveSlot = null;
    queuedAutosave = false;
    dialogueSubmitted = false;
    clearPendingCombat();
    if (cinematicHoldCount > 0) {
      cinematicHoldCount = 0;
      cinematicHoldGeneration += 1;
      holdStartedAt = null;
      session.exploreHold(false);
    }
    toast = reason;
    saveBannerMessage = reason;
    notify();
  }

  function handleError(error) {
    if (stopped || error?.serverError === true) {
      return;
    }
    const reason = error?.message ?? "";
    if (phase === "starting") {
      onInvalidStart(reason);
      return;
    }
    toast = reason;
    notify();
  }

  function handleCombatFighters(added) {
    if (!Array.isArray(added) || added.length === 0) {
      return;
    }
    const seen = new Set(combatRoster.map((fighter) => fighter?.id));
    const novel = added.filter(
      (fighter) =>
        fighter !== null &&
        typeof fighter === "object" &&
        typeof fighter.id === "string" &&
        !seen.has(fighter.id),
    );
    if (novel.length === 0) {
      return;
    }
    combatRoster = [...combatRoster, ...novel];
    syncMissionLog(missionLog, combatRoster);
    renderer?.addFighters?.(novel);
    hud?.addFighters?.(novel);
  }

  function handleCombatStarted({
    scene,
    fighters,
    playback: startedPlayback,
    fow = null,
    goals = [],
    waves = [],
  }) {
    combatGoals = Array.isArray(goals) ? goals : [];
    combatWaves = Array.isArray(waves) ? waves : [];
    siegeUi.clear();
    previewPlayback = null;
    if (combatActive) {
      finishCombatLog();
    }
    flushPendingBarks();
    combatRoster = Array.isArray(fighters) ? fighters : [];
    combatFow = fow;
    sensedTracker.clear();
    combatNoticeLogged = false;
    exploreGate.clear();
    queuedExploreEvents.length = 0;
    powerEventOverrides.clear();
    snapExploration();
    activateCombat({ scene, fighters, playback: startedPlayback });
  }

  function localChoiceInFlight() {
    if (interactive === null) {
      return false;
    }
    const ui = interactive.state();
    return ui?.answered === true || ui?.localReply === true;
  }

  function handleCombatPowerEvents(message) {
    const events = Array.isArray(message?.events) ? message.events : [];
    if (events.length > 0 && !localChoiceInFlight()) {
      const hintClosed = dismissHint();
      if (combatActive) {
        localChoiceSerial += 1;
        closeTargetMenu();
        closeExitConfirm();
        hidePanel("power");
      }
      if (combatActive || hintClosed) {
        notify();
      }
    }
    let changed = false;
    for (const event of events) {
      if (
        event?.type === "power_use" ||
        event?.type === "meditate" ||
        event?.type === "pray" ||
        event?.type === "gather_fire" ||
        event?.type === "cast_start" ||
        event?.type === "cast_broken" ||
        event?.type === "psi_shield"
      ) {
        applyPowerEventOverride(event);
        changed = true;
      }
    }
    if (changed) {
      updatePowerPanel();
    }
  }

  function handleCombatPowerRequest(message) {
    if (!localChoiceInFlight()) {
      const hintClosed = dismissHint();
      if (combatActive) {
        localChoiceSerial += 1;
        closeTargetMenu();
        closeExitConfirm();
        hidePanel("power");
      }
      if (combatActive || hintClosed) {
        notify();
      }
    }
    if (typeof message?.actor === "string") {
      powerEventOverrides.delete(message.actor);
    }
    updatePowerPanel();
  }

  function cellCandidatesAt(point) {
    if (renderer === null) {
      return [];
    }
    if (typeof renderer.cellsAt === "function") {
      const candidates = renderer.cellsAt(point);
      if (!Array.isArray(candidates)) {
        return [];
      }
      return candidates.filter(
        (cell) => Array.isArray(cell) && cell.length === 2,
      );
    }
    const cell = renderer.cellAt(point);
    return Array.isArray(cell) && cell.length === 2 ? [cell] : [];
  }

  function combatCanActOnEnemy(state, enemyId) {
    const request = state?.request;
    if (request === null || request === undefined) {
      return false;
    }
    const options = request.options ?? {};
    for (const key of ["melee", "ranged", "charge", "aim"]) {
      const entries = options[key];
      if (
        Array.isArray(entries) &&
        entries.some((entry) => entry?.target === enemyId && entry.legal === true)
      ) {
        return true;
      }
    }
    const powers = Array.isArray(options.powers) ? options.powers : [];
    for (const power of powers) {
      if (power?.enabled !== true) {
        continue;
      }
      const targets = Array.isArray(power.targets) ? power.targets : [];
      if (targets.some((entry) => entry?.id === enemyId && entry.enabled === true)) {
        return true;
      }
    }
    const castTargets = Array.isArray(state?.cast?.targets) ? state.cast.targets : [];
    return castTargets.some((entry) => entry?.id === enemyId && entry.enabled === true);
  }

  function exploreCanActOnEnemy(live, selected, enemyId) {
    if (typeof selected !== "string") {
      return false;
    }
    const source = live?.options?.[selected];
    if (source === null || typeof source !== "object") {
      return false;
    }
    const attack = source.attack;
    if (attack !== null && typeof attack === "object" && Object.hasOwn(attack, enemyId)) {
      const raw = attack[enemyId];
      const reason = raw !== null && typeof raw === "object" ? (raw.reason ?? null) : raw;
      if (reason === null || reason === undefined || reason === "") {
        return true;
      }
    }
    return targetActions(live, enemyId, selected, activeGuide).some(
      (action) => action.enabled === true,
    );
  }

  function enemyAtCell(fighters, cell) {
    for (const fighter of Array.isArray(fighters) ? fighters : []) {
      if (fighter === null || typeof fighter !== "object") {
        continue;
      }
      if (
        fighter.side !== "ellenfel" ||
        fighter.alive === false ||
        fighter.conscious === false
      ) {
        continue;
      }
      const position = fighter.position;
      if (
        Array.isArray(position) &&
        position.length === 2 &&
        Math.round(position[0]) === cell[0] &&
        Math.round(position[1]) === cell[1]
      ) {
        return fighter;
      }
    }
    return null;
  }

  function preferredCellAt(point) {
    const cells = cellCandidatesAt(point);
    if (cells.length === 0) {
      return null;
    }
    if (combatActive && interactive !== null) {
      const combat = interactive.state();
      const fighters = liveFighters();
      const cast = combat?.cast ?? null;
      if (cast !== null && cast.step === "target") {
        const enabledIds = new Set(
          (Array.isArray(cast.targets) ? cast.targets : [])
            .filter((entry) => entry?.enabled === true)
            .map((entry) => entry.id),
        );
        for (const cell of cells) {
          const fighter = fighterAtCellList(fighters, cell);
          if (fighter !== null && enabledIds.has(fighter.id)) {
            return [cell[0], cell[1]];
          }
        }
      }
      for (const cell of cells) {
        const enemy = enemyAtCell(fighters, cell);
        if (enemy !== null && combatCanActOnEnemy(combat, enemy.id)) {
          return [cell[0], cell[1]];
        }
      }
      return cells[0];
    }
    const live = currentLiveState() ?? latestState;
    if (live === null) {
      return cells[0];
    }
    if (exploreCast !== null && exploreCast.step === "target") {
      const enabledIds = new Set(
        exploreCast.option.targets
          .filter((entry) => entry.enabled === true)
          .map((entry) => entry.id),
      );
      for (const cell of cells) {
        const fighter = fighterAtCellList(live.fighters, cell);
        if (fighter !== null && enabledIds.has(fighter.id)) {
          return [cell[0], cell[1]];
        }
      }
    }
    for (const cell of cells) {
      const enemy = enemyAtCell(live.fighters, cell);
      if (enemy !== null && exploreCanActOnEnemy(live, selectedHero, enemy.id)) {
        return [cell[0], cell[1]];
      }
    }
    return cells[0];
  }

  function pointerPoint(point) {
    const x = Number.isFinite(point?.x) ? point.x : point?.clientX;
    const y = Number.isFinite(point?.y) ? point.y : point?.clientY;
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  }

  function pointerContext(point) {
    const pointer = pointerPoint(point);
    if (pointer === null || renderer === null) {
      return null;
    }
    return {
      pointer,
      targetScreenOf: (id) =>
        typeof renderer.screenPointOf === "function" ? renderer.screenPointOf(id, 0) : null,
      bodyScreenOf: (id) =>
        typeof renderer.bodyScreenPoint === "function" ? renderer.bodyScreenPoint(id) : null,
      screenOf: (cell) =>
        typeof renderer.cellScreenPoint === "function" ? renderer.cellScreenPoint(cell) : null,
    };
  }

  function hoverAt(point) {
    if (renderer === null || previewPlayback !== null || exitConfirm !== null) {
      hover = null;
      return;
    }
    const cell = preferredCellAt(point);
    if (combatActive) {
      interactive?.hoverCell(cell, pointerContext(point));
      return;
    }
    hover = Array.isArray(cell) && cell.length === 2 ? [cell[0], cell[1]] : null;
    if (exploreCast !== null && answering()) {
      if (exploreCast.step === "cell") {
        exploreCast = castHover(exploreCast, hover, explorationCastContext());
        scheduleExploreCastPreview();
        return;
      }
      if (exploreCast.step === "target") {
        if (hover === null) {
          exploreCast = { ...exploreCast, hover: null, hoverTarget: null, hint: null };
          clearCastPreviewTimer();
          return;
        }
        const target = fighterAtCellAny(currentLiveState() ?? latestState, hover);
        if (target === null) {
          exploreCast = castHoverTarget(exploreCast, null, null);
          exploreCast = { ...exploreCast, hover, hint: null };
          clearCastPreviewTimer();
          return;
        }
        const entry =
          exploreCast.option.targets.find((candidate) => candidate.id === target.id) ?? null;
        const hint =
          entry === null
            ? null
            : entry.enabled === true
              ? (target.name ?? target.id)
              : (entry.reason ?? target.name ?? target.id);
        exploreCast = castHoverTarget(exploreCast, target.id, hint);
        exploreCast = { ...exploreCast, hover };
        scheduleExploreCastPreview();
      }
    }
  }

  function clickAt(point, event = null) {
    if (renderer === null || previewPlayback !== null || modalOpen() || exitConfirm !== null) {
      return;
    }
    clickCell(preferredCellAt(point), event, point);
  }

  function clickCell(cell, event = null, point = null) {
    if (modalOpen() || exitConfirm !== null) {
      return;
    }
    if (skipExplorationPlayback()) {
      return;
    }
    if (combatActive) {
      interactive?.clickCell(cell, {
        ...(pointerContext(point) ?? {}),
        touch: event?.pointerType === "touch",
      });
      return;
    }
    if (exitConfirm !== null || !answering() || !Array.isArray(cell) || cell.length !== 2) {
      return;
    }
    pendingApproach = null;
    const live = currentLiveState();
    if (exploreCast !== null) {
      if (exploreCast.step === "target") {
        const target = fighterAtCellAny(live, cell);
        if (target === null) {
          toast = "Válassz célpontot a kijelöltek közül.";
          notify();
          return;
        }
        const entry =
          exploreCast.option.targets.find((candidate) => candidate.id === target.id) ?? null;
        if (entry === null) {
          toast = "Válassz célpontot a kijelöltek közül.";
          notify();
          return;
        }
        if (entry.enabled !== true) {
          toast = entry.reason ?? "Ez a célpont most nem választható.";
          notify();
          return;
        }
        if (exploreCast.hoverTarget !== target.id) {
          exploreCast = castHoverTarget(exploreCast, target.id, target.name ?? target.id);
          exploreCast = { ...exploreCast, hover: [cell[0], cell[1]] };
        }
        const lowers =
          Number.isInteger(entry.max_intensity) &&
          entry.max_intensity >= 1 &&
          entry.max_intensity < exploreCast.intensity;
        const raises =
          Number.isInteger(entry.min_intensity) && entry.min_intensity > exploreCast.intensity;
        if (!lowers && !raises && typeof exploreCast.reason === "string" && exploreCast.reason !== "") {
          toast = exploreCast.reason;
          notify();
          return;
        }
        const beforeIntensity = exploreCast.intensity;
        exploreCast = castChooseTarget(exploreCast, target.id);
        const nextIntensity = exploreCast.intensity;
        const adjusted = nextIntensity !== beforeIntensity;
        if (exploreCast.step === "ready") {
          const flow = exploreCast;
          const sent = completeExploreCast(flow);
          if (adjusted && sent) {
            toast = `A célpont miatt az erősség ${nextIntensity} lett.`;
            notify();
          }
        } else {
          if (adjusted) {
            toast = `A célpont miatt az erősség ${nextIntensity} lett.`;
          }
          scheduleExploreCastPreview();
          notify();
        }
        return;
      }
      if (exploreCast.step === "cell") {
        if (
          exploreCast.hover !== null &&
          exploreCast.hover[0] === cell[0] &&
          exploreCast.hover[1] === cell[1] &&
          typeof exploreCast.reason === "string" &&
          exploreCast.reason !== ""
        ) {
          toast = exploreCast.reason;
          notify();
          return;
        }
        const next = castClickCell(exploreCast, cell, explorationCastContext());
        if (next !== exploreCast) {
          exploreCast = next;
          if (exploreCast.step === "ready") {
            const flow = exploreCast;
            completeExploreCast(flow);
          } else {
            scheduleExploreCastPreview();
            notify();
          }
        }
        return;
      }
      return;
    }
    const plan = exploreClick(live, selectedHero, cell, moveMode, activeGuide);
    if (plan?.choice !== null && plan?.choice !== undefined) {
      openTargetMenuFor(live, plan.target, plan.choice.actions, event);
      return;
    }
    if (plan?.target === null || plan?.target === undefined) {
      const hero = heroAtCell(live, cell);
      if (hero !== null) {
        chooseHero(hero.id);
        return;
      }
    }
    if (plan?.intent !== null && plan?.intent !== undefined) {
      if (plan.intent.type === "move") {
        const exit = exitAt(live, cell);
        if (exit !== null) {
          showExitConfirm(exit, plan.intent);
          return;
        }
      }
      sendIntent(plan.intent);
      return;
    }
    if (plan?.approach !== null && plan?.approach !== undefined) {
      const sent = sendIntent({
        type: "move",
        actor: selectedHero,
        dest: plan.approach.dest,
        mode: plan.approach.mode,
      });
      if (sent && plan.target !== null) {
        pendingApproach = {
          actor: selectedHero,
          targetId: plan.target.id,
          dest: plan.approach.dest,
          event,
        };
      }
      return;
    }
    if (plan?.refuse !== null && plan?.refuse !== undefined) {
      closeTargetMenu();
      toast = plan.refuse;
      notify();
      return;
    }
    if (plan?.target !== null && plan?.target !== undefined && handleTargetClick(live, plan.target, event)) {
      return;
    }
    const hero = heroAtCell(live, cell);
    if (hero !== null) {
      chooseHero(hero.id);
      return;
    }
    toast = "Erre a mezőre most nem tud eljutni.";
    notify();
  }

  function combatActorPosition(actor) {
    const state = combatPlayback?.state();
    const current = state?.fighters?.[actor];
    if (Array.isArray(current?.pos)) {
      return current.pos;
    }
    const roster = combatRoster.find((fighter) => fighter.id === actor);
    return Array.isArray(roster?.position) ? roster.position : null;
  }

  function finishPendingApproach() {
    const pending = pendingApproach;
    if (pending === null) {
      return;
    }
    if (selectedHero !== pending.actor) {
      pendingApproach = null;
      return;
    }
    const state = latestState;
    const fighter = (state?.fighters ?? []).find((entry) => entry?.id === pending.actor);
    if (fighter === undefined) {
      pendingApproach = null;
      return;
    }
    const target =
      exploreTargets(state, selectedHero).find((entry) => entry.id === pending.targetId) ?? null;
    if (target === null) {
      pendingApproach = null;
      return;
    }
    if (fighter.plan !== null && fighter.plan !== undefined) {
      const path = Array.isArray(fighter.plan.path) ? fighter.plan.path : [];
      const last = path[path.length - 1];
      if (
        !Array.isArray(last) ||
        last[0] !== pending.dest[0] ||
        last[1] !== pending.dest[1]
      ) {
        pendingApproach = null;
      }
      return;
    }
    const position = Array.isArray(fighter.position)
      ? [Math.round(fighter.position[0]), Math.round(fighter.position[1])]
      : null;
    if (
      position === null ||
      position[0] !== pending.dest[0] ||
      position[1] !== pending.dest[1]
    ) {
      pendingApproach = null;
      return;
    }
    pendingApproach = null;
    if (target.kind === "guard" && target.reason === null) {
      sendIntent({ type: "attack", actor: selectedHero, target: target.id });
      return;
    }
    if (!handleTargetClick(state, target, pending.event) && typeof target.reason === "string") {
      toast = target.reason;
      notify();
    }
  }

  function openTargetMenuFor(live, target, actions, event) {
    if (target === null) {
      return;
    }
    targetMenuOpen = true;
    targetMenuTarget = target.id;
    targetMenuCell =
      Array.isArray(target.cells) && target.cells.length > 0
        ? [target.cells[0][0], target.cells[0][1]]
        : null;
    targetMenuScreenPos = screenPositionOf(event);
    onOpenTargetMenu(actions, targetMenuScreenPos);
  }

  function handleTargetClick(live, target, event) {
    const actions = targetActions(live, target.id, selectedHero, activeGuide);
    if (actions.length === 1 && actions[0].enabled) {
      sendTargetAction(actions[0]);
      return true;
    }
    if (actions.length > 0) {
      openTargetMenuFor(live, target, actions, event);
      return true;
    }
    if (typeof target.reason === "string") {
      closeTargetMenu();
      toast = target.reason;
      notify();
      return true;
    }
    return false;
  }

  function rightClickCell(cell, event = null) {
    if (exitConfirm !== null) {
      return;
    }
    if (skipExplorationPlayback()) {
      return;
    }
    if (!Array.isArray(cell) || cell.length !== 2) {
      return;
    }
    if (combatActive) {
      const ui = interactive?.state();
      if (ui?.cast !== null && ui?.cast !== undefined) {
        interactive?.cancelCast();
        return;
      }
      if (ui === null || ui === undefined || ui.answerable !== true) {
        return;
      }
      const direction = directionBetween(combatActorPosition(ui.actor), cell);
      if (direction !== null) {
        interactive?.chooseTurn(direction);
      }
      return;
    }
    if (modalOpen() || exitConfirm !== null || !answering()) {
      return;
    }
    if (exploreCast !== null) {
      clearCastPreviewTimer();
      exploreCast = null;
      toast = null;
      hover = null;
      notify();
      return;
    }
    pendingApproach = null;
    const live = currentLiveState();
    const target = targetAt(live, cell, selectedHero);
    if (target !== null && handleTargetClick(live, target, event)) {
      return;
    }
    closeTargetMenu();
    sendIntent(rightClickIntent(live, selectedHero, cell));
  }

  function chooseAbility(id) {
    if (id === "power") {
      togglePower();
      return;
    }
    if (id === "search") {
      searchArea();
      return;
    }
    if (combatActive) {
      interactive?.chooseAbility(id);
      return;
    }
    if (id === "enter_combat" && typeof selectedHero === "string") {
      const entry = exploreAbilityBar(
        currentLiveState() ?? latestState,
        moveMode,
        selectedExplorationActor()?.character_sheet ?? null,
      ).find((candidate) => candidate.id === id);
      if (entry === undefined || !entry.enabled) {
        toast = entry?.reason ?? null;
        notify();
        return;
      }
      sendIntent({ type: "enter_combat", actor: selectedHero });
    }
  }

  function chooseMoveMode(mode) {
    if (combatActive) {
      interactive?.chooseMoveMode(mode);
      return;
    }
    if (!MOVE_MODES.has(mode)) {
      return;
    }
    moveMode = mode;
    notify();
  }

  function chooseDraw(slot, offSlot = null) {
    if (combatActive) {
      interactive?.chooseDraw(slot, offSlot);
      return;
    }
    const chosen = exploreDrawChoice(latestState, selectedHero, slot, offSlot);
    if (chosen.reason !== null) {
      toast = chosen.reason;
      notify();
      return;
    }
    sendIntent(chosen.intent);
  }

  function chooseStance(stance, defenceSlot) {
    if (combatActive) {
      interactive?.chooseStance(stance, defenceSlot);
    }
  }

  function chooseRage() {
    if (combatActive) {
      interactive?.chooseRage();
    }
  }

  function chooseShield(action, amount) {
    if (combatActive) {
      return interactive?.chooseShield(action, amount) === true;
    }
    return false;
  }

  function weaponIcon(weapon) {
    return weaponIcons?.iconFor(weapon) ?? null;
  }

  function choosePotion(tier, actor = selectedHero) {
    if (combatActive) {
      return interactive?.choosePotion(tier) === true;
    }
    if (typeof actor !== "string") {
      return false;
    }
    const details = latestState?.options?.[actor]?.potion_details;
    const option = Array.isArray(details)
      ? details.find((candidate) => candidate?.tier === tier) ?? null
      : null;
    if (
      option?.lethal === true &&
      typeof option?.warning === "string" &&
      option.warning !== ""
    ) {
      if (potionConfirmTier !== tier) {
        potionConfirmTier = tier;
        toast = option.warning;
        notify();
        return false;
      }
      potionConfirmTier = null;
    } else {
      potionConfirmTier = null;
    }
    return drinkPotion(actor, tier);
  }

  function clearToast() {
    if (toast === null) {
      return;
    }
    toast = null;
    notify();
  }

  function rotate(delta) {
    if (activeGuide !== null) {
      session.guideEvent("camera_rotate");
    }
    renderer?.rotate(delta);
  }

  function setPanDirection(x, y) {
    renderer?.setPanDirection?.(x, y);
  }

  function panBy(dxPx, dyPx) {
    renderer?.panBy?.(dxPx, dyPx);
  }

  function panCenter() {
    if (renderer === null || typeof renderer.centerOnCell !== "function") {
      return;
    }
    const combatState = combatActive && interactive !== null ? interactive.state() : null;
    const targetId =
      combatState !== null ? (combatState.selected ?? combatState.actor ?? null) : selectedHero;
    const source = combatActive ? liveFighters() : (currentLiveState() ?? latestState)?.fighters;
    const fighters = Array.isArray(source) ? source : [];
    const candidates = fighters.filter((fighter) => fighter?.side === playerSide);
    const chosen =
      typeof targetId === "string" && targetId !== ""
        ? (candidates.find((fighter) => fighter?.id === targetId) ?? candidates[0] ?? null)
        : (candidates[0] ?? null);
    const position = chosen?.position ?? chosen?.pos;
    if (!Array.isArray(position) || position.length < 2) {
      return;
    }
    renderer.centerOnCell([Math.round(position[0]), Math.round(position[1])], {
      durationMs: 450,
    });
  }

  function isDialogueOpen() {
    return panels.dialogue !== null;
  }

  function ackGuide() {
    if (activeGuide !== null && activeGuide.ack === true) {
      session.guideEvent("ack");
    }
  }

  function guideCellsFor(stateFighters, hidden = null) {
    if (activeGuide === null) {
      return [];
    }
    const cells = (activeGuide.highlight?.cells ?? [])
      .filter((cell) => Array.isArray(cell) && cell.length === 2)
      .map((cell) => [cell[0], cell[1]]);
    const fighterId = activeGuide.highlight?.fighter;
    if (typeof fighterId === "string" && hidden?.has(fighterId) !== true) {
      const fighter = Array.isArray(stateFighters)
        ? stateFighters.find((entry) => entry.id === fighterId)
        : stateFighters?.[fighterId];
      const position = fighter?.pos ?? fighter?.position;
      if (Array.isArray(position) && position.length === 2) {
        cells.push([position[0], position[1]]);
      }
    }
    return cells;
  }

  function getZoom() {
    return renderer?.getZoom() ?? null;
  }

  function anchoredPlaybackIds(playback, events) {
    const ids = new Set();
    for (const event of events) {
      if (explorationEventDuration(event) <= 0) {
        continue;
      }
      if (typeof event?.actor === "string") {
        ids.add(event.actor);
      }
      if (typeof event?.target === "string") {
        ids.add(event.target);
      }
      const target = event?.data?.target;
      if (typeof target === "string") {
        ids.add(target);
      }
    }
    for (const id of playback.pendingTransitions()) {
      ids.add(id);
    }
    return ids;
  }

  function playbackAnchoredLive(playbackState, live, anchoredIds) {
    if (
      live === null ||
      live === undefined ||
      !Array.isArray(live.fighters) ||
      anchoredIds.size === 0
    ) {
      return live;
    }
    let changed = false;
    const fighters = live.fighters.map((fighter) => {
      if (!anchoredIds.has(fighter.id)) {
        return fighter;
      }
      const snapshot = playbackState?.fighters?.[fighter.id];
      if (snapshot === undefined) {
        return fighter;
      }
      const position = Array.isArray(snapshot.pos)
        ? [snapshot.pos[0], snapshot.pos[1]]
        : fighter.position;
      const facing = snapshot.facing !== undefined ? snapshot.facing : fighter.facing;
      const alive = snapshot.alive !== undefined ? snapshot.alive : fighter.alive;
      const conscious =
        snapshot.conscious !== undefined ? snapshot.conscious : fighter.conscious;
      const posture = snapshot.posture !== undefined ? snapshot.posture : fighter.posture;
      const samePosition =
        Array.isArray(position) && Array.isArray(fighter.position)
          ? position[0] === fighter.position[0] && position[1] === fighter.position[1]
          : position === fighter.position;
      if (
        samePosition &&
        facing === fighter.facing &&
        alive === fighter.alive &&
        conscious === fighter.conscious &&
        posture === fighter.posture
      ) {
        return fighter;
      }
      changed = true;
      return { ...fighter, position, facing, alive, conscious, posture };
    });
    return changed ? { ...live, fighters } : live;
  }

  function tick(now) {
    if (!combatActive && canvas?.style) {
      canvas.style.cursor = "";
    }
    if (previewPlayback !== null) {
      drainDeferredMessages();
      const state = exploreHudState(previewPlayback.state(), null);
      lastHudState = state;
      if (renderer !== null) {
        renderer.draw(state, 1, false, {
          highlight: dialogueSpeakerId,
          selected: null,
          hover: null,
          seen: sceneViewSeen,
        });
        updateDialogueAnchor();
      }
      signalSceneReady();
      if (state.index !== lastHudIndex || missionLog.length !== lastHudLogLength) {
        hud?.update(state, null, missionLog);
        lastHudIndex = state.index;
        lastHudLogLength = missionLog.length;
      }
      updateCharacterSheet();
      return;
    }
    if (combatActive) {
      if (combatPlayback === null || interactive === null) {
        return;
      }
      const tween = interactive.advance(now);
      const fightState = combatPlayback.state();
      const ui = interactive.state();
      if (canvas?.style) {
        canvas.style.cursor = ui.cursor ?? "";
      }
      const vision = combatVisionSets();
      lastHudState = fightState;
      if (renderer !== null) {
        renderer.draw(fightState, tween, true, {
          selectedId: markerActorId(ui, fightState),
          eligibleIds: ui.eligibleActors,
          path: ui.previewPath,
          pathHazardCells: ui.previewHazardCells ?? [],
          hover: ui.hover,
          previewText: ui.previewText,
          pointer: ui.pointer ?? null,
          chanceLabel: ui.chanceLabel ?? null,
          seen: vision.seen,
          visible: vision.visible,
          hiddenFighters: hiddenFightersFor(fightState),
          reachCells: ui.reachCells,
          stepCircles: ui.stepCircles,
          sensedMarks:
            ui.ended === null
              ? sensedTracker.marks(combatFow?.sensed_cells, combatRoster, fightState, playerSide)
              : [],
          guideCells: guideCellsFor(fightState.fighters, hiddenFightersFor(fightState)),
          hazards: ui.hazards ?? [],
          castTargets: ui.cast?.targetMarkers ?? [],
          castCells: ui.cast?.allowedCells ?? [],
          castArea: ui.cast?.areaCells ?? [],
          runes: runes.follow(combatPlayback, fightState.index),
          intervenerRunes: intervenerRunes(fightState),
          ...intervenerMarkers(fightState),
          ...siegeUi.markers(),
        });
      }
      signalSceneReady();
      const previousLogSeen = combatLogSeen;
      combatLogSeen = revealCombatLog(missionLog, combatPlayback, combatLogSeen, {
        fighters: combatRoster,
        hidden: hiddenFightersFor(fightState),
      });
      siegeUi.revealEvents(combatPlayback, previousLogSeen, combatLogSeen, now);
      siegeUi.update(
        {
          goals: goalsAtRound(combatGoals, fightState.index < 0 ? null : fightState.round),
          waves: pendingWaves(combatWaves, combatPlayback, fightState.index),
          ended: ui.ended !== null,
        },
        now,
      );
      if (ui.notice === true) {
        if (!combatNoticeLogged) {
          missionLog.appendLine("Nem látsz ellenfelet, de a harc még tart.", { withinRound: true });
          combatNoticeLogged = true;
        }
      } else {
        combatNoticeLogged = false;
      }
      hud?.setSelected(markerActorId(ui, fightState));
      hud?.setEligible(ui.eligibleActors);
      const requestKey =
        ui.request !== null && typeof ui.request === "object"
          ? `${ui.request.request_id ?? ""}|${ui.request.actor ?? ""}|${ui.playing}`
          : "";
      if (
        fightState.index !== lastHudIndex ||
        missionLog.length !== lastHudLogLength ||
        requestKey !== lastHudRequestKey
      ) {
        hud?.update(fightState, ui.request, missionLog, {
          hidden: hiddenFightersFor(fightState),
          playedRound: ui.playing && fightState.index >= 0 ? fightState.round : null,
        });
        lastHudIndex = fightState.index;
        lastHudLogLength = missionLog.length;
        lastHudRequestKey = requestKey;
      }
      flushDeferredExploreState();
      drainDeferredMessages();
      flushPendingBarks();
      updateCharacterSheet();
      updatePowerPanel();
      return;
    }
    drainDeferredMessages();
    if (playback === null || pacer === null) {
      return;
    }
    let tween = 1;
    if (playing) {
      const remaining = Math.max(0, allEvents.length - 1 - playback.state().index);
      const factor = 1 / Math.max(1, remaining + 1);
      if (factor !== explorePaceFactor) {
        pacer.retime(now, explorePaceFactor, factor);
        explorePaceFactor = factor;
      }
      const target = 1 / factor;
      if (renderer?.getTimeScale?.() !== target) {
        renderer?.setTimeScale?.(target);
      }
      tween = pacer.advance(now, factor);
      revealExplorationPlayback();
      if (pacer.isFinished()) {
        playing = false;
        renderer?.setTimeScale?.(1);
        finishExplorationPlayback();
        if (combatActive) {
          return;
        }
      }
    }
    drawExploration(tween);
  }

  function renderNow() {
    tick(performance.now());
  }

  function explorationPreviewText(live, hoverValue, actorId) {
    const base =
      panels.dialogue !== null || targetMenuOpen
        ? null
        : exploreCast !== null
          ? (exploreCastState()?.hint ?? null)
          : hoverHint(live, hoverValue, actorId);
    const warning =
      hoverValue === null ? null : (exploreMoveForecast(latestState, hoverValue, actorId)?.warning ?? null);
    if (warning === null) {
      return base;
    }
    return base === null ? warning : `${base} · ${warning}`;
  }

  function drawExploration(tween) {
    if (renderer === null || playback === null || pacer === null) {
      return;
    }
    const nowMs = clockOffset === null ? latestState?.now_ms : currentServerNow();
    const live = pendingCombatLive(
      latestState === null ? null : liveExploreState(latestState, nowMs),
    );
    const playbackState = playback.state();
    const anchoredIds = playing ? anchoredPlaybackIds(playback, pendingEvents) : new Set();
    const shownLive = playbackAnchoredLive(playbackState, live, anchoredIds);
    const state = exploreHudState(playbackState, latestState, nowMs, shownLive);
    lastHudState = state;
    for (const id of anchoredIds) {
      const snapshot = playbackState?.fighters?.[id];
      const drawn = state.fighters?.[id];
      if (snapshot === undefined || drawn === undefined) {
        continue;
      }
      const motion = snapshot.motion ?? null;
      drawn.motion = motion;
      const lastEvent = playbackState.lastEvent;
      drawn.moving =
        motion !== null &&
        lastEvent?.type === "move" &&
        lastEvent.actor === id &&
        tween < 1 &&
        pathHasDisplacement(motion.path, motion.from, motion.to)
          ? (lastEvent.data?.mode ?? "walk")
          : null;
    }
    const signature = hudSignature(state);
    const castView = exploreCastState();
    const forecast = hover === null ? null : exploreMoveForecast(latestState, hover, selectedHero);
    const hint = explorationPreviewText(live, hover, selectedHero);
    const extras = exploreExtrasFor(latestState, live, hover);
    extras.selected = selectedHero;
    extras.hover = hover;
    extras.highlight = dialogueSpeakerId;
    extras.previewText = hint;
    extras.pathHazardCells = forecast?.cells ?? [];
    extras.exits = exploreExitMarkers(latestState);
    extras.sensedMarks = sensedMarks(latestState?.sensed_cells, latestState?.fighters);
    extras.guideCells = guideCellsFor(state.fighters);
    extras.hazards = exploreHazards.length > 0 ? exploreHazards : (extras.hazards ?? []);
    extras.castTargets = castView?.targetMarkers ?? [];
    extras.castCells = castView?.allowedCells ?? [];
    extras.castArea = castView?.areaCells ?? [];
    extras.runes = runes.exploring();
    const noticeCells = activeNoticeCells();
    if (noticeCells.length > 0) {
      extras.guideCells = [...extras.guideCells, ...noticeCells];
    }
    renderer.draw(state, tween, false, extras);
    subtitle.render();
    signalSceneReady();
    if (panels.dialogue !== null) {
      updateDialogueAnchor();
    }
    if (
      state.index !== lastHudIndex ||
      signature !== lastHudSignature ||
      missionLog.length !== lastHudLogLength
    ) {
      hud?.update(state, null, missionLog);
      hud?.setSelected(selectedHero);
      lastHudIndex = state.index;
      lastHudSignature = signature;
      lastHudLogLength = missionLog.length;
    }
    updateCharacterSheet();
    updatePowerPanel();
  }

  function actorName() {
    const actor = selectedHero;
    return latestState?.fighters?.find((fighter) => fighter.id === actor)?.name ?? actor ?? "";
  }

  function selectedExplorationActor() {
    const live = currentLiveState() ?? latestState;
    return (live?.fighters ?? []).find((fighter) => fighter?.id === selectedHero) ?? null;
  }

  function state() {
    if (combatActive && interactive !== null) {
      const combatState = interactive.state();
      return {
        ...combatState,
        ended: null,
        showClock: true,
        guide: activeGuide,
        debugSense,
        phase,
        selected: selectedHero ?? combatState.actor ?? null,
        hoverTarget: targetMenuTarget ?? null,
        camera: renderer?.getCameraView?.() ?? null,
        ...stateExtras(),
      };
    }
    const awaiting = answering();
    const live = currentLiveState();
    const source = live ?? latestState;
    const actor = selectedExplorationActor();
    const barState =
      source === null ? null : { ...source, selected: selectedHero ?? source.selected };
    return {
      showClock: phase === "combat",
      guide: activeGuide,
      ready: renderer !== null,
      request: awaiting ? { request_id: latestState.request_id } : null,
      requestId: awaiting ? latestState.request_id : null,
      actor: selectedHero,
      selected: selectedHero,
      viewedActorId: selectedHero,
      eligibleActors: [],
      actionLocked: false,
      banner: null,
      paused: awaiting,
      playing,
      answerable: awaiting,
      weaponHud:
        barState === null
          ? null
          : exploreWeaponHudModel(barState, selectedHero, actor?.character_sheet ?? null, {
              answerable: awaiting,
            }),
      moveMode,
      ability: "move",
      activeSlot: null,
      bar:
        awaiting && barState !== null
          ? exploreAbilityBar(barState, moveMode, actor?.character_sheet ?? null)
          : [],
      hover: hover === null ? null : [...hover],
      previewPath: null,
      previewText: explorationPreviewText(live, hover, selectedHero),
      cast: exploreCastState(),
      hazards: exploreHazards.map((hazard) => ({
        ...hazard,
        cells: hazard.cells.map((cell) => [cell[0], cell[1]]),
      })),
      toast,
      ended: null,
      debugSense,
      phase,
      hoverTarget: targetMenuTarget ?? exploreCast?.hoverTarget ?? null,
      camera: renderer?.getCameraView?.() ?? null,
      status: awaiting ? `Kijelölve: ${actorName()}` : (latestState?.scene?.name ?? previewName),
      ...stateExtras(),
    };
  }

  function abort() {
    if (stopped || phase === "debrief") {
      return;
    }
    pendingApproach = null;
    activeGuide = null;
    pendingGuide = undefined;
    closeTargetMenu();
    clearCastPreviewTimer();
    exploreCast = null;
    hidePanel("power");
    freezeCombat();
    session.missionAbort();
    notify();
  }

  function stop() {
    if (stopped) {
      return;
    }
    stopped = true;
    steppedClock.reset();
    clearPendingCombat();
    pendingMissionState = null;
    pendingKarmaShifts.length = 0;
    attackPlaybackActive = false;
    playing = false;
    if (skipKeyHandler !== null && skipKeyTarget !== null) {
      skipKeyTarget.removeEventListener("keydown", skipKeyHandler, true);
      skipKeyHandler = null;
      skipKeyTarget = null;
    }
    pendingApproach = null;
    if (explorePauseSent && started) {
      session.explorePause(false);
    }
    openModals.clear();
    explorePauseSent = false;
    resetCinematicHold();
    closeTargetMenu();
    for (const unsubscribe of unsubscribers.splice(0)) {
      if (typeof unsubscribe === "function") {
        unsubscribe();
      }
    }
    if (unsubscribeGuide !== null) {
      unsubscribeGuide();
      unsubscribeGuide = null;
    }
    activeGuide = null;
    pendingGuide = undefined;
    voice.stop();
    if (elements.missionInventory !== null) {
      elements.missionInventory.onclick = null;
    }
    hidePanel("inventory");
    interactive?.stop();
    if (ownedTransport) {
      transport.close();
    }
    cinematic.dispose();
    closeExitConfirm();
    exploreGate.clear();
    combatFow = null;
    combatRoster = [];
    runes.reset();
    dialogueSpeakerId = null;
    pendingSceneView = null;
    pendingHint = null;
    pendingDialogue = null;
    pendingDebrief = null;
    pendingLoad = null;
    pendingSaveSlot = null;
    saveInFlight = false;
    queuedAutosave = false;
    lastSaveError = null;
    saveBannerMessage = null;
    debriefSaveStatusLine = null;
    debriefSaveDefaultText = "";
    syncSaveBanner();
    sceneScreen.classList.remove("is-dialogue");
    pendingBarks.length = 0;
    renderer?.dispose();
    renderer = null;
    portraitIcons.dispose();
    weaponIcons.dispose();
    siegeUi.dispose();
    hud = null;
    playback = null;
    exploreLogSeen = 0;
    pacer = null;
    previewPlayback = null;
    combatPlayback = null;
    queuedExploreEvents.length = 0;
    closeCharacterSheet();
    sheetPanel?.element.remove();
    sheetPanel = null;
    sheetHeroId = null;
    powerEventOverrides.clear();
    clearCastPreviewTimer();
    exploreCast = null;
    exploreHazards = [];
    hideAllPanels();
    bark.hide();
    subtitle.hide();
    hideChrome();
  }

  function start() {
    if (started) {
      return;
    }
    started = true;
    const queuedSession = {
      ...session,
      on(type, handler) {
        return session.on(type, (message) => {
          if (type === "explore_state" && Number.isFinite(message?.now_ms)) {
            clockOffset = message.now_ms - clockNow();
            steppedClock.receive(message);
          }
          if (IMMEDIATE_SESSION_TYPES.has(type)) {
            handler(message);
            return;
          }
          if (
            type === "started" &&
            pendingCombat === null &&
            combatStartWaitsForExploration()
          ) {
            pendingCombat = { queue: [], started: message };
          }
          if (pendingCombat !== null) {
            pendingCombat.queue.push(() => handler(message));
            return;
          }
          handler(message);
        });
      },
    };
    unsubscribeGuide = queuedSession.on("guide", handleGuide);
    unsubscribers = [
      queuedSession.on("mission_loaded", handleMissionLoaded),
      queuedSession.on("mission_briefing", handleBriefing),
      unsubscribeGuide,
      queuedSession.on("hint", handleHint),
      queuedSession.on("mission_state", handleState),
      queuedSession.on("explore_state", handleExploreState),
      queuedSession.on("explore_events", handleExploreEvents),
      queuedSession.on("cast_preview", handleExploreCastPreview),
      queuedSession.on("scene_view", handleSceneView),
      queuedSession.on("bark", handleBark),
      queuedSession.on("dialogue_open", handleDialogue),
      queuedSession.on("mission_debrief", handleDebrief),
      queuedSession.on("karma_shift", handleKarmaShift),
      queuedSession.on("level_up_preview", handleLevelUpPreview),
      queuedSession.on("level_up_applied", handleLevelUpApplied),
      queuedSession.on("save_snapshot", handleSaveSnapshot),
      queuedSession.on("invalid", handleInvalid),
      queuedSession.on("server_error", handleServerError),
      queuedSession.on("error", handleError),
      queuedSession.on("disconnect", handleDisconnect),
    ];
    interactive = createInteractive({
      session: queuedSession,
      playerSide,
      onStarted: handleCombatStarted,
      onFighters: handleCombatFighters,
      onGoals: (goals) => {
        combatGoals = Array.isArray(goals) ? goals : [];
      },
      onUpdate: notify,
      onFow: handleCombatFow,
      onCard: onRollCard,
      onEventStart: onEventSound,
      cinematic,
      getScene3d: () => renderer,
      canPlayCinematic: () => combatActive,
      getCinematicDetail,
    });
    unsubscribers.push(
      queuedSession.on("events", handleCombatPowerEvents),
      queuedSession.on("decision_request", handleCombatPowerRequest),
    );
    skipKeyTarget =
      typeof window !== "undefined" && typeof window.addEventListener === "function"
        ? window
        : typeof document !== "undefined" && typeof document.addEventListener === "function"
          ? document
          : null;
    if (skipKeyTarget !== null) {
      skipKeyHandler = (event) => {
        if (event?.repeat || event?.altKey || event?.ctrlKey || event?.metaKey) {
          return;
        }
        if (editableTarget(event?.target)) {
          return;
        }
        if (!SKIP_PLAYBACK_KEYS.has(event?.key)) {
          return;
        }
        if (skipExplorationPlayback()) {
          event.preventDefault();
          event.stopPropagation();
        }
      };
      skipKeyTarget.addEventListener("keydown", skipKeyHandler, true);
    }
    if (attach) {
      return;
    }
    if (pendingLoad !== null) {
      const snapshot = pendingLoad;
      pendingLoad = null;
      resetForLoad();
      session.missionLoad(snapshot);
      return;
    }
    if (campaignTravel !== null) {
      session.campaignTravel(campaignTravel);
      return;
    }
    const startMessage = { mission: missionId, party, scout };
    if (Number.isInteger(seed)) {
      startMessage.seed = seed;
    }
    if (loadout !== null && loadout !== undefined) {
      startMessage.loadout = loadout;
    }
    if (preview !== null) {
      startMessage.preview = preview;
    }
    session.missionStart(startMessage);
  }

  return {
    start,
    stop,
    abort,
    requestAbort,
    tick,
    renderNow,
    state,
    hoverAt,
    clickAt,
    clickCell,
    rightClickCell,
    chooseAbility,
    toggleDebugSense,
    sendTargetAction,
    chooseMoveMode,
    chooseDraw,
    chooseStance,
    chooseRage,
    chooseShield,
    weaponIcon,
    choosePotion,
    clearToast,
    ackGuide,
    rotate,
    getZoom,
    setPanDirection,
    panBy,
    panCenter,
    isDialogueOpen,
    requestExit,
    toggleCharacterSheet,
    closeCharacterSheet,
    characterSheetView,
    isCharacterSheetOpen,
    togglePower,
    closePower,
    isPowerPanelOpen,
    choosePower,
    chooseCastAttribute,
    cancelCast,
    returnToActor,
    chooseMeditate,
    choosePray,
    chooseGatherFire,
    powerPanelView,
    requestSave,
    startLoad,
    requestLevelUpPreview,
    requestLevelUpCommit,
    campaignSaveStatus,
    setModalOpen,
    isModalOpen: modalOpen,
  };
}
