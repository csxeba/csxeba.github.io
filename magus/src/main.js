import { availableScenes, isStaticMode, loadFight as fetchFight } from "./fight-source.js";
import { loadAssets3d } from "./assets3d.js";
import { getBrowserEngine } from "./browser-engine.js";
import { createPlayback } from "./playback.js";
import { createScene3d } from "./scene3d.js";
import { potionIcon } from "./potion-icon.js";
import { POTION_TIER_NAMES } from "./potion-model.js";
import { createHud } from "./hud.js";
import { MODE_NAMES } from "./decision-model.js";
import { eventDuration } from "./anim-model.js";
import { createPacer } from "./pacing.js";
import { createTimeline } from "./combat-timeline-model.js";
import { cinematicFor } from "./dice-cinematic-model.js";
import { createDiceCinematic } from "./dice-cinematic.js";
import { createMission, loadMissions } from "./mission.js";
import { createMissionSelectorPanel, createPartyPanel } from "./mission-panels.js";
import { partyErrors } from "./mission-model.js";
import { fillModeOptions } from "./start-modes.js";
import { createZoomGauge } from "./zoom-gauge.js";
import { createRollFeed } from "./roll-feed.js";
import { createSoundEngine } from "./sound.js";
import { createVoicePlayer } from "./voice.js";
import { createHeroPreviewStage } from "./hero-preview.js";
import { createPortraitIcons } from "./portrait-icons.js";
import { shouldIgnoreSyntheticClick } from "./touch-input-model.js";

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
  defend: "Védekező harc",
  delay: "Kivárás",
  pass: "Kihagyás",
  weapon: "Fegyver",
  enter_combat: "Harc mód",
  exit_combat: "Kilépés a harcból",
};
const ABILITY_ICONS = {
  attack: "⚔",
  charge: "🐂",
  defend: "🛡",
  delay: "⏳",
  pass: "⏭",
  weapon: "🗡",
  enter_combat: "⚔️",
  exit_combat: "🚪",
};
const MOVE_MODE_ORDER = ["sprint", "walk"];

const elements = {
  titleScreen: document.getElementById("title-screen"),
  enterGame: document.getElementById("enter-game"),
  missionScreen: document.getElementById("mission-screen"),
  missionHeading: document.getElementById("mission-heading"),
  missionTagline: document.getElementById("mission-tagline"),
  missionPicker: document.getElementById("mission-picker"),
  missionStatus: document.getElementById("mission-status"),
  replayForm: document.getElementById("replay-form"),
  replaySeed: document.getElementById("replay-seed-input"),
  partyScreen: document.getElementById("party-screen"),
  partyForm: document.getElementById("party-form"),
  partyBack: document.getElementById("party-back"),
  partyMissionTitle: document.getElementById("party-mission-title"),
  partyMissionSubtitle: document.getElementById("party-mission-subtitle"),
  partyStatus: document.getElementById("party-status"),
  sceneScreen: document.getElementById("scene-screen"),
  modeField: document.getElementById("mode-field"),
  modeSelect: document.getElementById("mode-select"),
  scene: document.getElementById("scene-select"),
  seed: document.getElementById("seed-input"),
  side: document.getElementById("side-select"),
  canvas: document.getElementById("board"),
  overlay: document.getElementById("board-overlay"),
  rotateLeft: document.getElementById("rotate-left"),
  rotateRight: document.getElementById("rotate-right"),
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
  replayControls: document.getElementById("replay-controls"),
  abilityBar: document.getElementById("ability-bar"),
  actionBanner: document.getElementById("action-banner"),
  startButton: document.getElementById("start-button"),
  sceneField: document.getElementById("scene-field"),
  sideField: document.getElementById("side-field"),
  missionSetup: document.getElementById("mission-setup"),
  missionMoney: document.getElementById("mission-money"),
  missionInventory: document.getElementById("mission-inventory"),
  missionAbort: document.getElementById("mission-abort"),
  missionGuide: document.getElementById("mission-guide"),
  missionGuideStep: document.getElementById("mission-guide-step"),
  missionGuideTitle: document.getElementById("mission-guide-title"),
  missionGuideText: document.getElementById("mission-guide-text"),
  missionGuideAck: document.getElementById("mission-guide-ack"),
};

