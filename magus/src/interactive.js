import { createPlayback } from "./playback.js";
import { createSession } from "./session.js";
import { eventDuration } from "./anim-model.js";
import { createPacer } from "./pacing.js";
import { createTimeline, beatHoldsCamera } from "./combat-timeline-model.js";
import { hazardAt, hazardTooltip } from "./mission-model.js";
import {
  attackCinematic,
  damageCinematic,
  feintDamage,
  initiativeCinematic,
} from "./attack-cinematic-model.js";
import { cinematicFor, powerCinematic, powerResistCinematic } from "./dice-cinematic-model.js";
import { cinematicDetailAllowed } from "./cinematic-mode-model.js";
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
  castIntent,
  castPreviewIntensity,
  castPreviewMatches,
  castSetIntensity,
  castTargetMarkers,
} from "./cast-target-model.js";
import {
  MOVE_MODES,
  abilityBar,
  defaultActiveSlot,
  defendIntent,
  delayIntent,
  drawIntent,
  drinkIntent,
  intentForDoor,
  intentForLever,
  enemyPreview,
  intentForEnemy,
  intentForGround,
  passIntent,
  previewPath,
  previewText,
  stepCircles,
  rageIntent,
  reachableCells,
  requestBanner,
  stanceIntent,
  turnIntent,
} from "./decision-model.js";
import { weaponHudModel } from "./weapon-hud-model.js";
import { disabledMap, overlaySheet } from "./character-sheet-model.js";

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

function eventData(event) {
  return event?.data !== null && typeof event?.data === "object" ? event.data : {};
}

function cellKey(cell) {
  return `${cell[0]},${cell[1]}`;
}

function sameCell(left, right) {
  return left[0] === right[0] && left[1] === right[1];
}

let visibleCacheSource = null;
let visibleCache = null;

function visibleCellKeys(fow) {
  if (fow === visibleCacheSource) {
    return visibleCache;
  }
  visibleCacheSource = fow;
  visibleCache =
    fow === null || fow === undefined || !Array.isArray(fow.visible_cells)
      ? null
      : new Set(fow.visible_cells.map(cellKey));
  return visibleCache;
}

export function visibleFighterAt(fighters, state, fow, cell, playerSide) {
  const visible = visibleCellKeys(fow);
  let found = null;
  for (const fighter of fighters) {
    const current = state?.fighters?.[fighter.id];
    if (current?.alive === false || current?.conscious === false) {
      continue;
    }
    const position = current?.pos ?? fighter.position;
    if (
      position === null ||
      position === undefined ||
      position.length !== 2 ||
      !sameCell(position, cell)
    ) {
      continue;
    }
    if (
      fighter.side !== playerSide &&
      (current?.unseen === true || (visible !== null && !visible.has(cellKey(position))))
    ) {
      continue;
    }
    found = fighter;
  }
  return found;
}

function sideMembers(fighters, side) {
  return fighters
    .filter((fighter) => fighter.side === side && fighter.bystander !== true)
    .map((fighter) => fighter.name);
}

function outcomeText(outcome, fighters) {
  const rounds = outcome?.rounds;
  if (outcome?.kind === "win") {
    const names = sideMembers(fighters, outcome.winner);
    const label = names.length > 0 ? names.join(", ") : outcome.winner;
    return `${label} győzött (${rounds}. kör)`;
  }
  if (outcome?.kind === "draw") {
    return `döntetlen (${rounds}. kör)`;
  }
  if (outcome?.kind === "surrender") {
    return `Az ellenfél megadta magát! (${rounds}. kör)`;
  }
  if (outcome?.kind === "exited") {
    return `kilépés a harcból (${rounds}. kör)`;
  }
  return `nem dőlt el (${rounds} kör alatt)`;
}

function downloadFileName(fight) {
  const scene = fight?.scene?.id ?? "harc";
  const seed = fight?.seed ?? 0;
  return `magus-harc-${scene}-seed-${seed}.json`;
}

