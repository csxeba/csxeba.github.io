import { createPlayback } from "./playback.js";
import { createPacer } from "./pacing.js";
import { createScene3d as defaultCreateScene3d } from "./scene3d.js";
import { exitMarkers } from "./scene3d-model.js";
import { createHud } from "./hud.js";
import { createPortraitIcons } from "./portrait-icons.js";
import { createInteractive } from "./interactive.js";
import { createDiceCinematic } from "./dice-cinematic.js";
import { createTimeline } from "./combat-timeline-model.js";
import { cinematicFor } from "./dice-cinematic-model.js";
import { createSession, webSocketTransport, webSocketUrl } from "./session.js";
import { eventDuration } from "./anim-model.js";
import { MOVE_MODES, directionBetween } from "./decision-model.js";
import {
  ABORT_VOICE,
  appendLog,
  appendMissionEvents,
  applyExploreState,
  combatHiddenFighters,
  createExploreStateGate,
  debriefView,
  dialogueParticipants,
  exploreAbilityBar,
  exploreExtras,
  exploreHudState,
  explorePotions,
  exploreResponse,
  exitAt,
  hoverHint,
  hudSignature,
  inventoryView,
  intentFor,
  liveExploreState,
  markerActorId,
  mergeExploreState,
  rightClickIntent,
  selectHero,
} from "./mission-model.js";
import {
  createBarkToast,
  createBriefingPanel,
  createDebriefPanel,
  createHintPanel,
  createInventoryPanel,
} from "./mission-panels.js";
import { createDialoguePanel } from "./dialogue-panel.js";

const HERO_SIDE = "hosok";
const DEFAULT_MOVE_MODE = "walk";

function explorationEventDuration(event) {
  return event?.type === "move" ? 0 : eventDuration(event);
}

function targetCellSignature(state) {
  const parts = [];
  for (const fighter of state?.fighters ?? []) {
    if (fighter?.plan === null || fighter?.plan === undefined) {
      continue;
    }
    const position = fighter.position;
    if (!Array.isArray(position) || position.length !== 2) {
      continue;
    }
    parts.push(`${fighter.id}:${Math.round(position[0])},${Math.round(position[1])}`);
  }
  return parts.join("|");
}

function sceneSignature(scene) {
  return JSON.stringify([scene?.rows ?? [], scene?.doors ?? []]);
}

function heroAtCell(state, cell) {
  return (
    (state?.fighters ?? []).find(
      (fighter) =>
        fighter.side === HERO_SIDE &&
        Array.isArray(fighter.position) &&
        Math.round(fighter.position[0]) === cell[0] &&
        Math.round(fighter.position[1]) === cell[1],
    ) ?? null
  );
}

