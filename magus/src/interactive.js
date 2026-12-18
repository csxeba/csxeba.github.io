import { createPlayback } from "./playback.js";
import { createSession } from "./session.js";
import { eventDuration } from "./anim-model.js";
import { createPacer } from "./pacing.js";
import { createTimeline } from "./combat-timeline-model.js";
import { cinematicFor } from "./dice-cinematic-model.js";
import {
  MOVE_MODES,
  abilityBar,
  defaultActiveSlot,
  defendIntent,
  delayIntent,
  drawIntent,
  drinkIntent,
  intentForDoor,
  intentForEnemy,
  intentForGround,
  passIntent,
  previewPath,
  previewText,
  reachableCells,
  requestBanner,
  turnIntent,
} from "./decision-model.js";

const ABILITIES = new Set(["attack", "charge"]);
const ACTIVE_ABILITIES = new Set(["attack", "charge", "defend"]);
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
    const position = current?.pos ?? fighter.position;
    if (
      position === null ||
      position === undefined ||
      position.length !== 2 ||
      !sameCell(position, cell)
    ) {
      continue;
    }
    if (fighter.side !== playerSide && visible !== null && !visible.has(cellKey(position))) {
      continue;
    }
    found = fighter;
  }
  return found;
}

function sideMembers(fighters, side) {
  return fighters.filter((fighter) => fighter.side === side).map((fighter) => fighter.name);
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
    onUpdate = () => {},
    onFow = () => {},
    onCard = () => {},
    onEventStart = () => {},
    cinematic = null,
    getScene3d = () => null,
    canPlayCinematic = () => true,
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
  let request = null;
  let answered = false;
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

  function notify() {
    onUpdate();
  }

  function nameOf(id) {
    return names.get(id) ?? id ?? "—";
  }

  function statusText() {
    if (ended !== null) {
      return "■ Vége";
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
    return paused && request !== null && !answered && !viewLocked();
  }

  function canChooseActor() {
    return paused && request !== null && !answered;
  }

  function playerFighter(id) {
    return fighters.find((fighter) => fighter.id === id && fighter.side === playerSide) ?? null;
  }

  function viewLocked() {
    return (
      request !== null &&
      typeof viewedActorId === "string" &&
      viewedActorId !== request.actor &&
      !eligibleActors.includes(viewedActorId)
    );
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

  function onBeat(beat) {
    if (beat.type === "card") {
      onCard(beat.event, names, beat.lifetimeMs);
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
      return cinematic.play(
        cinematicFor(beat.kind, {
          attack: beat.attack,
          damage: beat.damage,
          fighters: liveFighters(),
        }),
        { scene3d },
      );
    }
    return null;
  }

  function chooseCharacter(id) {
    if (playerFighter(id) === null) {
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
    if (eligibleActors.includes(id)) {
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

  function fighterAt(cell) {
    if (playback === null) {
      return null;
    }
    return visibleFighterAt(fighters, playback.state(), fow, cell, playerSide);
  }

  function refreshPreview() {
    if (!answerable() || hover === null || ability === "defend") {
      preview = null;
      return;
    }
    const target = fighterAt(hover);
    if (target !== null) {
      if (target.side === playerSide) {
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
      const note = result?.note ?? null;
      preview = note === null ? null : { path: [], text: note, cell: hover };
      return;
    }
    const doorResult = intentForDoor(request.options, hover);
    if (doorResult !== null && doorResult.intent !== undefined) {
      preview = { path: [], text: "Ajtó nyitása (szabad)", cell: hover };
      return;
    }
    const path = previewPath(request.reach, moveMode, hover);
    if (path !== null) {
      const text = previewText(request.reach, moveMode, hover);
      preview = { path, text, cell: hover };
      return;
    }
    if (doorResult !== null && typeof doorResult.reason === "string") {
      preview = { path: [], text: doorResult.reason, cell: hover };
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

  function handleStarted(message) {
    fighters = Array.isArray(message.fighters) ? message.fighters : [];
    names = new Map(fighters.map((fighter) => [fighter.id, fighter.name]));
    playback = createPlayback({ scene: message.scene, fighters, events: [] });
    timeline = createTimeline();
    pacer = createPacer({ playback, durationOf: eventDuration, beats: timeline, onBeat });
    appendedEvents = [];
    lastStartedIndex = -1;
    request = null;
    answered = false;
    paused = false;
    playing = false;
    selected = null;
    viewedActorId = null;
    eligibleActors = [];
    ended = null;
    pendingEnd = null;
    fow = null;
    lastPaceFactor = 1;
    cinematic?.clear?.();
    applyFow(message);
    onStarted({ scene: message.scene, fighters, playback, fow: message.fow ?? null });
    notify();
  }

  function handleEvents(message) {
    if (!Array.isArray(message.events) || message.events.length === 0) {
      return;
    }
    applyFow(message);
    timeline.add(message.events);
    appendedEvents.push(...message.events);
    playback.append(message.events);
    if (!playing) {
      pacer.reset(performance.now());
      playing = true;
      paused = false;
      lastPaceFactor = paceFactor();
    }
    notify();
  }

  function handleRequest(message) {
    applyFow(message);
    request = message;
    toast = null;
    answered = false;
    activeSlot = defaultActiveSlot(message);
    ability = "attack";
    eligibleActors = Array.isArray(message.eligible_actors) ? [...message.eligible_actors] : [];
    selected = message.actor;
    viewedActorId = message.actor;
    hover = null;
    preview = null;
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
    toast = null;
    ended = {
      outcome: message.outcome,
      fight: message.fight,
      banner: outcomeText(message.outcome, fighters),
      fileName: downloadFileName(message.fight),
    };
    notify();
  }

  function handleError(error) {
    toast = error?.message ?? "A munkamenet hibába futott.";
    notify();
  }

  session.on("started", handleStarted);
  session.on("events", handleEvents);
  session.on("decision_request", handleRequest);
  session.on("invalid", handleInvalid);
  session.on("end", handleEnd);
  session.on("error", handleError);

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
    getScene3d()?.setTimeScale?.(1);
    finish();
    return 1;
  }

  function hoverCell(cell) {
    hover = Array.isArray(cell) && cell.length === 2 ? [cell[0], cell[1]] : null;
    refreshPreview();
  }

  function clickCell(cell) {
    if (!Array.isArray(cell) || cell.length !== 2) {
      return;
    }
    const target = fighterAt(cell);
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
      chooseCharacter(target.id);
      return;
    }
    if (!answerable()) {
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
        if (typeof result.note === "string") {
          showToast(result.note);
        }
      } else {
        showToast(result.reason ?? "Erre most nem lehet támadni.");
      }
      return;
    }
    const doorResult = intentForDoor(request.options, cell);
    if (doorResult !== null && doorResult.intent !== undefined) {
      send(doorResult.intent);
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
    if (id === "move" || id === "weapon") {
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

  function chooseDraw(slot) {
    if (!answerable()) {
      return;
    }
    const entry = barEntries().find((candidate) => candidate.id === "weapon");
    const selectable = entry?.slots ?? [];
    if (!selectable.some((weapon) => weapon.slot === slot)) {
      return;
    }
    if (!entry.enabled) {
      showToast(entry.reason);
      return;
    }
    activeSlot = slot;
    preview = null;
    toast = null;
    send(drawIntent(slot));
  }

  function chooseWeapon(slot) {
    if (!answerable()) {
      return;
    }
    const entry = barEntries().find((candidate) => candidate.id === "weapon");
    const selectable = entry?.slots ?? [];
    if (!selectable.some((weapon) => weapon.slot === slot)) {
      return;
    }
    if (request.in_hand === slot) {
      activeSlot = slot;
      preview = null;
      toast = null;
      notify();
      return;
    }
    if (!entry.enabled) {
      showToast(entry.reason);
      return;
    }
    chooseDraw(slot);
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
      return;
    }
    const entry = barEntries().find((candidate) => candidate.id === "potion");
    const option = entry?.tiers.find((candidate) => candidate.tier === tier);
    if (option === undefined) {
      return;
    }
    if (!option.legal) {
      showToast(option.reason);
      return;
    }
    toast = null;
    send(drinkIntent(tier));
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
      eligibleActors: [...eligibleActors],
      actionLocked: viewLocked(),
      banner: bannerText(),
      paused,
      playing,
      answerable: answerable(),
      canExitCombat: request?.can_exit_combat === true,
      moveMode,
      ability,
      activeSlot,
      bar: barEntries(),
      hover: hover === null ? null : [...hover],
      previewPath: preview?.path ?? null,
      previewText: preview?.text ?? null,
      reachCells: !answerable()
        ? []
        : ability === "defend"
          ? retreatCellsOf(defendEntry())
          : reachableCells(request.reach, moveMode),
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
    chooseAbility,
    chooseMoveMode,
    chooseWeapon,
    chooseDraw,
    chooseTurn,
    choosePotion,
    clearToast,
    stop,
    state,
  };
}