export function createInteractive(options) {
  const {
    transport,
    schemas,
    session: providedSession,
    playerSide,
    onStarted = () => {},
    onFighters = () => {},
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
  let toast = null;
  let ended = null;
  let pendingEnd = null;
  let fow = null;
  let lastPaceFactor = 1;
  let cast = null;
  let castPreviewTimer = null;
  let castPreviewKey = null;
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
    return fighters.find((fighter) => fighter.id === id && fighter.side === playerSide) ?? null;
  }

  function sheetFor(id) {
    return sheets.get(id) ?? null;
  }

  function characterSheets() {
    const live = playback?.state()?.fighters ?? {};
    return fighters
      .filter((fighter) => fighter.side === playerSide)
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

  function scheduleCastPreview() {
    const flow = cast;
    const actor = request?.actor ?? null;
    const pick = castPreviewSelector(flow);
    if (
      pick === null ||
      typeof actor !== "string" ||
      actor === "" ||
      !answerable() ||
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
        cast === null ||
        cast.option.power !== power ||
        castPreviewIntensity(cast) !== intensity ||
        request?.actor !== actor ||
        castPreviewKey !== key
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

  function handleCastPreview(message) {
    if (
      cast === null ||
      request === null ||
      typeof message?.actor !== "string" ||
      message.actor !== request.actor ||
      !castPreviewMatches(cast, message)
    ) {
      return;
    }
    cast = castApplyPreview(cast, message);
    notify();
  }

  function bannerText() {
    if (ability === "defend" && answerable()) {
      return "Védekező harc: kattints egy hátrálási mezőre, vagy újra a gombra / saját meződre a helyben maradáshoz.";
    }
    return requestBanner(request);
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
      if (fighter.side === playerSide) {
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
    const hiddenIds = new Set();
    if (visible === null) {
      return hiddenIds;
    }
    const state = playback?.state();
    for (const fighter of fighters) {
      if (fighter.side === playerSide) {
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

  function descriptorForBeat(beat, live, hidden = hiddenFighterIds()) {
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
        hidden,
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

  function visibleEnemyIds(live) {
    const visible = visibleCellKeys(fow);
    return fighters
      .filter((fighter) => {
        const current = live[fighter.id];
        return (
          fighter.side !== playerSide &&
          fighter.bystander !== true &&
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
    if (!answerable() || hover === null || ability === "defend") {
      preview = null;
      return;
    }
    const target = fighterAt(hover);
    if (target !== null) {
      if (target.side === playerSide) {
        if (target.id === request.actor) {
          const leverResult = intentForLever(request.options, hover);
          if (leverResult !== null) {
            preview = {
              path: [],
              text: leverResult.intent === undefined ? leverResult.reason : "Kar meghúzása",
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
      const result = intentForEnemy(
        request.options,
        request.reach,
        ability,
        activeSlot,
        request.weapons,
        target.id,
      );
      preview = enemyPreview(result, request.reach, target.id, hover);
      return;
    }
    const leverResult = intentForLever(request.options, hover);
    if (leverResult !== null) {
      preview = {
        path: [],
        text: leverResult.intent === undefined ? leverResult.reason : "Kar meghúzása",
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
    const hazard = hazardAt(hazards, hover);
    if (hazard !== null) {
      const path = previewPath(request.reach, moveMode, hover);
      preview = {
        path: path ?? [],
        text: hazardTooltip(hazard),
        cell: hover,
      };
      return;
    }
    const path = previewPath(request.reach, moveMode, hover);
    if (path !== null) {
      const text = previewText(request.reach, moveMode, hover);
      preview = { path, text, cell: hover };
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
    toast = null;
    session.decide(request.request_id, intent);
    notify();
  }

  function showToast(reason) {
    toast = reason ?? "Most nem választható.";
    notify();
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

  function applyHazardEvents(events) {
    if (!Array.isArray(events) || events.length === 0) {
      return;
    }
    let next = [...hazards];
    for (const event of events) {
      const data = event?.data !== null && typeof event?.data === "object" ? event.data : {};
      if (event?.type === "hazard_start") {
        const entry = normalizeHazards([data])[0];
        if (entry !== undefined && entry.id !== "") {
          next = [...next.filter((hazard) => hazard.id !== entry.id), entry];
        }
      } else if (event?.type === "hazard_end" && typeof data.id === "string") {
        next = next.filter((hazard) => hazard.id !== data.id);
      }
    }
    hazards = next;
  }

  function handleStarted(message) {
    if (playback !== null) {
      while (playback.step()) {}
      cinematic?.clear?.();
      getScene3d()?.setTimeScale?.(1 / lastPaceFactor);
    }
    fighters = Array.isArray(message.fighters) ? message.fighters : [];
    names = new Map(fighters.map((fighter) => [fighter.id, fighter.name]));
    sheets = new Map();
    for (const fighter of fighters) {
      if (fighter.character_sheet !== null && fighter.character_sheet !== undefined) {
        sheets.set(fighter.id, fighter.character_sheet);
      }
    }
    playback = createPlayback({ scene: message.scene, fighters, events: [] });
    timeline = createTimeline();
    pacer = createPacer({ playback, durationOf: eventDuration, beats: timeline, onBeat });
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
    clearCastPreviewTimer();
    cast = null;
    pendingPotionConfirm = null;
    hazards = normalizeHazards(message.hazards);
    roundTrack = { round: null, sawEnemy: false };
    blindRoundDone = false;
    notice = false;
    cinematic?.clear?.();
    applyFow(message);
    updateNotice(null);
    onStarted({ scene: message.scene, fighters, playback, fow: message.fow ?? null });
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
    applyHazardEvents(message.events);
    timeline.add(message.events);
    appendedEvents.push(...message.events);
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
    clearCastPreviewTimer();
    cast = null;
    pendingPotionConfirm = null;
    preview = null;
    hover = null;
    ability = "attack";
  }

  function handleRequest(message) {
    applyFow(message);
    addFighters(message.fighters);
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
    clearCastPreviewTimer();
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
    clearCastPreviewTimer();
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
    session.on("cast_preview", handleCastPreview),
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
      resistChance: cast.resistChance,
      needsConfirm: cast.needsConfirm === true,
      confirming: cast.confirming === true,
      reason: cast.reason ?? null,
      hint,
      targetMarkers: castTargetMarkers(cast),
    };
  }

  function finishCastIfReady() {
    clearCastPreviewTimer();
    if (cast === null || cast.step !== "ready") {
      notify();
      return false;
    }
    if (typeof cast.reason === "string" && cast.reason !== "") {
      showToast(cast.reason);
      return false;
    }
    const intent = castIntent(cast);
    cast = null;
    send(intent);
    return true;
  }

  function hoverCell(cell) {
    hover = Array.isArray(cell) && cell.length === 2 ? [cell[0], cell[1]] : null;
    if (cast !== null && answerable()) {
      if (cast.step === "cell") {
        cast = castHover(cast, hover, castContext());
        scheduleCastPreview();
        preview = null;
        return;
      }
      if (cast.step === "target") {
        if (hover === null) {
          cast = castHoverTarget(cast, null, null);
          cast = { ...cast, hover: null, hint: null };
          clearCastPreviewTimer();
        } else {
          const target = fighterAt(hover);
          if (target === null) {
            cast = castHoverTarget(cast, null, null);
            cast = { ...cast, hover, hint: null };
            clearCastPreviewTimer();
          } else {
            const entry = cast.option.targets.find((candidate) => candidate.id === target.id) ?? null;
            const hint =
              entry === null
                ? null
                : entry.enabled === true
                  ? target.name
                  : (entry.reason ?? target.name);
            cast = castHoverTarget(cast, target.id, hint);
            cast = { ...cast, hover };
            scheduleCastPreview();
          }
        }
        preview = null;
        return;
      }
    }
    refreshPreview();
  }

  function clickCell(cell) {
    if (!Array.isArray(cell) || cell.length !== 2) {
      return;
    }
    if (cast !== null && answerable()) {
      if (cast.step === "target") {
        const target = fighterAt(cell);
        if (target === null) {
          showToast("Válassz célpontot a kijelöltek közül.");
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
          scheduleCastPreview();
        }
        const finished = finishCastIfReady();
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
            scheduleCastPreview();
            notify();
          }
        }
        return;
      }
      return;
    }
    const target = fighterAt(cell);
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
      const result = intentForEnemy(
        request.options,
        request.reach,
        ability,
        activeSlot,
        request.weapons,
        target.id,
      );
      if (result.intent !== undefined && result.intent !== null) {
        send(result.intent);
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

  function chooseDraw(slot, offSlot = null) {
    if (!answerable()) {
      return false;
    }
    const draws = Array.isArray(request.options?.draws) ? request.options.draws : [];
    const option =
      draws.find(
        (entry) => entry.slot === slot && (entry.off_slot ?? null) === (offSlot ?? null),
      ) ?? null;
    if (option === null || option.legal !== true) {
      showToast(option?.reason ?? "Erre most nem válthat.");
      return false;
    }
    activeSlot = slot;
    send(drawIntent(slot, offSlot));
    return true;
  }

  function chooseStance(stance, defenceSlot) {
    if (!answerable()) {
      return false;
    }
    const stances = Array.isArray(request.options?.stances) ? request.options.stances : [];
    const option =
      stances.find(
        (entry) => entry.stance === stance && entry.defence_slot === defenceSlot,
      ) ?? null;
    if (option === null || option.legal !== true) {
      showToast(option?.reason ?? "Most nem válthat állást.");
      return false;
    }
    send(stanceIntent(stance, defenceSlot));
    return true;
  }

  function chooseRage() {
    if (!answerable()) {
      return false;
    }
    const rage = request.options?.rage ?? null;
    if (rage?.legal !== true) {
      showToast(rage?.reason ?? "A Harci láz most nem használható.");
      return false;
    }
    send(rageIntent());
    return true;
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
    clearCastPreviewTimer();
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
    clearCastPreviewTimer();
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
      previewPath: castView === null ? (preview?.path ?? null) : null,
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