function fighterSignature(fighters) {
  return fighters
    .map((fighter) => fighter.id)
    .sort()
    .join("|");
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
    playerSide = HERO_SIDE,
    onExit = () => {},
    onInvalidStart = () => {},
    onDisconnect = () => {},
    onUpdate = () => {},
    onEvents = null,
    onRollCard = () => {},
    onEventSound = () => {},
    setStatus = () => {},
    transport: providedTransport = null,
    schemas = undefined,
    clockNow = () => performance.now(),
    createRenderer = defaultCreateScene3d,
    voice = { play() {}, stop() {} },
  } = options;

  const portraitIcons = createPortraitIcons(assets);
  const hudOptions = { portraitIcon: (fighter) => portraitIcons.iconFor(fighter) };
  const transport = providedTransport ?? webSocketTransport(webSocketUrl());
  if (elements.missionInventory !== null) {
    elements.missionInventory.onclick = () => toggleInventory();
  }
  const session = createSession(transport, schemas);
  const bark = createBarkToast(sceneScreen);
  const cinematic = createDiceCinematic(sceneScreen);
  const panels = { briefing: null, dialogue: null, debrief: null, inventory: null, hint: null };

  let renderer = null;
  let playback = null;
  let pacer = null;
  let hud = null;
  let interactive = null;
  let combatPlayback = null;
  let combatActive = false;
  let exploreTimeline = null;
  let combatFow = null;
  let combatRoster = [];
  let playing = false;
  let explorePaceFactor = 1;
  let lastHudIndex = -2;
  let lastHudSignature = null;
  let lastHudRequestKey = "";
  let latestState = null;
  let clockOffset = null;
  let moveMode = DEFAULT_MOVE_MODE;
  let hover = null;
  let toast = null;
  let phase = "starting";
  let phaseBeforeHint = null;
  let stopped = false;
  let sceneKey = null;
  let fighterKey = null;
  let currentSceneId = null;
  let savedCameraView = null;
  let exitConfirm = null;
  let selectedHero = null;
  let missionLog = [];
  let previewPlayback = null;
  let previewName = "";
  let combatLogSeen = 0;
  let lastHudLogLength = -1;
  let allEvents = [];
  const pendingEvents = [];
  const queuedExploreEvents = [];
  const pendingBarks = [];
  const exploreGate = createExploreStateGate();
  let previewFighters = [];
  let dialogueSpeakerId = null;
  let money = { silver: 0, gold: 0 };
  let lastStateMessage = null;
  let pendingSceneView = null;
  let pendingHint = null;
  let pendingDialogue = null;
  let pendingDebrief = null;
  let activeGuide = null;
  let pendingGuide = undefined;
  let unsubscribeGuide = null;
  let combatVision = { source: null, seen: null, visible: null };
  let exploreSeenCache = { source: null, seen: null };
  let exploreExtrasCache = {
    state: null,
    hoverKey: null,
    targetKey: null,
    selected: null,
    extras: null,
  };
  let exitsCache = { state: null, markers: null };
  let hiddenCache = { roster: null, fow: null, index: -2, value: null };

  function currentServerNow() {
    return clockNow() + (clockOffset ?? 0);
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
      fightState.index === hiddenCache.index
    ) {
      return hiddenCache.value;
    }
    hiddenCache = {
      roster: combatRoster,
      fow: combatFow,
      index: fightState.index,
      value: combatHiddenFighters(combatRoster, fightState, combatFow, playerSide),
    };
    return hiddenCache.value;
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
    if (pendingGuide !== undefined) {
      activeGuide = pendingGuide;
      pendingGuide = undefined;
      notify();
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
      selectedHero === exploreExtrasCache.selected
    ) {
      return exploreExtrasCache.extras;
    }
    const source = liveState ?? rawState;
    const extras = exploreExtras(source, hoverValue, selectedHero);
    const seen = rawState === null ? null : exploreSeen(rawState);
    if (seen !== null) {
      extras.seen = seen;
    }
    exploreExtrasCache = {
      state: rawState,
      hoverKey,
      targetKey,
      selected: selectedHero,
      extras,
    };
    return extras;
  }

  function notify() {
    onUpdate();
  }

  function presentPanel(name, panel) {
    hidePanel(name);
    panel.element.classList.add("mission-overlay");
    panels[name] = panel;
    sceneScreen.append(panel.element);
    if (elements.missionAbort !== null) {
      elements.missionAbort.hidden = false;
    }
  }

  function hidePanel(name) {
    const panel = panels[name];
    if (panel === null) {
      return;
    }
    panel.element.hidden = true;
    panel.element.remove();
    panels[name] = null;
  }

  function hideAllPanels() {
    hidePanel("briefing");
    hidePanel("dialogue");
    hidePanel("debrief");
    hidePanel("hint");
    activeGuide = null;
    pendingGuide = undefined;
  }

  function endDialogue() {
    const active = panels.dialogue !== null;
    hidePanel("dialogue");
    sceneScreen.classList.remove("is-dialogue");
    dialogueSpeakerId = null;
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
    if (
      !combatActive ||
      !exploreGate.hasPending() ||
      combatBusy() ||
      combatAwaitingDecision()
    ) {
      return;
    }
    const message = exploreGate.take();
    if (message !== null) {
      applyExploreStateMessage(message);
    }
  }

  function showBark(message) {
    missionLog = appendLog(missionLog, [message]);
    bark.show(message.text);
  }

  function flushPendingBarks() {
    if (pendingBarks.length === 0 || combatBusy() || combatAwaitingDecision()) {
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
      return;
    }
    const hero = explorePotions(latestState).find((row) => row.id === actor);
    const entry = hero?.tiers.find((row) => row.tier === tier);
    if (entry === undefined || !entry.enabled) {
      toast = entry?.reason ?? "Most nem ihatsz gyógyitalt.";
      notify();
      return;
    }
    toast = null;
    session.exploreDrink(latestState.request_id, actor, tier);
    notify();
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
        (actor, tier) => drinkPotion(actor, tier),
      ),
    );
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
  }

  function buildWorld(response, resetView = false) {
    const sceneId = response.scene.id;
    const keep = !resetView && renderer !== null && sceneId === currentSceneId;
    savedCameraView = keep ? renderer.getCameraView() : null;
    cinematic.clear();
    renderer?.dispose();
    renderer = createRenderer(canvas, overlay, assets, response, {
      initialView: savedCameraView,
      onTap: clickAt,
      onRightClick: rightClickCell,
    });
    currentSceneId = sceneId;
  }

  function closeExitConfirm() {
    if (exitConfirm === null) {
      return;
    }
    exitConfirm.remove();
    exitConfirm = null;
  }

  function showConfirmDialog({ titleText, questionText, confirmText, onConfirm }) {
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
    panel.append(title, question, actions);
    sceneScreen.append(panel);
    exitConfirm = panel;
  }

  function showExitConfirm(exit, intent) {
    showConfirmDialog({
      titleText: "Elhagyod ezt a szobát?",
      questionText: `Elhagyod ezt a szobát és elindulsz a ${exit.label ?? exit.id} irányába?`,
      confirmText: "Igen, tovább",
      onConfirm: () => sendIntent(intent),
    });
  }

  function requestExit() {
    if (stopped) {
      return;
    }
    if (phase === "debrief") {
      onExit();
      return;
    }
    showConfirmDialog({
      titleText: "Elhagyod a küldetést?",
      questionText: "A küldetésben elért haladás elvész, és visszatérsz a küldetésválasztóba.",
      confirmText: "Igen, kilépek",
      onConfirm: () => onExit(),
    });
  }

  function answering() {
    return !stopped && !combatActive && phase === "exploration" && latestState !== null;
  }

  function sendIntent(intent) {
    if (exitConfirm !== null || !answering() || intent === null) {
      return;
    }
    toast = null;
    session.exploreDecide(latestState.request_id, intent);
    notify();
  }

  function chooseHero(heroId) {
    if (latestState === null) {
      return;
    }
    const previousSelected = selectedHero;
    const next = selectHero(latestState, selectedHero, heroId);
    if (next === selectedHero) {
      return;
    }
    selectedHero = next;
    if (activeGuide !== null && heroId !== previousSelected) {
      session.guideEvent("select_hero");
    }
    hud?.setSelected(selectedHero);
    notify();
  }

  function chooseCombatCharacter(fighterId) {
    if (combatActive) {
      interactive?.chooseCharacter(fighterId);
    }
  }

  function finishCombatLog() {
    if (combatPlayback === null) {
      return;
    }
    const lines = combatPlayback.state().log;
    if (lines.length > combatLogSeen) {
      missionLog = appendLog(
        missionLog,
        lines.slice(combatLogSeen).map((text) => ({ text })),
      );
      combatLogSeen = lines.length;
    }
    combatPlayback = null;
  }

  function exploreBeat(beat) {
    if (beat.type === "cinematic") {
      if (cinematic === null || combatActive || stopped || renderer === null) {
        return null;
      }
      return cinematic.play(
        cinematicFor(beat.kind, {
          attack: beat.attack,
          damage: beat.damage,
          fighters: liveFighters(),
        }),
        { scene3d: renderer },
      );
    }
    return null;
  }

  function buildExploration(message, resumeIndex = -1) {
    cinematic.clear();
    renderer?.setTimeScale?.(1);
    const response = exploreResponse(message);
    buildWorld(response);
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
    explorePaceFactor = 1;
    if (playing) {
      pacer.resetBefore(clockNow());
    }
    lastHudIndex = -2;
    lastHudSignature = null;
    lastHudRequestKey = "";
    lastHudLogLength = -1;
    sceneKey = sceneSignature(message.scene);
    fighterKey = fighterSignature(message.fighters);
    hud?.setSelected(selectedHero);
  }

  function buildCombat(scene, fighters, startedPlayback) {
    const nightScene = { ...scene, lighting: "night" };
    previewPlayback = null;
    buildWorld({ scene: nightScene, fighters });
    hud = createHud(
      elements,
      { scene: nightScene, fighters },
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
    setStatus(scene.name ?? "");
  }

  function activateCombat(pending) {
    combatActive = true;
    phase = "combat";
    exploreGate.clear();
    previewPlayback = null;
    endDialogue();
    hidePanel("briefing");
    hidePanel("debrief");
    buildCombat(pending.scene, pending.fighters, pending.playback);
    pendingEvents.length = 0;
    interactive?.restart(clockNow());
    updateInventory();
    notify();
  }

  function handleBriefing(message) {
    phase = "briefing";
    combatActive = false;
    closeExitConfirm();
    endDialogue();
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
    voice.play(message?.voice);
    notify();
  }

  function handleGuide(message) {
    if (combatActive && combatBusy()) {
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
    if (phase !== "hint") {
      phaseBeforeHint = phase;
    }
    phase = "hint";
    closeExitConfirm();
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
      session.hintAck(message.request_id);
      notify();
    });
    presentPanel("hint", panel);
    panel.focus();
    notify();
  }

  function handleState(message) {
    lastStateMessage = message;
    money = {
      silver: Number.isInteger(message.silver) ? message.silver : 0,
      gold: Number.isInteger(message.gold) ? message.gold : 0,
    };
    showMoney();
    updateInventory();
  }

  function snapExploration() {
    if (playback !== null) {
      playback.seek(allEvents.length - 1);
    }
    playing = false;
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
    const events = queuedExploreEvents.splice(0);
    const progress = appendMissionEvents(
      { sceneId: currentSceneId, replayEvents: allEvents, log: missionLog },
      events,
    );
    allEvents = progress.replayEvents;
    missionLog = progress.log;
    for (const event of events) {
      pendingEvents.push(event);
    }
  }

  function applyExploreStateMessage(message) {
    if (combatActive && (combatBusy() || combatAwaitingDecision())) {
      exploreGate.offer(message, true);
      return;
    }
    const merged = mergeExploreState(latestState, message, selectedHero);
    const wasCombat = combatActive;
    const wasDialogue = phase === "dialogue" || panels.dialogue !== null;
    const sameRequest = merged.repeated && !wasCombat;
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
      endDialogue();
    }
    latestState = merged.state;
    previewPlayback = null;
    previewName = "";
    previewFighters = Array.isArray(message.fighters) ? message.fighters : [];
    selectedHero = merged.selected;
    if (!sameRequest) {
      const progress = applyExploreState(
        { sceneId: currentSceneId, replayEvents: allEvents, log: missionLog },
        { wasCombat, sceneId: message.scene.id },
      );
      allEvents = progress.replayEvents;
      missionLog = progress.log;
      if (progress.resetReplay || wasDialogue) {
        snapExploration();
        resumeIndex = -1;
      }
      flushQueuedExploreEvents();
    }
    hidePanel("briefing");
    hidePanel("debrief");
    const nextScene = sceneSignature(message.scene);
    const nextFighters = fighterSignature(message.fighters);
    if (
      renderer === null ||
      playback === null ||
      wasCombat ||
      nextScene !== sceneKey ||
      nextFighters !== fighterKey
    ) {
      buildExploration(message, resumeIndex);
    } else {
      renderer.updateScene(message.scene);
    }
    pendingEvents.length = 0;
    currentSceneId = message.scene.id;
    hud?.setSelected(selectedHero);
    setStatus(message.scene.name ?? "");
    showMoney();
    updateInventory();
    if (elements.missionAbort !== null) {
      elements.missionAbort.hidden = false;
    }
    if (wasCombat) {
      flushPendingBarks();
    }
    notify();
  }

  function handleExploreState(message) {
    if (Number.isFinite(message.now_ms)) {
      clockOffset = message.now_ms - clockNow();
    }
    if (combatActive && (combatBusy() || combatAwaitingDecision())) {
      exploreGate.offer(message, true);
      return;
    }
    const immediate = exploreGate.offer(message, false);
    if (immediate !== null) {
      applyExploreStateMessage(immediate);
    }
  }

  function handleExploreEvents(message) {
    const events = Array.isArray(message.events) ? message.events : [];
    if (events.length === 0) {
      return;
    }
    if (combatActive) {
      queuedExploreEvents.push(...events);
      return;
    }
    const progress = appendMissionEvents(
      { sceneId: currentSceneId, replayEvents: allEvents, log: missionLog },
      events,
    );
    allEvents = progress.replayEvents;
    missionLog = progress.log;
    onEvents?.(events, latestState?.fighters ?? []);
    let timed = 0;
    for (const event of events) {
      pendingEvents.push(event);
      if (explorationEventDuration(event) > 0) {
        timed += 1;
      }
    }
    if (playback !== null) {
      playback.append(events);
      exploreTimeline?.add(events);
      if (timed > 0 && !playing) {
        playing = true;
        explorePaceFactor = 1;
        pacer.resetBefore(clockNow());
      }
      notify();
    }
  }

  function handleBark(message) {
    if (combatActive) {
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
    const keepDialogue = panels.dialogue !== null;
    if (!keepDialogue) {
      phase = "scene_view";
    }
    combatActive = false;
    combatFow = null;
    combatRoster = [];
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
    pendingEvents.length = 0;
    closeExitConfirm();
    if (!keepDialogue) {
      endDialogue();
    }
    const response = exploreResponse(message);
    previewFighters = response.fighters;
    buildWorld(response);
    hud = createHud(elements, response, playerSide, null, hudOptions);
    previewPlayback = createPlayback({
      scene: response.scene,
      fighters: response.fighters,
      events: [],
    });
    previewName = message.scene.name ?? "";
    lastHudIndex = -2;
    lastHudSignature = null;
    lastHudRequestKey = "";
    lastHudLogLength = -1;
    hidePanel("briefing");
    hidePanel("debrief");
    setStatus(message.scene.name ?? "");
    if (keepDialogue) {
      updateDialogueAnchor();
    }
    drainDeferredMessages();
    notify();
  }

  function handleDialogue(message) {
    if (combatBusy()) {
      pendingDialogue = message;
      return;
    }
    phase = "dialogue";
    closeExitConfirm();
    hidePanel("briefing");
    hidePanel("debrief");
    endDialogue();
    const cast = dialogueParticipants(liveFighters(), message?.speaker, playerSide);
    dialogueSpeakerId = cast.npc?.id ?? (cast.isHeroSpeaker ? (cast.hero?.id ?? null) : null);
    const heroName = cast.hero?.name ?? "Hős";
    const panel = createDialoguePanel(
      message,
      { heroName, isHeroSpeaker: cast.isHeroSpeaker },
      (choice) => {
        voice.stop();
        endDialogue();
        session.dialogueChoose(choice);
        notify();
      },
    );
    panels.dialogue = panel;
    sceneScreen.append(panel.element);
    sceneScreen.classList.add("is-dialogue");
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
    previewPlayback = null;
    closeExitConfirm();
    endDialogue();
    hidePanel("briefing");
    hidePanel("debrief");
    hidePanel("hint");
    hidePanel("inventory");
    if (elements.missionInventory !== null) {
      elements.missionInventory.hidden = true;
    }
    const panel = createDebriefPanel(view, onExit);
    presentPanel("debrief", panel);
    if (elements.missionAbort !== null) {
      elements.missionAbort.hidden = true;
    }
    voice.play(view.voice);
  }

  function freezeCombat() {
    previewPlayback = null;
    exploreGate.clear();
    queuedExploreEvents.length = 0;
    cinematic.clear();
    if (combatActive) {
      interactive?.flush();
      finishCombatLog();
    }
    combatActive = false;
    playback = null;
    pacer = null;
  }

  function handleDebrief(message) {
    activeGuide = null;
    pendingGuide = undefined;
    if (combatBusy()) {
      pendingDebrief = message;
      return;
    }
    freezeCombat();
    showDebrief(debriefView(message));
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
    if (combatActive) {
      return;
    }
    if (phase === "starting") {
      onInvalidStart(reason);
      return;
    }
    toast = reason;
    notify();
  }

  function handleError(error) {
    if (stopped) {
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

  function handleCombatStarted({ scene, fighters, playback: startedPlayback, fow = null }) {
    previewPlayback = null;
    combatRoster = Array.isArray(fighters) ? fighters : [];
    combatFow = fow;
    exploreGate.clear();
    snapExploration();
    activateCombat({ scene, fighters, playback: startedPlayback });
  }

  function hoverAt(point) {
    if (renderer === null || previewPlayback !== null || exitConfirm !== null) {
      hover = null;
      return;
    }
    const cell = renderer.cellAt(point);
    if (combatActive) {
      interactive?.hoverCell(cell);
      return;
    }
    hover = cell;
  }

  function clickAt(point) {
    if (renderer === null || previewPlayback !== null || exitConfirm !== null) {
      return;
    }
    clickCell(renderer.cellAt(point));
  }

  function clickCell(cell) {
    if (exitConfirm !== null) {
      return;
    }
    if (combatActive) {
      interactive?.clickCell(cell);
      return;
    }
    if (exitConfirm !== null || !answering() || !Array.isArray(cell) || cell.length !== 2) {
      return;
    }
    const live = currentLiveState();
    const hero = heroAtCell(live, cell);
    if (hero !== null) {
      chooseHero(hero.id);
      return;
    }
    const intent = intentFor(live, selectedHero, cell, moveMode);
    if (intent === null) {
      toast = "Erre a mezőre most nem tud eljutni.";
      notify();
      return;
    }
    if (intent.type === "move") {
      const exit = exitAt(live, cell);
      if (exit !== null) {
        showExitConfirm(exit, intent);
        return;
      }
    }
    sendIntent(intent);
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

  function rightClickCell(cell) {
    if (exitConfirm !== null) {
      return;
    }
    if (!Array.isArray(cell) || cell.length !== 2) {
      return;
    }
    if (combatActive) {
      const ui = interactive?.state();
      if (ui === null || ui === undefined || ui.answerable !== true) {
        return;
      }
      const direction = directionBetween(combatActorPosition(ui.actor), cell);
      if (direction !== null) {
        interactive?.chooseTurn(direction);
      }
      return;
    }
    if (exitConfirm !== null || !answering()) {
      return;
    }
    sendIntent(rightClickIntent(currentLiveState(), selectedHero, cell));
  }

  function chooseAbility(id) {
    if (combatActive) {
      interactive?.chooseAbility(id);
      return;
    }
    if (id === "enter_combat" && typeof selectedHero === "string") {
      const entry = exploreAbilityBar(currentLiveState() ?? latestState, moveMode).find(
        (candidate) => candidate.id === id,
      );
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

  function chooseWeapon(slot) {
    if (combatActive) {
      interactive?.chooseWeapon(slot);
    }
  }

  function choosePotion(tier, actor = selectedHero) {
    if (combatActive) {
      interactive?.choosePotion(tier);
      return;
    }
    if (typeof actor === "string") {
      drinkPotion(actor, tier);
    }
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

  function ackGuide() {
    if (activeGuide !== null && activeGuide.ack === true) {
      session.guideEvent("ack");
    }
  }

  function guideCellsFor(stateFighters) {
    if (activeGuide === null) {
      return [];
    }
    const cells = (activeGuide.highlight?.cells ?? [])
      .filter((cell) => Array.isArray(cell) && cell.length === 2)
      .map((cell) => [cell[0], cell[1]]);
    const fighterId = activeGuide.highlight?.fighter;
    if (typeof fighterId === "string") {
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

  function playbackAnchoredLive(playbackState, live, anchoredIds) {
    if (live === null || live === undefined || !Array.isArray(live.fighters)) {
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
      if (
        snapshot.alive === fighter.alive &&
        snapshot.conscious === fighter.conscious &&
        snapshot.posture === fighter.posture
      ) {
        return fighter;
      }
      changed = true;
      return {
        ...fighter,
        alive: snapshot.alive,
        conscious: snapshot.conscious,
        posture: snapshot.posture,
      };
    });
    return changed ? { ...live, fighters } : live;
  }

  function tick(now) {
    if (renderer === null) {
      return;
    }
    if (previewPlayback !== null) {
      drainDeferredMessages();
      const state = exploreHudState(previewPlayback.state(), null);
      renderer.draw(state, 1, false, {
        highlight: dialogueSpeakerId,
        selected: null,
        hover: null,
      });
      updateDialogueAnchor();
      if (state.index !== lastHudIndex || missionLog.length !== lastHudLogLength) {
        hud?.update(state, null, missionLog);
        lastHudIndex = state.index;
        lastHudLogLength = missionLog.length;
      }
      return;
    }
    if (combatActive) {
      if (combatPlayback === null || interactive === null) {
        return;
      }
      const tween = interactive.advance(now);
      const fightState = combatPlayback.state();
      const ui = interactive.state();
      const vision = combatVisionSets();
      renderer.draw(fightState, tween, true, {
        selectedId: markerActorId(ui, fightState),
        eligibleIds: ui.eligibleActors,
        path: ui.previewPath,
        hover: ui.hover,
        previewText: ui.previewText,
        seen: vision.seen,
        visible: vision.visible,
        hiddenFighters: hiddenFightersFor(fightState),
        reachCells: ui.reachCells,
        guideCells: guideCellsFor(fightState.fighters),
      });
      if (fightState.log.length > combatLogSeen) {
        missionLog = appendLog(
          missionLog,
          fightState.log.slice(combatLogSeen).map((text) => ({ text })),
        );
        combatLogSeen = fightState.log.length;
      }
      hud?.setSelected(markerActorId(ui, fightState));
      hud?.setEligible(ui.eligibleActors);
      const requestKey =
        ui.request !== null && typeof ui.request === "object"
          ? `${ui.request.request_id ?? ""}|${ui.request.actor ?? ""}`
          : "";
      if (
        fightState.index !== lastHudIndex ||
        missionLog.length !== lastHudLogLength ||
        requestKey !== lastHudRequestKey
      ) {
        hud?.update(fightState, ui.request, missionLog, {
          hidden: hiddenFightersFor(fightState),
        });
        lastHudIndex = fightState.index;
        lastHudLogLength = missionLog.length;
        lastHudRequestKey = requestKey;
      }
      flushDeferredExploreState();
      drainDeferredMessages();
      flushPendingBarks();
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
      tween = pacer.advance(now, factor);
      if (pacer.isFinished()) {
        playing = false;
      }
    }
    const nowMs = clockOffset === null ? latestState?.now_ms : currentServerNow();
    const live = latestState === null ? null : liveExploreState(latestState, nowMs);
    const playbackState = playback.state();
    const shownLive = playing
      ? playbackAnchoredLive(playbackState, live, playback.pendingTransitions())
      : live;
    const state = exploreHudState(playbackState, latestState, nowMs, shownLive);
    const signature = hudSignature(state);
    const hint = hoverHint(live, hover, selectedHero);
    const extras = exploreExtrasFor(latestState, live, hover);
    extras.selected = selectedHero;
    extras.hover = hover;
    extras.highlight = dialogueSpeakerId;
    extras.previewText = hint;
    extras.exits = exploreExitMarkers(latestState);
    extras.guideCells = guideCellsFor(state.fighters);
    renderer.draw(state, tween, false, extras);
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
  }

  function actorName() {
    const actor = selectedHero;
    return latestState?.fighters?.find((fighter) => fighter.id === actor)?.name ?? actor ?? "";
  }

  function state() {
    if (combatActive && interactive !== null) {
      return { ...interactive.state(), ended: null, showClock: true, guide: activeGuide };
    }
    const awaiting = answering();
    const live = currentLiveState();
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
      moveMode,
      ability: "move",
      activeSlot: null,
      bar: awaiting ? exploreAbilityBar(live ?? latestState, moveMode) : [],
      hover: hover === null ? null : [...hover],
      previewPath: null,
      previewText: hoverHint(live, hover, selectedHero),
      toast,
      ended: null,
      status: awaiting ? `Kijelölve: ${actorName()}` : (latestState?.scene?.name ?? previewName),
    };
  }

  function abort() {
    if (stopped || phase === "debrief") {
      return;
    }
    activeGuide = null;
    pendingGuide = undefined;
    session.missionAbort();
    transport.close();
    freezeCombat();
    showDebrief(
      debriefView({
        outcome: "abandoned",
        silver: money.silver,
        gold: money.gold,
        modifiers: [],
        voice: [ABORT_VOICE],
      }),
    );
    notify();
  }

  function stop() {
    if (stopped) {
      return;
    }
    stopped = true;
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
    transport.close();
    cinematic.dispose();
    closeExitConfirm();
    exploreGate.clear();
    combatFow = null;
    combatRoster = [];
    dialogueSpeakerId = null;
    pendingSceneView = null;
    pendingHint = null;
    pendingDialogue = null;
    pendingDebrief = null;
    sceneScreen.classList.remove("is-dialogue");
    pendingBarks.length = 0;
    renderer?.dispose();
    renderer = null;
    portraitIcons.dispose();
    hud = null;
    playback = null;
    pacer = null;
    previewPlayback = null;
    combatPlayback = null;
    queuedExploreEvents.length = 0;
    hideAllPanels();
    bark.hide();
    hideChrome();
  }

  function start() {
    session.on("mission_briefing", handleBriefing);
    unsubscribeGuide = session.on("guide", handleGuide);
    session.on("hint", handleHint);
    session.on("mission_state", handleState);
    session.on("explore_state", handleExploreState);
    session.on("explore_events", handleExploreEvents);
    session.on("scene_view", handleSceneView);
    session.on("bark", handleBark);
    session.on("dialogue_open", handleDialogue);
    session.on("mission_debrief", handleDebrief);
    session.on("invalid", handleInvalid);
    session.on("error", handleError);
    session.on("disconnect", handleDisconnect);
    interactive = createInteractive({
      session,
      playerSide,
      onStarted: handleCombatStarted,
      onUpdate: notify,
      onFow: handleCombatFow,
      onCard: onRollCard,
      onEventStart: onEventSound,
      cinematic,
      getScene3d: () => renderer,
      canPlayCinematic: () => combatActive,
    });
    session.missionStart({ mission: missionId, party, scout, seed });
  }

  return {
    start,
    stop,
    abort,
    tick,
    state,
    hoverAt,
    clickAt,
    clickCell,
    rightClickCell,
    chooseAbility,
    chooseMoveMode,
    chooseWeapon,
    choosePotion,
    clearToast,
    ackGuide,
    rotate,
    getZoom,
    requestExit,
  };
}