const zoomGauge = createZoomGauge(
  elements.zoomGauge,
  elements.zoomGaugeFill,
  elements.zoomGaugeValue,
);
const sound = createSoundEngine();
const voice = createVoicePlayer({ isMuted: () => sound.isMuted() });
const rollFeed = createRollFeed(elements.sceneScreen);
const replayCinematic = createDiceCinematic(elements.sceneScreen);

window.addEventListener("pointerdown", () => sound.unlock(), { once: true, capture: true });
window.addEventListener("keydown", () => sound.unlock(), { once: true, capture: true });

function syncSoundToggle() {
  if (elements.soundToggle === null) {
    return;
  }
  const muted = sound.isMuted();
  elements.soundToggle.textContent = muted ? "🔇" : "🔊";
  elements.soundToggle.setAttribute("aria-pressed", String(muted));
  elements.soundToggle.title = muted ? "Hang kikapcsolva" : "Hang bekapcsolva";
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

function handleSceneEvents(events, fighters) {
  const names = fighterNameMap(fighters);
  for (const event of events) {
    rollFeed.push(event, names, 4200);
  }
  sound.playEvents(events);
}

syncSoundToggle();

let scenes = [];
let staticMode = false;
let response = null;
let playback = null;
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
let missionsLoading = false;
let heroPreviewStage = null;
let previewLoadSeq = 0;
let portraitIcons = null;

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

function userSpeedFactor() {
  return SPEED_FACTORS[elements.speed.value] ?? 1;
}

function speedFactor() {
  const user = userSpeedFactor();
  const scale = renderer?.getTimeScale?.();
  if (Number.isFinite(scale) && scale > 0 && scale !== 1) {
    return user / scale;
  }
  return user;
}

function replayBeat(beat) {
  if (beat.type === "card") {
    rollFeed.push(beat.event, fighterNameMap(response?.fighters), beat.lifetimeMs * userSpeedFactor());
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
    return replayCinematic.play(
      cinematicFor(beat.kind, { attack: beat.attack, damage: beat.damage, fighters }),
      { scene3d: renderer },
    );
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
    hud.update(state);
    lastHudIndex = state.index;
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
    renderer?.setTimeScale?.(1);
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
  renderer?.setTimeScale?.(1);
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
  renderer?.setTimeScale?.(1);
  playback.stepBack();
  pacer?.clearPause();
  updatePlayButton();
}

let currentScreen = "title";

function showScreen(name) {
  currentScreen = name;
  const screens = {
    title: elements.titleScreen,
    missions: elements.missionScreen,
    party: elements.partyScreen,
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
}

function dismissTitleScreen() {
  sound.play("ui_click");
  showScreen("missions");
  syncMissionMode();
}

function currentScene() {
  return scenes.find((scene) => scene.id === elements.scene.value) ?? scenes[0];
}

function sceneSeeds(scene) {
  return Array.isArray(scene?.seeds) ? scene.seeds : null;
}

function fillSceneOptions() {
  elements.scene.replaceChildren();
  for (const scene of scenes) {
    const option = document.createElement("option");
    option.value = scene.id;
    option.textContent = scene.name;
    elements.scene.append(option);
  }
}

function fillSideOptions(scene) {
  const sides = scene?.sides ?? {};
  elements.side.replaceChildren();
  for (const [side, names] of Object.entries(sides)) {
    const option = document.createElement("option");
    option.value = side;
    option.textContent = Array.isArray(names) && names.length > 0 ? names.join(", ") : side;
    elements.side.append(option);
  }
  if (scene?.player_side !== undefined && Object.hasOwn(sides, scene.player_side)) {
    elements.side.value = scene.player_side;
  }
}

function applySeedBounds(scene) {
  const seeds = sceneSeeds(scene);
  if (seeds === null || seeds.length === 0) {
    elements.replaySeed.min = "0";
    elements.replaySeed.removeAttribute("max");
    elements.replaySeed.value = "1";
    return;
  }
  elements.replaySeed.min = String(Math.min(...seeds));
  elements.replaySeed.max = String(Math.max(...seeds));
  const value = Number(elements.replaySeed.value);
  elements.replaySeed.value = String(seeds.includes(value) ? value : seeds[0]);
}

function showScene() {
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
  elements.portraits.replaceChildren();
  elements.log.replaceChildren();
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
  rollFeed.clear();
  replayCinematic.clear();
  renderer?.setTimeScale?.(1);
  pause();
  if (mission !== null) {
    mission.stop();
    mission = null;
  }
  renderGuide(null);
  elements.sceneScreen.classList.remove("is-combat");
  if (elements.missionAbort !== null) {
    elements.missionAbort.hidden = true;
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
  elements.abilityBar.replaceChildren();
  elements.abilityBar.hidden = true;
  if (elements.actionBanner !== null) {
    elements.actionBanner.hidden = true;
  }
  elements.replayControls.hidden = true;
  elements.round.hidden = false;
}

function showMissions() {
  leaveScene();
  disposeHeroPreview();
  showScreen("missions");
  syncMissionMode();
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
  });
}

function enterReplay(fight, playerSide) {
  rollFeed.clear();
  response = fight;
  playback = createPlayback(fight);
  timeline = createTimeline();
  timeline.add(fight.events ?? []);
  pacer = createPacer({ playback, durationOf: eventDuration, beats: timeline, onBeat: replayBeat });
  buildScene(fight);
  replayCinematic.clear();
  renderer?.setTimeScale?.(1);
  disposePortraitIcons();
  portraitIcons = createPortraitIcons(assets);
  hud = createHud(elements, fight, playerSide, null, {
    portraitIcon: (fighter) => portraitIcons.iconFor(fighter),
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

function signedStat(value) {
  return value >= 0 ? `+${value}` : String(value);
}

function weaponStatLine(weapon) {
  if (!weapon) {
    return "";
  }
  const damage = weapon.damage ?? "";
  if (weapon.kind === "ranged" || weapon.kind === "thrown") {
    if (!damage && !Number.isInteger(weapon.ce)) {
      return "";
    }
    return `CÉ ${signedStat(weapon.ce ?? 0)} · ${damage}`.trim();
  }
  if (!damage && !Number.isInteger(weapon.te)) {
    return "";
  }
  return `TÉ ${signedStat(weapon.te ?? 0)} · VÉ ${signedStat(weapon.ve ?? 0)} · ${damage}`.trim();
}

function weaponFlyout(entry, state) {
  const flyout = document.createElement("div");
  flyout.className = "ability-flyout";
  const uiHighlights = new Set(
    Array.isArray(state.guide?.highlight?.ui) ? state.guide.highlight.ui : [],
  );
  for (const weapon of entry.slots) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.weaponSlot = String(weapon.slot);
    if (Number.isInteger(weapon.ammo) && weapon.ammo <= 0) {
      button.disabled = true;
      button.title = weapon.kind === "thrown" ? "Elfogyott." : "Elfogyott a lőszer.";
    }
    button.classList.toggle("is-guide-pulse", uiHighlights.has(`weapon_slot:${weapon.slot}`));
    const cost =
      Number.isInteger(weapon.action_cost) && weapon.action_cost > 1
        ? ` (${weapon.action_cost} cselekedet)`
        : "";
    const ammo = Number.isInteger(weapon.ammo) ? ` (${weapon.ammo} db)` : "";
    const name = document.createElement("span");
    name.className = "weapon-option-name";
    name.textContent = `${weapon.name}${cost}${ammo}`;
    const statLine = weaponStatLine(weapon);
    button.append(name);
    if (statLine !== "") {
      const stats = document.createElement("span");
      stats.className = "weapon-option-stats";
      stats.textContent = statLine;
      button.append(stats);
    }
    if (weapon.slot === state.activeSlot) {
      button.classList.add("is-active");
    }
    button.addEventListener("click", () => {
      abilityOpen = null;
      mission?.chooseWeapon(weapon.slot);
    });
    flyout.append(button);
  }
  return flyout;
}

function potionFlyout(entry) {
  const flyout = document.createElement("div");
  flyout.className = "ability-flyout";
  for (const option of entry.tiers) {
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
    const label = document.createElement("span");
    label.textContent = `${POTION_TIER_NAMES[option.tier] ?? option.tier} (${option.count})`;
    button.append(icon, label);
    button.addEventListener("click", () => {
      abilityOpen = null;
      mission?.choosePotion(option.tier);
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
  const flyout = entry.id === "move" || entry.id === "weapon" || entry.id === "potion";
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
  if (entry.id === "delay" && entry.enabled) {
    wrap.title = "Feladod a kezdeményezést, és a kör végén következel.";
    button.title = "Feladod a kezdeményezést, és a kör végén következel.";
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
  } else if (entry.id === "weapon") {
    icon.textContent = ABILITY_ICONS.weapon;
    const activeWeapon =
      state.activeSlot === null || state.activeSlot === undefined
        ? null
        : ((entry.slots ?? []).find((w) => w.slot === state.activeSlot) ?? null);
    label.textContent = activeWeapon?.name ?? "Üres kéz";
    const statLine = weaponStatLine(activeWeapon);
    if (statLine !== "") {
      subLine = document.createElement("span");
      subLine.className = "weapon-active-stats";
      subLine.textContent = statLine;
    }
    button.setAttribute("aria-expanded", String(abilityOpen === "weapon"));
    button.addEventListener("click", () => {
      abilityOpen = abilityOpen === "weapon" ? null : "weapon";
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
  } else {
    icon.textContent = ABILITY_ICONS[entry.id] ?? "";
    const cost =
      entry.id === "attack" && Number.isInteger(entry.action_cost) && entry.action_cost > 1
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
  button.append(icon, label);
  if (subLine !== null) {
    button.append(subLine);
  }
  wrap.append(button);
  if (entry.id === "move" && abilityOpen === "move") {
    wrap.append(moveFlyout(state));
  }
  if (entry.id === "weapon" && abilityOpen === "weapon") {
    wrap.append(weaponFlyout(entry, state));
  }
  if (entry.id === "potion" && abilityOpen === "potion") {
    wrap.append(potionFlyout(entry));
  }
  return wrap;
}

function renderAbilityBar(state) {
  if (!Array.isArray(state.bar) || state.bar.length === 0) {
    elements.abilityBar.replaceChildren();
    elements.abilityBar.hidden = true;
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
    "defend",
    "weapon",
    "potion",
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

function renderGuide(state) {
  if (elements.missionGuide === null) {
    return;
  }
  const guide = state?.guide ?? null;
  if (guide === null) {
    elements.missionGuide.hidden = true;
    elements.missionInventory?.classList.remove("is-guide-pulse");
    elements.rotateLeft?.parentElement?.classList.remove("is-guide-pulse");
    elements.portraits?.classList.remove("is-guide-pulse");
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
}

function syncMission() {
  if (mission === null) {
    return;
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
  if (state.requestId !== lastRequestId) {
    lastRequestId = state.requestId;
    abilityOpen = null;
  }
  if (state.actionLocked === true || state.answerable === false) {
    abilityOpen = null;
  }
  renderAbilityBar(state);
  updateActionBanner(state);
  updateToast(state);
}

function missionModeSelected() {
  return !staticMode || elements.modeSelect.value === "mission";
}

function syncMissionMode() {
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
  if (selected) {
    loadMissionList();
  }
}

function renderMissionPicker() {
  if (elements.missionPicker === null) {
    return;
  }
  const panel = createMissionSelectorPanel(missionList, selectMission);
  elements.missionPicker.replaceChildren(panel.element);
}

async function loadMissionList() {
  if (missionList.length > 0) {
    if (elements.missionPicker !== null && elements.missionPicker.childElementCount === 0) {
      renderMissionPicker();
    }
    return;
  }
  if (missionsLoading) {
    return;
  }
  missionsLoading = true;
  if (staticMode) {
    setMissionStatus("A játékmotor betöltése…");
  }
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
  }
}

function selectMission(entry) {
  sound.play("ui_click");
  missionEntry = entry;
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
    startMission(party, scout);
  });
  elements.missionSetup.append(missionPanel.element);
  attachHeroPreviews(missionPanel, missionEntry.party.roster);
}

function returnToMissions() {
  sound.play("ui_click");
  disposeHeroPreview();
  setPartyStatus("");
  showScreen("missions");
}

async function startMission(party, scout) {
  if (missionEntry === null) {
    return;
  }
  sound.play("ui_click");
  const seed = Number(elements.seed.value);
  if (!Number.isInteger(seed) || seed < 0) {
    setPartyStatus("A seed nem negatív egész szám.", true);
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
    setPartyStatus(error.message, true);
    showScreen("party");
    return;
  }
  abilityOpen = null;
  lastRequestId = null;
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
    missionId: missionEntry.id,
    party,
    scout,
    seed,
    onExit: showMissions,
    onInvalidStart: (reason) => {
      leaveScene();
      showScreen("party");
      missionPanel?.showError(reason);
    },
    onDisconnect: (reason) => {
      showMissions();
      setMissionStatus(reason, true);
    },
    onUpdate: syncMission,
    onEvents: handleSceneEvents,
    onRollCard: (event, names, lifetimeMs) => rollFeed.push(event, names, lifetimeMs),
    onEventSound: (event) => sound.playEvent(event),
    setStatus: setSceneStatus,
    transport: staticMode ? getBrowserEngine().transport() : null,
    voice,
  });
  mission.start();
  syncMission();
}

elements.partyForm.addEventListener("submit", (event) => {
  event.preventDefault();
  missionPanel?.start();
});
elements.replayForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const scene = currentScene();
  if (scene === undefined) {
    setMissionStatus("Nincs kiválasztott jelenet.", true);
    return;
  }
  const seed = Number(elements.replaySeed.value);
  if (!Number.isInteger(seed) || seed < 0) {
    setMissionStatus("A seed nem negatív egész szám.", true);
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
  const scene = currentScene();
  if (scene !== undefined) {
    applySeedBounds(scene);
    fillSideOptions(scene);
  }
});
if (elements.modeSelect !== null) {
  elements.modeSelect.addEventListener("change", () => {
    setMissionStatus("");
    syncMissionMode();
  });
}
if (elements.soundToggle !== null) {
  elements.soundToggle.addEventListener("click", () => {
    sound.toggleMuted();
    if (sound.isMuted()) {
      voice.stop();
    }
    syncSoundToggle();
    sound.play("ui_click");
  });
}
if (elements.enterGame !== null) {
  elements.enterGame.addEventListener("click", dismissTitleScreen);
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
if (elements.missionAbort !== null) {
  elements.missionAbort.addEventListener("click", () => mission?.abort());
}
if (elements.missionGuideAck !== null) {
  elements.missionGuideAck.addEventListener("click", () => mission?.ackGuide());
}
window.addEventListener("keydown", (event) => {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) {
    return;
  }
  if (elements.titleScreen !== null && !elements.titleScreen.hidden) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      dismissTitleScreen();
    }
    return;
  }
  if (currentScreen === "party" && event.key === "Escape") {
    event.preventDefault();
    returnToMissions();
    return;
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
  mission?.clickAt({ x: event.clientX, y: event.clientY });
});

async function start() {
  try {
    staticMode = await isStaticMode();
  } catch (error) {
    setMissionStatus(error.message, true);
    return;
  }
  fillModeOptions(elements.modeSelect, staticMode);
  if (!staticMode) {
    syncMissionMode();
    return;
  }
  syncMissionMode();
  try {
    scenes = await availableScenes();
  } catch (error) {
    setMissionStatus(error.message, true);
    return;
  }
  if (!Array.isArray(scenes) || scenes.length === 0) {
    setMissionStatus("Nincs elérhető jelenet.", true);
    return;
  }
  fillSceneOptions();
  const first = scenes[0];
  elements.scene.value = first.id;
  applySeedBounds(first);
  fillSideOptions(first);
}

requestAnimationFrame(tick);
start();
