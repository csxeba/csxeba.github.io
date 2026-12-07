import { availableSeeds, loadFight as fetchFight } from "./fight-source.js";
import { createPlayback } from "./playback.js";
import { loadSheets } from "./sprites.js";
import { createRenderer } from "./render.js";
import { createHud } from "./hud.js";

const BASE_INTERVAL = 600;
const SPEED_FACTORS = {
  "0.5": 2,
  "1": 1,
  "2": 0.5,
  "4": 0.25,
};

const elements = {
  canvas: document.getElementById("board"),
  fighters: document.getElementById("fighters"),
  round: document.getElementById("round-label"),
  segments: document.getElementById("segment-strip"),
  log: document.getElementById("log-list"),
  status: document.getElementById("status"),
  playToggle: document.getElementById("play-toggle"),
  stepBack: document.getElementById("step-back"),
  stepForward: document.getElementById("step-forward"),
  speed: document.getElementById("speed-select"),
  loadForm: document.getElementById("load-form"),
  seed: document.getElementById("seed-input"),
  download: document.getElementById("download-log"),
};

let response = null;
let playback = null;
let renderer = null;
let hud = null;
let sheets = null;
let playing = false;
let animationStart = 0;
let lastHudIndex = -2;

function setStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle("is-error", isError);
}

function interval() {
  return BASE_INTERVAL * (SPEED_FACTORS[elements.speed.value] ?? 1);
}

function updatePlayButton() {
  elements.playToggle.textContent = playing ? "Szünet" : "Lejátszás";
  elements.playToggle.setAttribute("aria-pressed", String(playing));
}

function pause() {
  playing = false;
  updatePlayButton();
}

function drawFrame(tween) {
  if (playback === null || renderer === null || hud === null) {
    return;
  }
  const state = playback.state();
  renderer.draw(state, tween);
  if (state.index !== lastHudIndex) {
    hud.update(state);
    lastHudIndex = state.index;
  }
}

function tick(now) {
  requestAnimationFrame(tick);
  if (playback === null) {
    return;
  }
  let tween = 1;
  if (playing) {
    const elapsed = now - animationStart;
    if (elapsed >= interval()) {
      if (playback.done()) {
        pause();
      } else {
        playback.step();
        animationStart = now;
      }
      tween = playback.done() ? 1 : 0;
    } else {
      tween = elapsed / interval();
    }
  }
  drawFrame(tween);
}

function togglePlay() {
  if (playback === null) {
    return;
  }
  if (playing) {
    pause();
    return;
  }
  if (playback.done()) {
    playback.seek(-1);
    lastHudIndex = -2;
  }
  playing = true;
  animationStart = performance.now();
  if (playback.state().index < 0) {
    animationStart -= interval();
  }
  updatePlayButton();
}

function stepForward() {
  if (playback === null) {
    return;
  }
  pause();
  playback.step();
}

function stepBack() {
  if (playback === null) {
    return;
  }
  pause();
  playback.stepBack();
}

function downloadLog() {
  if (response === null) {
    return;
  }
  const blob = new Blob([JSON.stringify(response, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `harc-seed-${response.seed}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function loadFight(seed) {
  pause();
  setStatus("Harc betöltése…");
  try {
    const data = await fetchFight(seed);
    if (sheets === null) {
      sheets = await loadSheets();
    }
    response = data;
    playback = createPlayback(response);
    renderer = createRenderer(elements.canvas, sheets, response);
    hud = createHud(elements, response);
    lastHudIndex = -2;
    elements.seed.value = String(seed);
    const names = response.fighters.map((fighter) => fighter.name).join(" – ");
    setStatus(`Seed ${seed}: ${names}`);
    drawFrame(1);
  } catch (error) {
    setStatus(error.message, true);
  }
}

elements.loadForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const seed = Number(elements.seed.value);
  if (!Number.isInteger(seed) || seed < 0) {
    setStatus("A seed nem negatív egész szám.", true);
    return;
  }
  loadFight(seed);
});
elements.playToggle.addEventListener("click", togglePlay);
elements.stepBack.addEventListener("click", stepBack);
elements.stepForward.addEventListener("click", stepForward);
elements.download.addEventListener("click", downloadLog);
elements.speed.addEventListener("change", () => {
  if (playing) {
    animationStart = performance.now();
  }
});

async function start() {
  let seeds;
  try {
    seeds = await availableSeeds();
  } catch (error) {
    setStatus(error.message, true);
    return;
  }
  if (seeds !== null) {
    elements.download.hidden = true;
  }
  if (seeds !== null && seeds.length > 0) {
    elements.seed.min = String(Math.min(...seeds));
    elements.seed.max = String(Math.max(...seeds));
    loadFight(seeds[0]);
    return;
  }
  loadFight(1);
}

updatePlayButton();
requestAnimationFrame(tick);
start();
