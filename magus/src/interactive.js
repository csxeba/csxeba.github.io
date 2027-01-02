import { createPlayback } from "./playback.js";
import { createSession } from "./session.js";
import { absentFighterIds, createSiegeSpeed, leverActionLabel } from "./siege-model.js";
import { createPacer } from "./pacing.js";
import { createTimeline, beatHoldsCamera } from "./combat-timeline-model.js";
import { hazardAt, hazardTooltip } from "./mission-model.js";
import { cinematicDetailAllowed } from "./cinematic-mode-model.js";
import { hiddenInterveners, intervenerEntries, isIntervener, targetReason } from "./intervener-model.js";
import { descriptorForBeat } from "./interactive-beats.js";
import {
  castAdvance,
  castAllowedCells,
  castAutoChooseTarget,
  castChooseAttribute,
  castChooseTarget,
  castClickCell,
  castFlow,
  castHover,
  castHoverTarget,
  castIntent,
  castSetIntensity,
  castTargetMarkers,
} from "./cast-target-model.js";
import {
  MOVE_MODES,
  abilityBar,
  defaultActiveSlot,
  defendIntent,
  delayIntent,
  drawChoice,
  drinkIntent,
  endRageChoice,
  intentForDoor,
  intentForLever,
  enemyPreview,
  intentForEnemy,
  intentForGround,
  passIntent,
  previewForecast,
  previewPath,
  previewText,
  stepCircles,
  rageChoice,
  reachableCells,
  playedBanner,
  shieldChoice,
  stanceChoice,
  turnIntent,
} from "./decision-model.js";
import { weaponHudModel } from "./weapon-hud-model.js";
import { disabledMap, overlaySheet } from "./character-sheet-model.js";
import {
  cellKey,
  downloadFileName,
  eventData,
  outcomeText, stalemateText,
  sameCell,
  visibleCellKeys,
  visibleFighterAt,
} from "./combat-view-helpers.js";
import {
  formatChance,
  selectAttackSide,
  sideActionFor,
  stepEntryFor,
  withFromCell,
} from "./attack-side-model.js";
import { applyHazardEvents, normalizeHazards } from "./combat-hazards.js";
import { createCastPreviewController } from "./cast-preview-controller.js";
const ABILITIES = new Set(["attack", "charge", "aim", "shield_bash", "disarm"]);
const ACTIVE_ABILITIES = new Set([
  "attack",
  "charge",
  "aim",
  "defend",
  "shield_bash",
  "disarm",
]);
const DIRECTIONS = new Set(["n", "ne", "e", "se", "s", "sw", "w", "nw"]);
export function createInteractive(options) {
  const {
    transport,
    schemas,
    session: providedSession,
    playerSide,
    onStarted = () => {},
    onFighters = () => {},
    onGoals = () => {},
    onUpdate = () => {},
    onFow = () => {},
    onCard = () => {},
    onEventStart = () => {},
    cinematic = null,
    getScene3d = () => null,
    canPlayCinematic = () => true,
    getCinematicDetail = () => "full",
  } = options;
  const ownsSession = providedSession === undefined;
  const session = providedSession ?? createSession(transport, schemas);
  const siegeSpeed = createSiegeSpeed();
  let playback = null;
  let pacer = null;
  let timeline = null;
  let appendedEvents = [];
  let lastStartedIndex = -1;
  let fighters = [];
  let names = new Map();
  let sheets = new Map();
  let request = null;
  let answered = false;
  let localReply = false;
  let paused = false;
  let playing = false;
  let selected = null;
  let viewedActorId = null;
  let eligibleActors = [];
  let moveMode = "walk";
  let ability = "attack";
  let activeSlot = null;
  let hover = null;
  let preview = null;
  let pointer = null;
  let pointerContext = null;
  let attackSide = null;
  let hoverPreview = null;
  let touchSelection = null;
  let toast = null;
  let ended = null;
  let pendingEnd = null;
  let fow = null;
  let lastPaceFactor = 1;
  let cast = null;
  let hazards = [];
  let pendingPotionConfirm = null;
  let roundTrack = { round: null, sawEnemy: false };
  let blindRoundDone = false;
  let notice = false;
  function notify() {
    onUpdate();
  }
  function nameOf(id) {
    return names.get(id) ?? id ?? "—";
  }
  function viewingOther() {
    return (
      request !== null &&
      typeof viewedActorId === "string" &&
      viewedActorId !== request.actor
    );
  }
  function statusText() {
    if (ended !== null) {
      return "■ Vége";
    }
    if (viewingOther()) {
      const viewed = `${nameOf(viewedActorId)} adatait nézed`;
      if (request !== null && paused) {
        return `${viewed} · ${nameOf(request.actor)} dönt`;
      }
      return viewed;
    }
    if (request !== null && paused) {
      return `⏸ ${nameOf(request.actor)} dönt`;
    }
    const playbackState = playing ? playback?.state?.() : null;
    const lastActor = playbackState?.lastEvent?.actor;
    if (typeof lastActor === "string" && playbackState?.fighters?.[lastActor]?.uncontrolled === true) {
      return `${nameOf(lastActor)} elvesztette az uralmát maga felett`;
    }
    return "Harc folyik…";
  }
  function barEntries() {
    if (request === null) {
      return [];
    }
    const actor = fighters.find((fighter) => fighter.id === request.actor);
    const hasPotions = actor !== undefined && actor.potions !== undefined;
    return abilityBar(
      request.options,
      activeSlot,
      moveMode,
      request.weapons,
      hasPotions,
      request.can_exit_combat === true,
    ).map((entry) =>
      ACTIVE_ABILITIES.has(entry.id) ? { ...entry, active: entry.id === ability } : entry,
    );
  }
  function defendEntry() {
    return barEntries().find((candidate) => candidate.id === "defend") ?? null;
  }
  function retreatCellsOf(entry) {
    return Array.isArray(entry?.retreats) ? entry.retreats : [];
  }
  function answerable() {
    return paused && request !== null && !answered;
  }

  function canChooseActor() {
    return paused && request !== null && !answered;
  }

  function playerFighter(id) {
    return fighters.find(
      (fighter) =>
        fighter.id === id && fighter.side === playerSide && !isIntervener(fighter),
    ) ?? null;
  }

  function sheetFor(id) {
    return sheets.get(id) ?? null;
  }

  function characterSheets() {
    const live = playback?.state()?.fighters ?? {};
    return fighters
      .filter((fighter) => fighter.side === playerSide && !isIntervener(fighter))
      .map((fighter) => {
        const current = live[fighter.id] ?? null;
        return {
          id: fighter.id,
          name: fighter.name,
          sheet: overlaySheet(sheetFor(fighter.id), current),
          fighterState:
            current === null ? null : { ...current, disabledMap: disabledMap(current) },
        };
      });
  }

  const castPreview = createCastPreviewController({
    getCast: () => cast,
    setCast: (next) => {
      cast = next;
    },
    getActor: () => request?.actor ?? null,
    isAnswerable: answerable,
    getSession: () => session,
    notify,
  });

  function bannerText() {
    if (ability === "defend" && answerable()) {
      return "Védekező harc: kattints egy hátrálási mezőre, vagy újra a gombra / saját meződre a helyben maradáshoz.";
    }
    return playedBanner(playing ? playback?.state?.().round : null, request);
  }

  function requestActionsLeft() {
    if (Number.isInteger(request?.actions_left)) {
      return request.actions_left;
    }
    if (Number.isInteger(request?.options?.actions_left)) {
      return request.options.actions_left;
    }
    return null;
  }

  function applyFow(message) {
    const value = message?.fow;
    if (
      value !== null &&
      value !== undefined &&
      Array.isArray(value.seen_cells) &&
      Array.isArray(value.visible_cells)
    ) {
      fow = value;
      onFow(value);
    }
  }

  function liveFighters() {
    const state = playback?.state();
    if (state === null || state === undefined) {
      return fighters;
    }
    return fighters.map((fighter) => {
      const current = state.fighters[fighter.id];
      return Array.isArray(current?.pos) ? { ...fighter, position: current.pos } : fighter;
    });
  }

  function livingEnemies() {
    const state = playback?.state();
    return fighters.filter((fighter) => {
      if (fighter.side === playerSide || isIntervener(fighter)) {
        return false;
      }
      const current = state?.fighters?.[fighter.id];
      const alive = current?.alive ?? fighter.alive;
      const conscious = current?.conscious ?? fighter.conscious;
      return alive !== false && conscious !== false;
    });
  }

  function anyEnemyVisible() {
    const enemies = livingEnemies();
    if (enemies.length === 0) {
      return false;
    }
    const visible = visibleCellKeys(fow);
    if (visible === null) {
      return true;
    }
    const state = playback?.state();
    return enemies.some((fighter) => {
      const current = state?.fighters?.[fighter.id];
      const position = current?.pos ?? fighter.position;
      return current?.unseen !== true && Array.isArray(position) && position.length === 2 && visible.has(cellKey(position));
    });
  }

  function updateNotice(round = null) {
    if (Number.isInteger(round)) {
      if (roundTrack.round === null) {
        roundTrack = { round, sawEnemy: roundTrack.sawEnemy };
      } else if (round !== roundTrack.round) {
        if (!roundTrack.sawEnemy) {
          blindRoundDone = true;
        }
        roundTrack = { round, sawEnemy: false };
      }
    }
    const visible = anyEnemyVisible();
    if (visible) {
      roundTrack = { ...roundTrack, sawEnemy: true };
      blindRoundDone = false;
    }
    notice = blindRoundDone && !visible && livingEnemies().length > 1;
  }

  function hiddenFighterIds() {
    const visible = visibleCellKeys(fow);
    const state = playback?.state();
    const hiddenIds = new Set([...absentFighterIds(state), ...hiddenInterveners(state)]);
    if (visible === null) {
      return hiddenIds;
    }
    for (const fighter of fighters) {
      if (fighter.side === playerSide || isIntervener(fighter)) {
        continue;
      }
      const current = state?.fighters?.[fighter.id];
      const position = current?.pos ?? fighter.position;
      if (
        current?.unseen === true ||
        (Array.isArray(position) && position.length === 2 && !visible.has(cellKey(position)))
      ) {
        hiddenIds.add(fighter.id);
      }
    }
    return hiddenIds;
  }

  function onBeat(beat) {
    if (beat.type === "card") {
      onCard(beat.event, names, beat.lifetimeMs);
      return null;
    }
    if (beat.type === "camera_release") {
      cinematic?.releaseCamera?.(getScene3d());
      return null;
    }
    if (beat.type === "cinematic") {
      if (cinematic === null || !canPlayCinematic()) {
        return null;
      }
      const scene3d = getScene3d();
      if (scene3d === null || scene3d === undefined) {
        return null;
      }
      const hidden = hiddenFighterIds();
      const descriptor = descriptorForBeat(beat, liveFighters(), hidden);
      if (descriptor === null || siegeSpeed.isBackground(descriptor, beat.wear)) {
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
      return cinematic.play(descriptor, {
        scene3d,
        holdCamera: beatHoldsCamera(beat),
        hidden,
      });
    }
    return null;
  }

  function chooseCharacter(id) {
    if (!fighters.some((fighter) => fighter.id === id)) {
      return false;
    }
    toast = null;
    if (request === null) {
      selected = id;
      notify();
      return true;
    }
    if (id === request.actor) {
      viewedActorId = request.actor;
      selected = request.actor;
      preview = null;
      notify();
      return true;
    }
    if (eligibleActors.includes(id) && playerFighter(id) !== null) {
      if (!canChooseActor()) {
        return false;
      }
      answered = true;
      preview = null;
      viewedActorId = id;
      selected = id;
      session.selectActor(request.request_id, id);
      notify();
      return true;
    }
    viewedActorId = id;
    selected = id;
    hover = null;
    preview = null;
    notify();
    return true;
  }

  function returnToActor() {
    if (request === null || viewedActorId === request.actor) {
      return false;
    }
    viewedActorId = request.actor;
    selected = request.actor;
    hover = null;
    preview = null;
    notify();
    return true;
  }

  function fighterAt(cell) {
    if (playback === null) {
      return null;
    }
    return visibleFighterAt(fighters, playback.state(), fow, cell, playerSide);
  }

  function playbackPosition(id) {
    const current = playback?.state()?.fighters?.[id];
    if (Array.isArray(current?.pos)) {
      return current.pos;
    }
    const fighter = fighters.find((candidate) => candidate.id === id);
    return Array.isArray(fighter?.position) ? fighter.position : null;
  }

  function activeSideAction() {
    return sideActionFor({
      ability,
      activeSlot,
      weapons: request?.weapons,
      cast,
    });
  }

  function sideMatches(side, targetId, action) {
    return (
      side !== null &&
      action !== null &&
      side.targetId === targetId &&
      side.kind === action.kind &&
      (action.kind !== "power" || side.powerId === action.powerId)
    );
  }

  function updateHoverSide(context = null, target = null, automatic = false) {
    const resolved = target ?? (hover === null ? null : fighterAt(hover));
    if (
      !answerable() ||
      resolved === null ||
      resolved.bystander === true ||
      isIntervener(resolved)
    ) {
      attackSide = null;
      return;
    }
    if (
      resolved.side === playerSide &&
      !(cast !== null && cast.step === "target" && resolved.id !== request.actor)
    ) {
      attackSide = null;
      return;
    }
    const action = activeSideAction();
    if (action === null || request === null) {
      attackSide = null;
      return;
    }
    const entry = stepEntryFor(request.reach, resolved.id, action);
    if (entry === null) {
      attackSide = null;
      return;
    }
    const targetPos = playbackPosition(resolved.id);
    if (targetPos === null) {
      attackSide = null;
      return;
    }
    attackSide = selectAttackSide({
      entry,
      targetId: resolved.id,
      action,
      targetPos,
      pointer: context?.pointer ?? null,
      pointerOrigin: context?.bodyScreenOf?.(resolved.id) ?? null,
      targetScreen:
        context?.targetScreen ??
        (typeof context?.targetScreenOf === "function"
          ? context.targetScreenOf(resolved.id)
          : null),
      screenOf: context?.screenOf ?? null,
      gridDirection: context?.gridDirection ?? null,
      automatic,
    });
  }

  function hoverChancePreview(castView) {
    if (attackSide !== null && attackSide.preview !== null) {
      return attackSide.preview;
    }
    if (
      castView !== null &&
      castView !== undefined &&
      Number.isInteger(castView.hitChance)
    ) {
      return {
        hit_chance: castView.hitChance,
        overhit_chance: castView.overhitChance ?? null,
      };
    }
    return hoverPreview;
  }

  function visibleEnemyIds(live) {
    const visible = visibleCellKeys(fow);
    return fighters
      .filter((fighter) => {
        const current = live[fighter.id];
        return (
          fighter.side !== playerSide &&
          fighter.bystander !== true &&
          !isIntervener(fighter) &&
          current !== undefined &&
          current.alive !== false &&
          current.conscious !== false &&
          current.unseen !== true &&
          Array.isArray(current.pos) &&
          (visible === null || visible.has(cellKey(current.pos)))
        );
      })
      .map((fighter) => fighter.id);
  }

  function stepCircleList(castView) {
    if (!answerable() || castView !== null || playback === null) {
      return [];
    }
    const live = playback.state().fighters;
    return stepCircles(request, live, visibleEnemyIds(live));
  }

  function refreshPreview() {
    hoverPreview = null;
    if (!answerable() || hover === null || ability === "defend") {
      preview = null;
      return;
    }
    const target = fighterAt(hover);
    if (target !== null) {
      if (isIntervener(target)) {
        preview = { path: [], text: targetReason(target), cell: hover };
        hoverPreview = null;
        return;
      }
      if (target.side === playerSide) {
        if (target.id === request.actor) {
          const leverResult = intentForLever(request.options, hover);
          if (leverResult !== null) {
            preview = {
              path: [],
              text:
                leverResult.intent === undefined
                  ? leverResult.reason
                  : leverActionLabel(request.options, hover, request.goals),
              cell: hover,
            };
            return;
          }
        }
        preview = null;
        return;
      }
      if (target.bystander === true) {
        preview = null;
        return;
      }
      const action = activeSideAction();
      const side = sideMatches(attackSide, target.id, action) ? attackSide : null;
      const result = intentForEnemy(
        request.options,
        request.reach,
        ability,
        activeSlot,
        request.weapons,
        target.id,
      );
      const base = enemyPreview(result, request.reach, target.id, hover);
      preview =
        base !== null && side !== null ? { ...base, path: side.path } : base;
      hoverPreview = side?.preview ?? result?.preview ?? null;
      return;
    }
    const leverResult = intentForLever(request.options, hover);
    if (leverResult !== null) {
      preview = {
        path: [],
        text:
          leverResult.intent === undefined
            ? leverResult.reason
            : leverActionLabel(request.options, hover, request.goals),
        cell: hover,
      };
      return;
    }
    const doorResult = intentForDoor(request.options, hover);
    if (doorResult !== null && doorResult.intent !== undefined) {
      preview = { path: [], text: "Ajtó nyitása (szabad)", cell: hover };
      return;
    }
    if (doorResult !== null && typeof doorResult.reason === "string") {
      preview = { path: [], text: doorResult.reason, cell: hover };
      return;
    }
    const forecast = previewForecast(request.reach, moveMode, hover);
    const hazard = hazardAt(hazards, hover);
    const path = previewPath(request.reach, moveMode, hover);
    if (hazard !== null) {
      const parts = [hazardTooltip(hazard), forecast?.warning].filter(
        (part) => typeof part === "string" && part !== "",
      );
      preview = {
        path: path ?? [],
        text: parts.join(" · "),
        cell: hover,
        hazardCells: forecast?.cells ?? [],
      };
      return;
    }
    if (path !== null) {
      const text = previewText(request.reach, moveMode, hover);
      preview = { path, text, cell: hover, hazardCells: forecast?.cells ?? [] };
      return;
    }
    preview = null;
  }

  function send(intent) {
    if (request === null || answered) {
      return;
    }
    answered = true;
    preview = null;
    attackSide = null;
    hoverPreview = null;
    touchSelection = null;
    toast = null;
    session.decide(request.request_id, intent);
    notify();
  }

  function showToast(reason) {
    toast = reason ?? "Most nem választható.";
    notify();
  }

  function handleStarted(message) {
    if (playback !== null) {
      while (playback.step()) {}
      cinematic?.clear?.();
      getScene3d()?.setTimeScale?.(1 / lastPaceFactor);
    }
    fighters = [
      ...(Array.isArray(message.fighters) ? message.fighters : []),
      ...intervenerEntries(message.interveners),
    ];
    siegeSpeed.setFighters(fighters, message.waves);
    names = new Map(fighters.map((fighter) => [fighter.id, fighter.name]));
    sheets = new Map();
    for (const fighter of fighters) {
      if (fighter.character_sheet !== null && fighter.character_sheet !== undefined) {
        sheets.set(fighter.id, fighter.character_sheet);
      }
    }
    playback = createPlayback({ scene: message.scene, fighters, events: [], roundEvents: message.round_events });
    timeline = createTimeline();
    pacer = createPacer({ playback, durationOf: siegeSpeed.durationOf, beats: timeline, onBeat });
    appendedEvents = [];
    lastStartedIndex = -1;
    request = null;
    answered = false;
    localReply = false;
    paused = false;
    playing = false;
    selected = null;
    viewedActorId = null;
    eligibleActors = [];
    ended = null;
    pendingEnd = null;
    fow = null;
    lastPaceFactor = 1;
    castPreview.clear();
    cast = null;
    pendingPotionConfirm = null;
    hazards = normalizeHazards(message.hazards);
    roundTrack = { round: null, sawEnemy: false };
    blindRoundDone = false;
    notice = false;
    cinematic?.clear?.();
    applyFow(message);
    updateNotice(null);
    onStarted({ scene: message.scene, fighters, playback, fow: message.fow ?? null, goals: message.goals, waves: message.waves, round: message.round ?? null });
    notify();
  }

  function addFighters(added) {
    if (!Array.isArray(added) || added.length === 0) {
      return;
    }
    const novel = [];
    for (const fighter of added) {
      if (
        fighter === null ||
        typeof fighter !== "object" ||
        typeof fighter.id !== "string" ||
        names.has(fighter.id)
      ) {
        continue;
      }
      names.set(fighter.id, fighter.name);
      if (fighter.character_sheet !== null && fighter.character_sheet !== undefined) {
        sheets.set(fighter.id, fighter.character_sheet);
      }
      novel.push(fighter);
    }
    if (novel.length === 0) {
      return;
    }
    fighters = [...fighters, ...novel];
    siegeSpeed.addFighters(novel);
    playback?.addFighters?.(novel);
    onFighters(novel);
  }

  function handleEvents(message) {
    applyFow(message);
    addFighters(message.fighters);
    if (!Array.isArray(message.events) || message.events.length === 0) {
      return;
    }
    localReply = false;
    clearLocalChoice();
    hazards = applyHazardEvents(message.events, hazards);
    timeline.add(message.events);
    appendedEvents.push(...message.events);
    siegeSpeed.addEvents(message.events);
    playback.append(message.events);
    updateNotice(null);
    if (!playing) {
      pacer.reset(performance.now());
      playing = true;
      paused = false;
      lastPaceFactor = paceFactor();
    }
    notify();
  }

  function clearLocalChoice() {
    castPreview.clear();
    cast = null;
    pendingPotionConfirm = null;
    preview = null;
    hover = null;
    pointer = null;
    pointerContext = null;
    attackSide = null;
    hoverPreview = null;
    touchSelection = null;
    ability = "attack";
  }

  function handleRequest(message) {
    applyFow(message);
    addFighters(message.fighters);
    if (Array.isArray(message.goals)) {
      onGoals(message.goals);
    }
    siegeSpeed.addWaves(message.waves);
    if (
      typeof message.actor === "string" &&
      message.character_sheet !== null &&
      message.character_sheet !== undefined
    ) {
      sheets.set(message.actor, message.character_sheet);
    }
    for (const entry of Array.isArray(message.live) ? message.live : []) {
      const sheet = sheets.get(entry.id);
      if (sheet !== undefined && entry.combat_values !== undefined) {
        sheets.set(entry.id, { ...sheet, combat_values: entry.combat_values });
      }
    }
    playback?.sync(message.live);
    request = message;
    toast = null;
    localReply = answered;
    answered = false;
    clearLocalChoice();
    if (Array.isArray(message.hazards)) {
      hazards = normalizeHazards(message.hazards);
    }
    activeSlot = defaultActiveSlot(message);
    eligibleActors = Array.isArray(message.eligible_actors) ? [...message.eligible_actors] : [];
    selected = message.actor;
    viewedActorId = message.actor;
    updateNotice(message.round);
    if (!playing) {
      paused = true;
    }
    notify();
  }

  function handleInvalid(message) {
    if (request === null || message.request_id !== request.request_id) {
      return;
    }
    answered = false;
    localReply = false;
    viewedActorId = request.actor;
    selected = request.actor;
    toast = typeof message.reason === "string" ? message.reason : "Érvénytelen döntés.";
    notify();
  }

  function handleEnd(message) {
    pendingEnd = message;
    if (playing) {
      return;
    }
    revealEnd();
  }

  function revealEnd() {
    const message = pendingEnd;
    pendingEnd = null;
    if (message === null) {
      return;
    }
    playing = false;
    paused = false;
    request = null;
    selected = null;
    viewedActorId = null;
    eligibleActors = [];
    hover = null;
    preview = null;
    castPreview.clear();
    cast = null;
    hazards = [];
    roundTrack = { round: null, sawEnemy: false };
    blindRoundDone = false;
    notice = false;
    toast = null;
    ended = {
      outcome: message.outcome,
      fight: message.fight,
      banner: outcomeText(message.outcome, fighters),
      fileName: downloadFileName(message.fight),
    };
    notify();
  }

  function handleServerError(message) {
    const reason =
      typeof message?.reason === "string" && message.reason !== ""
        ? message.reason
        : "Váratlan hiba történt.";
    toast = reason;
    answered = false;
    localReply = false;
    castPreview.clear();
    cast = null;
    pendingPotionConfirm = null;
    if (request !== null) {
      viewedActorId = request.actor;
      selected = request.actor;
    }
    if (playing) {
      finish();
      return;
    }
    paused = request !== null;
    notify();
  }

  function handleError(error) {
    if (error?.serverError === true) {
      return;
    }
    toast = error?.message ?? "A munkamenet hibába futott.";
    notify();
  }

  const unsubscribers = [
    session.on("started", handleStarted),
    session.on("events", handleEvents),
    session.on("decision_request", handleRequest),
    session.on("cast_preview", castPreview.handle),
    session.on("invalid", handleInvalid),
    session.on("end", handleEnd),
    session.on("server_error", handleServerError),
    session.on("error", handleError),
  ];

  function finish() {
    playing = false;
    if (pendingEnd !== null) {
      revealEnd();
      return;
    }
    paused = request !== null;
    notify();
  }

  function restart(now) {
    if (pacer !== null) {
      pacer.reset(now);
    }
    lastPaceFactor = paceFactor();
  }

  function paceFactor() {
    const scale = getScene3d()?.getTimeScale?.();
    return Number.isFinite(scale) && scale > 0 && scale !== 1 ? 1 / scale : 1;
  }

  function advance(now) {
    if (!playing) {
      return 1;
    }
    const nextFactor = paceFactor();
    if (nextFactor !== lastPaceFactor) {
      pacer.retime(now, lastPaceFactor, nextFactor);
      getScene3d()?.setTimeScale?.(1 / nextFactor);
      lastPaceFactor = nextFactor;
    }
    const tween = pacer.advance(now, nextFactor);
    const index = playback.state().index;
    while (lastStartedIndex < index) {
      lastStartedIndex += 1;
      onEventStart(appendedEvents[lastStartedIndex]);
    }
    if (pacer.isFinished()) {
      finish();
      return 1;
    }
    return tween;
  }

  function flush() {
    if (!playing) {
      return 1;
    }
    while (playback.step()) {}
    lastStartedIndex = playback.state().index;
    cinematic?.clear?.();
    getScene3d()?.setTimeScale?.(1 / lastPaceFactor);
    finish();
    return 1;
  }

  function castContext() {
    return {
      fighters: liveFighters(),
      playerSide,
      actorId: request?.actor ?? null,
      actorName: request?.actor === null || request?.actor === undefined ? null : nameOf(request.actor),
    };
  }

  function castState() {
    if (cast === null) {
      return null;
    }
    const option = cast.option;
    let hint = cast.hint;
    if (cast.step === "attribute") {
      hint = hint ?? "Válassz tulajdonságot.";
    } else if (cast.step === "target") {
      hint =
        hint ??
        (option.target.startsWith("ally") || option.target === "self_or_ally_touch"
          ? "Válassz szövetségest."
          : "Válassz célpontot.");
    } else if (cast.step === "cell") {
      hint = hint ?? "Válassz mezőt.";
    }
    return {
      step: cast.step,
      power: option.power,
      name: option.name,
      intensity: cast.intensity,
      attribute: cast.attribute,
      attributes: option.attributes.map((entry) => ({ ...entry })),
      target: option.target,
      targets: option.targets.map((entry) => ({ ...entry })),
      allowedCells: castAllowedCells(cast).map((entry) => [entry[0], entry[1]]),
      cells: castAllowedCells(cast).map((entry) => [entry[0], entry[1]]),
      hover: Array.isArray(cast.hover) ? [cast.hover[0], cast.hover[1]] : null,
      areaCells: cast.areaCells.map((entry) => [entry[0], entry[1]]),
      affected: cast.affected.map((entry) => ({ ...entry })),
      affectedIds: [...cast.affectedIds],
      harmful: cast.harmful === true,
      hitChance: cast.hitChance,
      overhitChance: cast.overhitChance ?? null,
      resistChance: cast.resistChance,
      needsConfirm: cast.needsConfirm === true,
      confirming: cast.confirming === true,
      reason: cast.reason ?? null,
      hint,
      targetMarkers: castTargetMarkers(cast),
    };
  }

  function finishCastIfReady(fromCell = null) {
    castPreview.clear();
    if (cast === null || cast.step !== "ready") {
      notify();
      return false;
    }
    if (typeof cast.reason === "string" && cast.reason !== "") {
      showToast(cast.reason);
      return false;
    }
    const intent = fromCell === null ? castIntent(cast) : withFromCell(castIntent(cast), fromCell);
    cast = null;
    send(intent);
    return true;
  }

  function hoverCell(cell, context = null) {
    pointerContext = context;
    if (context?.pointer !== null && context?.pointer !== undefined) pointer = context.pointer;
    if (context?.touch !== true && context?.pointer !== null && context?.pointer !== undefined) {
      touchSelection = null;
    }
    hover = Array.isArray(cell) && cell.length === 2 ? [cell[0], cell[1]] : null;
    if (cast !== null && answerable()) {
      if (cast.step === "cell") {
        cast = castHover(cast, hover, castContext());
        castPreview.schedule();
        preview = null;
        attackSide = null;
        hoverPreview = null;
        return;
      }
      if (cast.step === "target") {
        attackSide = null;
        hoverPreview = null;
        if (hover === null) {
          cast = castHoverTarget(cast, null, null);
          cast = { ...cast, hover: null, hint: null };
          castPreview.clear();
        } else {
          const target = fighterAt(hover);
          if (target === null) {
            cast = castHoverTarget(cast, null, null);
            cast = { ...cast, hover, hint: null };
            castPreview.clear();
          } else {
            const entry = cast.option.targets.find((candidate) => candidate.id === target.id) ?? null;
            const hint = isIntervener(target)
              ? targetReason(target)
              : entry === null
                ? null
                : entry.enabled === true
                  ? target.name
                  : (entry.reason ?? target.name);
            cast = castHoverTarget(cast, target.id, hint);
            cast = { ...cast, hover };
            updateHoverSide(context, target);
            castPreview.schedule();
          }
        }
        preview = null;
        return;
      }
    }
    updateHoverSide(context);
    refreshPreview();
  }

  function clickCell(cell, context = null) {
    if (!Array.isArray(cell) || cell.length !== 2) {
      return;
    }
    if (context?.pointer !== null && context?.pointer !== undefined) {
      pointer = context.pointer;
    }
    const touch = context?.touch === true;
    if (cast !== null && answerable()) {
      if (cast.step === "target") {
        const target = fighterAt(cell);
        if (target === null) {
          showToast("Válassz célpontot a kijelöltek közül.");
          return;
        }
        if (isIntervener(target)) {
          showToast(targetReason(target));
          return;
        }
        const entry = cast.option.targets.find((candidate) => candidate.id === target.id) ?? null;
        if (entry === null) {
          if (target.side !== playerSide) {
            showToast("Ez az ellenfél még nem vesz részt a harcban.");
          } else {
            showToast("Válassz célpontot a kijelöltek közül.");
          }
          return;
        }
        if (entry.enabled !== true) {
          showToast(entry.reason ?? "Ez a célpont most nem választható.");
          return;
        }
        if (touch) {
          const key = `cast:${cast.option.power}:${target.id}`;
          if (touchSelection !== key) {
            hover = [cell[0], cell[1]];
            cast = castHoverTarget(cast, target.id, target.name);
            cast = { ...cast, hover: [cell[0], cell[1]] };
            updateHoverSide(null, target, true);
            touchSelection = key;
            castPreview.schedule();
            notify();
            return;
          }
          touchSelection = null;
        }
        const action = activeSideAction();
        if (!sideMatches(attackSide, target.id, action)) {
          updateHoverSide(touch ? null : context, target, touch);
        }
        const fromCell = sideMatches(attackSide, target.id, action)
          ? attackSide.cell.dest
          : null;
        const lowers =
          Number.isInteger(entry.max_intensity) &&
          entry.max_intensity >= 1 &&
          entry.max_intensity < cast.intensity;
        const raises =
          Number.isInteger(entry.min_intensity) && entry.min_intensity > cast.intensity;
        if (cast.hoverTarget !== target.id) {
          cast = castHoverTarget(cast, target.id, target.name);
          cast = { ...cast, hover: [cell[0], cell[1]] };
        }
        if (!lowers && !raises && typeof cast.reason === "string" && cast.reason !== "") {
          showToast(cast.reason);
          return;
        }
        const beforeIntensity = cast.intensity;
        cast = castChooseTarget(cast, target.id);
        const nextIntensity = cast.intensity;
        const adjusted = nextIntensity !== beforeIntensity;
        if (cast.step !== "ready") {
          castPreview.schedule();
        }
        const finished = finishCastIfReady(fromCell);
        if (adjusted && finished) {
          showToast(`A célpont miatt az erősség ${nextIntensity} lett.`);
        }
        return;
      }
      if (cast.step === "cell") {
        if (
          sameCell(cast.hover, cell) &&
          typeof cast.reason === "string" &&
          cast.reason !== ""
        ) {
          showToast(cast.reason);
          return;
        }
        const next = castClickCell(cast, cell, castContext());
        if (next !== cast) {
          cast = next;
          if (cast.step === "ready") {
            finishCastIfReady();
          } else {
            castPreview.schedule();
            notify();
          }
        }
        return;
      }
      return;
    }
    const target = fighterAt(cell);
    if (target !== null && isIntervener(target)) {
      showToast(targetReason(target));
      return;
    }
    if (target !== null && target.bystander === true) {
      showToast("Erre most nem lehet támadni.");
      return;
    }
    if (ability === "defend" && answerable()) {
      if (target !== null && target.side === playerSide && target.id !== request.actor) {
        chooseCharacter(target.id);
        return;
      }
      const retreat = retreatCellsOf(defendEntry()).find((candidate) => sameCell(candidate, cell));
      send(defendIntent(retreat === undefined ? null : [cell[0], cell[1]]));
      return;
    }
    if (target !== null && target.side === playerSide) {
      if (answerable() && target.id === request.actor) {
        const leverResult = intentForLever(request.options, cell);
        if (leverResult?.intent !== undefined) {
          send(leverResult.intent);
          return;
        }
        if (leverResult !== null) {
          showToast(leverResult.reason ?? "A kart most nem lehet meghúzni.");
          return;
        }
      }
      chooseCharacter(target.id);
      return;
    }
    if (!answerable()) {
      if (ended === null) {
        showToast("Az előző cselekvés még tart, várj egy pillanatot.");
      }
      return;
    }
    if (target !== null) {
      const action = activeSideAction();
      if (touch) {
        const key = `attack:${action?.kind ?? ""}:${action?.powerId ?? ""}:${target.id}`;
        if (touchSelection !== key) {
          hover = [cell[0], cell[1]];
          touchSelection = key;
          updateHoverSide(null, target, true);
          refreshPreview();
          notify();
          return;
        }
        touchSelection = null;
      }
      if (!sideMatches(attackSide, target.id, action)) {
        updateHoverSide(touch ? null : context, target, touch);
      }
      const result = intentForEnemy(
        request.options,
        request.reach,
        ability,
        activeSlot,
        request.weapons,
        target.id,
      );
      if (result.intent !== undefined && result.intent !== null) {
        let intent = result.intent;
        if (sideMatches(attackSide, target.id, action)) {
          intent = withFromCell(intent, attackSide.cell.dest);
        }
        send(intent);
      } else {
        showToast(result.reason ?? "Erre most nem lehet támadni.");
      }
      return;
    }
    const leverResult = intentForLever(request.options, cell);
    if (leverResult?.intent !== undefined) {
      send(leverResult.intent);
      return;
    }
    if (leverResult !== null) {
      showToast(leverResult.reason ?? "A kart most nem lehet meghúzni.");
      return;
    }
    const doorResult = intentForDoor(request.options, cell);
    if (doorResult !== null && doorResult.intent !== undefined) {
      send(doorResult.intent);
      return;
    }
    if (doorResult !== null && typeof doorResult.reason === "string") {
      showToast(doorResult.reason);
      return;
    }
    const intent = intentForGround(request.reach, moveMode, cell);
    if (intent !== null) {
      send(intent);
      return;
    }
    if (doorResult !== null) {
      showToast(doorResult.reason ?? "Ezt az ajtót most nem lehet kinyitni.");
      return;
    }
    showToast("Erre a mezőre most nem tud eljutni.");
  }

  function chooseAbility(id) {
    if (!answerable()) {
      return;
    }
    if (id === "move" || id === "power") {
      return;
    }
    const entry = barEntries().find((candidate) => candidate.id === id);
    if (entry === undefined) {
      return;
    }
    if (id === "pass") {
      if (!entry.enabled) {
        showToast(entry.reason);
        return;
      }
      send(passIntent());
      return;
    }
    if (id === "delay") {
      if (!entry.enabled) {
        showToast(entry.reason);
        return;
      }
      send(delayIntent());
      return;
    }
    if (id === "defend") {
      if (!entry.enabled) {
        showToast(entry.reason);
        return;
      }
      if (ability === "defend" || retreatCellsOf(entry).length === 0) {
        send(defendIntent());
        return;
      }
      ability = "defend";
      preview = null;
      toast = null;
      notify();
      return;
    }
    if (id === "exit_combat") {
      if (!entry.enabled) {
        showToast(entry.reason);
        return;
      }
      send({ kind: "exit_combat" });
      return;
    }
    if (!ABILITIES.has(id)) {
      return;
    }
    if (!entry.enabled) {
      showToast(entry.reason);
      return;
    }
    ability = id;
    toast = null;
    attackSide = null;
    hoverPreview = null;
    updateHoverSide(pointerContext);
    if (hover !== null) {
      refreshPreview();
    }
    notify();
  }

  function chooseMoveMode(mode) {
    if (!MOVE_MODES.has(mode) || request === null || !answerable()) {
      return;
    }
    moveMode = mode;
    toast = null;
    refreshPreview();
    notify();
  }

  function applyChoice(choice) {
    if (choice.reason !== null) {
      showToast(choice.reason);
      return false;
    }
    send(choice.intent);
    return true;
  }

  function chooseDraw(slot, offSlot = null) {
    if (!answerable()) {
      return false;
    }
    const choice = drawChoice(request.options, slot, offSlot);
    if (choice.reason === null) {
      activeSlot = slot;
    }
    return applyChoice(choice);
  }

  function chooseStance(stance, defenceSlot) {
    return answerable() && applyChoice(stanceChoice(request.options, stance, defenceSlot));
  }

  function chooseRage() {
    if (!answerable()) {
      return false;
    }
    const choice =
      request.options?.rage?.active === true
        ? endRageChoice(request.options)
        : rageChoice(request.options);
    return applyChoice(choice);
  }

  function chooseShield(action, amount) {
    return answerable() && applyChoice(shieldChoice(request.options, action, amount));
  }

  function chooseTurn(direction) {
    if (!answerable() || !DIRECTIONS.has(direction)) {
      return;
    }
    toast = null;
    send(turnIntent(direction));
  }

  function choosePotion(tier) {
    if (!answerable()) {
      return false;
    }
    const entry = barEntries().find((candidate) => candidate.id === "potion");
    const option = entry?.tiers.find((candidate) => candidate.tier === tier);
    if (option === undefined) {
      return false;
    }
    if (!option.legal) {
      showToast(option.reason);
      return false;
    }
    if (
      option.lethal === true &&
      typeof option.warning === "string" &&
      option.warning !== ""
    ) {
      if (pendingPotionConfirm !== tier) {
        pendingPotionConfirm = tier;
        showToast(option.warning);
        return false;
      }
      pendingPotionConfirm = null;
    } else {
      pendingPotionConfirm = null;
    }
    toast = null;
    send(drinkIntent(tier));
    return true;
  }

  function choosePower(powerId, intensity = null, attribute = null) {
    if (!answerable()) {
      return false;
    }
    const options = Array.isArray(request.options?.powers) ? request.options.powers : [];
    const option =
      options.find((entry) => entry?.power === powerId || entry?.id === powerId) ?? null;
    if (option === null) {
      showToast("Ez a képesség most nem használható.");
      return false;
    }
    if (option.enabled !== true) {
      showToast(option.reason ?? "Ez a képesség most nem használható.");
      return false;
    }
    const maxIntensity =
      Number.isInteger(option.max_intensity) && option.max_intensity > 0
        ? option.max_intensity
        : 1;
    if (intensity !== null && (!Number.isInteger(intensity) || intensity < 1)) {
      showToast("Ez a képesség most nem használható.");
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
        showToast(
          attributeOption?.reason ??
            option.reason ??
            "Ez a képesség most nem használható.",
        );
        return false;
      }
      flow = castChooseAttribute(flow, attribute);
    }
    const beforeTarget = flow.intensity;
    flow = castAutoChooseTarget(flow, request?.actor);
    const targetLowered = flow.intensity < beforeTarget;
    const nextIntensity = flow.intensity;
    const lowered = nextIntensity < beforeAttribute;
    const loweredText = targetLowered
      ? `A célpont miatt az erősség ${nextIntensity} lett.`
      : lowered
        ? `A tulajdonság miatt az erősség ${nextIntensity} lett.`
        : null;
    castPreview.clear();
    cast = flow;
    toast = null;
    preview = null;
    hover = null;
    if (cast.step === "ready") {
      const finished = finishCastIfReady();
      if (finished && loweredText !== null) {
        showToast(loweredText);
      }
      return true;
    }
    if (loweredText !== null) {
      showToast(loweredText);
    } else {
      notify();
    }
    return true;
  }

  function chooseCastAttribute(attributeId) {
    if (cast === null || cast.step !== "attribute" || !answerable()) {
      return false;
    }
    const attribute = cast.option.attributes.find((entry) => entry.id === attributeId) ?? null;
    if (attribute === null || attribute.enabled !== true) {
      showToast(attribute?.reason ?? "Ez a tulajdonság most nem választható.");
      return false;
    }
    const beforeIntensity = cast.intensity;
    cast = castChooseAttribute(cast, attributeId);
    const beforeTarget = cast.intensity;
    cast = castAutoChooseTarget(cast, request?.actor);
    const targetLowered = cast.intensity < beforeTarget;
    const nextIntensity = cast.intensity;
    const lowered = nextIntensity < beforeIntensity;
    const loweredText = targetLowered
      ? `A célpont miatt az erősség ${nextIntensity} lett.`
      : lowered
        ? `A tulajdonság miatt az erősség ${nextIntensity} lett.`
        : null;
    if (cast.step === "ready") {
      const finished = finishCastIfReady();
      if (finished && loweredText !== null) {
        showToast(loweredText);
      }
      return true;
    }
    if (loweredText !== null) {
      showToast(loweredText);
    } else {
      notify();
    }
    return true;
  }

  function cancelCast() {
    if (cast === null) {
      return false;
    }
    castPreview.clear();
    cast = null;
    toast = null;
    preview = null;
    hover = null;
    notify();
    return true;
  }

  function clearToast() {
    if (toast === null) {
      return;
    }
    toast = null;
    notify();
  }

  function start({ scene, seed }) {
    if (ownsSession) {
      session.start({ scene, seed, playerSide });
    }
  }

  function stop() {
    playing = false;
    for (const unsubscribe of unsubscribers.splice(0)) {
      if (typeof unsubscribe === "function") {
        unsubscribe();
      }
    }
    if (!ownsSession) {
      return;
    }
    if (ended === null) {
      session.abort();
    }
    transport.close?.();
  }

  function state() {
    const actionsLeft = requestActionsLeft();
    const canAct = answerable();
    const viewedId = viewedActorId ?? request?.actor ?? null;
    const weaponHud =
      request === null
        ? null
        : weaponHudModel(request, sheetFor(request.actor) ?? sheetFor(viewedId), {
            viewedIsActor: true,
            answerable: canAct,
          });
    const castView = castState();
    const sideView =
      attackSide === null
        ? null
        : {
            targetId: attackSide.targetId,
            kind: attackSide.kind,
            power: attackSide.powerId,
            from: [...attackSide.cell.dest],
            path: attackSide.path.map((cell) => [cell[0], cell[1]]),
            direction: attackSide.direction,
            cursor: attackSide.cursor,
          };
    return {
      ready: playback !== null,
      request,
      requestId: request?.request_id ?? null,
      actor: request?.actor ?? null,
      round: request?.round ?? null,
      pass: request?.pass ?? null,
      actionsLeft,
      actions_left: actionsLeft,
      defending: request?.options?.defending ?? null,
      selected: viewedActorId ?? selected,
      viewedActorId,
      viewingOther: viewingOther(),
      viewReturnLabel: viewingOther() ? `Vissza: ${nameOf(request.actor)}` : null,
      eligibleActors: [...eligibleActors],
      actionLocked: false,
      banner: bannerText(),
      notice,
      stalemate: stalemateText(request?.stalemate_rounds_left),
      paused,
      playing,
      answerable: canAct,
      answered,
      localReply,
      canExitCombat: request?.can_exit_combat === true,
      weaponHud,
      moveMode,
      ability,
      activeSlot,
      bar: barEntries(),
      hover: hover === null ? null : [...hover],
      pointer: pointer === null ? null : { x: pointer.x, y: pointer.y },
      attackSide: sideView,
      chanceLabel: formatChance(hoverChancePreview(castView)),
      cursor: attackSide === null ? null : attackSide.cursor,
      previewPath:
        attackSide !== null
          ? attackSide.path.map((cell) => [cell[0], cell[1]])
          : castView === null
            ? (preview?.path ?? null)
            : null,
      previewHazardCells: preview?.hazardCells ?? [],
      previewText:
        castView === null
          ? (preview?.text ?? null)
          : (castView.hint ?? null),
      reachCells:
        !answerable() || castView !== null
          ? []
          : ability === "defend"
            ? retreatCellsOf(defendEntry())
            : reachableCells(request.reach, moveMode),
      stepCircles: stepCircleList(castView),
      cast: castView,
      hazards: hazards.map((hazard) => ({
        ...hazard,
        cells: hazard.cells.map((cell) => [cell[0], cell[1]]),
      })),
      toast,
      ended,
      status: statusText(),
    };
  }

  return {
    start,
    restart,
    advance,
    flush,
    hoverCell,
    clickCell,
    chooseCharacter,
    returnToActor,
    chooseAbility,
    chooseMoveMode,
    chooseDraw,
    chooseStance,
    chooseRage,
    chooseShield,
    chooseTurn,
    choosePotion,
    choosePower,
    chooseCastAttribute,
    cancelCast,
    clearToast,
    sheetFor,
    characterSheets,
    stop,
    state,
  };
}
