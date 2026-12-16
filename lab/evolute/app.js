const GRID_SIZE = 16;
const CELL_COUNT = GRID_SIZE * GRID_SIZE;

const state = {
  mutationRate: 0.05,
  mutationSigma: 0.20,
  popSize: 50,
  activePreset: "invader",
  presets: {},
  targetGrid: new Array(CELL_COUNT).fill(0),
  bestGrid: new Array(CELL_COUNT).fill(0),
  history: [],
  isReady: false,
  isRunning: false,
  pendingResets: 0,
  hyperparamTimer: null,
  targetSyncTimer: null,
  paintMode: null,
  lastPaintedCell: null,
};

const els = {
  targetWrap: document.getElementById("target-wrap"),
  targetCanvas: document.getElementById("target-canvas"),
  bestWrap: document.getElementById("best-wrap"),
  bestCanvas: document.getElementById("best-canvas"),
  fitnessWrap: document.getElementById("fitness-wrap"),
  fitnessCanvas: document.getElementById("fitness-canvas"),
  loadingOverlay: document.getElementById("loading-overlay"),
  loadingStatus: document.getElementById("loading-status"),
  errorBanner: document.getElementById("error-banner"),
  errorText: document.getElementById("error-text"),
  bannerResetBtn: document.getElementById("banner-reset-btn"),
  genValue: document.getElementById("gen-value"),
  bestMseValue: document.getElementById("best-mse-value"),
  meanMseValue: document.getElementById("mean-mse-value"),
  presetButtons: Array.from(document.querySelectorAll("[data-preset]")),
  clearTargetBtn: document.getElementById("clear-target-btn"),
  mutationRateSlider: document.getElementById("mutation-rate-slider"),
  mutationRateValue: document.getElementById("mutation-rate-value"),
  mutationSigmaSlider: document.getElementById("mutation-sigma-slider"),
  mutationSigmaValue: document.getElementById("mutation-sigma-value"),
  popSizeSlider: document.getElementById("pop-size-slider"),
  popSizeValue: document.getElementById("pop-size-value"),
  playPauseBtn: document.getElementById("play-pause-btn"),
  resetBtn: document.getElementById("reset-btn"),
};

let worker = null;

function syncSliderTrack(slider, formattedText) {
  slider.style.setProperty("--attr-min", slider.min || "0");
  slider.style.setProperty("--attr-max", slider.max || "1");
  slider.style.setProperty("--control-value", slider.value);
  slider.setAttribute("aria-valuetext", formattedText);
}

function parseCssColor(colorStr, fallback) {
  const probe = document.createElement("span");
  probe.style.color = colorStr;
  document.body.appendChild(probe);
  const resolved = getComputedStyle(probe).color;
  probe.remove();
  const match = resolved.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return fallback;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function readThemeColors() {
  const styles = getComputedStyle(document.body);
  const paper = styles.getPropertyValue("--paper").trim() || "#fafaf7";
  const ink = styles.getPropertyValue("--ink").trim() || "#101010";
  const muted = styles.getPropertyValue("--muted").trim() || "#555550";
  const accent = styles.getPropertyValue("--accent").trim() || "#d9381e";
  const mono = styles.getPropertyValue("--f-mono").trim() || "monospace";
  return {
    paper,
    ink,
    muted,
    accent,
    mono,
    paperRgb: parseCssColor(paper, [250, 250, 247]),
    inkRgb: parseCssColor(ink, [16, 16, 16]),
  };
}

function formatMse(mse) {
  if (typeof mse !== "number" || !Number.isFinite(mse)) {
    return "—";
  }
  if (mse > 0 && mse < 0.0001) {
    return mse.toExponential(2);
  }
  return mse.toFixed(4);
}

function updateMetrics(frame) {
  if (!frame) {
    els.genValue.textContent = "0";
    els.bestMseValue.textContent = "—";
    els.meanMseValue.textContent = "—";
    return;
  }
  els.genValue.textContent = String(frame.generation ?? 0);
  els.bestMseValue.textContent = formatMse(frame.best_mse);
  els.meanMseValue.textContent = formatMse(frame.mean_mse);
}

function syncPresetButtons() {
  for (const btn of els.presetButtons) {
    btn.disabled = !state.isReady;
    btn.classList.toggle("is-active", btn.dataset.preset === state.activePreset);
  }
  els.clearTargetBtn.disabled = !state.isReady;
}

function updateRunControls() {
  const ready = state.isReady;
  els.mutationRateSlider.disabled = !ready;
  els.mutationSigmaSlider.disabled = !ready;
  els.popSizeSlider.disabled = !ready;
  els.resetBtn.disabled = !ready;
  els.playPauseBtn.disabled = !ready;
  els.playPauseBtn.textContent = state.isRunning ? "Pause" : "Play";
  els.playPauseBtn.setAttribute("aria-pressed", String(state.isRunning));
  syncPresetButtons();
}

function showLoadingError(message) {
  els.loadingOverlay.hidden = false;
  els.loadingOverlay.classList.add("is-error");
  els.loadingStatus.textContent = message;
}

function showRuntimeBanner(message) {
  els.errorText.textContent = message;
  els.errorBanner.hidden = false;
}

function hideRuntimeBanner() {
  els.errorBanner.hidden = true;
}

function setupHiDpiCanvas(wrap, canvas) {
  const rect = wrap.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const dpr = window.devicePixelRatio || 1;
  const targetW = Math.max(1, Math.round(rect.width * dpr));
  const targetH = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width: rect.width, height: rect.height };
}

function drawMatrix(wrap, canvas, gridValues) {
  const surface = setupHiDpiCanvas(wrap, canvas);
  if (!surface) return;
  const { ctx, width, height } = surface;
  const theme = readThemeColors();

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = theme.paper;
  ctx.fillRect(0, 0, width, height);

  const cellW = width / GRID_SIZE;
  const cellH = height / GRID_SIZE;
  const [pr, pg, pb] = theme.paperRgb;
  const [ir, ig, ib] = theme.inkRgb;

  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let col = 0; col < GRID_SIZE; col += 1) {
      const raw = gridValues[row * GRID_SIZE + col] ?? 0;
      const v = Math.max(0, Math.min(1, raw));
      const r = Math.round(pr + (ir - pr) * v);
      const g = Math.round(pg + (ig - pg) * v);
      const b = Math.round(pb + (ib - pb) * v);
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      const x0 = Math.floor(col * cellW);
      const y0 = Math.floor(row * cellH);
      const x1 = Math.ceil((col + 1) * cellW);
      const y1 = Math.ceil((row + 1) * cellH);
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
  }

  ctx.save();
  ctx.strokeStyle = theme.ink;
  ctx.globalAlpha = 0.14;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < GRID_SIZE; i += 1) {
    const px = Math.round(i * cellW) + 0.5;
    const py = Math.round(i * cellH) + 0.5;
    ctx.moveTo(px, 0);
    ctx.lineTo(px, height);
    ctx.moveTo(0, py);
    ctx.lineTo(width, py);
  }
  ctx.stroke();
  ctx.restore();
}

function drawFitnessCurve() {
  const surface = setupHiDpiCanvas(els.fitnessWrap, els.fitnessCanvas);
  if (!surface) return;
  const { ctx, width, height } = surface;
  const theme = readThemeColors();

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = theme.paper;
  ctx.fillRect(0, 0, width, height);

  const pad = {
    left: Math.max(46, Math.round(width * 0.12)),
    right: 14,
    top: 14,
    bottom: 24,
  };
  const plotW = Math.max(1, width - pad.left - pad.right);
  const plotH = Math.max(1, height - pad.top - pad.bottom);

  const history = state.history;
  const maxGen = history.length > 0 ? Math.max(10, history[history.length - 1].gen) : 10;
  let maxMse = 0.05;
  for (const pt of history) {
    if (Number.isFinite(pt.mean) && pt.mean > maxMse) maxMse = pt.mean;
    if (Number.isFinite(pt.best) && pt.best > maxMse) maxMse = pt.best;
  }
  maxMse = Math.min(1.0, maxMse * 1.12);

  const mapX = (gen) => pad.left + (gen / maxGen) * plotW;
  const mapY = (mse) => pad.top + (1 - Math.max(0, Math.min(maxMse, mse)) / maxMse) * plotH;

  ctx.save();
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 1;
  for (const frac of [0, 0.5, 1]) {
    const py = Math.round(pad.top + frac * plotH) + 0.5;
    ctx.globalAlpha = frac === 1 ? 0.24 : 0.1;
    ctx.beginPath();
    ctx.moveTo(pad.left, py);
    ctx.lineTo(pad.left + plotW, py);
    ctx.stroke();
  }
  ctx.restore();

  if (history.length > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.left, pad.top, plotW, plotH);
    ctx.clip();

    const drawSeries = (key, color, alpha, widthPx, dashed) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = widthPx;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      if (dashed) {
        ctx.setLineDash([5, 4]);
      }
      if (history.length === 1) {
        const px = mapX(history[0].gen);
        const py = mapY(history[0][key]);
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        for (let i = 0; i < history.length; i += 1) {
          const px = mapX(history[i].gen);
          const py = mapY(history[i][key]);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    };

    drawSeries("mean", theme.ink, 0.55, 1.6, true);
    drawSeries("best", theme.accent, 1.0, 2.4, false);
    ctx.restore();
  }

  ctx.save();
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.85;
  ctx.strokeRect(pad.left + 0.5, pad.top + 0.5, plotW - 1, plotH - 1);

  ctx.fillStyle = theme.muted;
  ctx.font = `500 10px ${theme.mono}`;
  ctx.globalAlpha = 1;

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(maxMse.toFixed(2), pad.left - 6, pad.top + 4);
  ctx.fillText((maxMse * 0.5).toFixed(2), pad.left - 6, pad.top + plotH * 0.5);
  ctx.fillText("0.00", pad.left - 6, pad.top + plotH - 2);

  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillText("0", pad.left, pad.top + plotH + 5);
  ctx.textAlign = "center";
  ctx.fillText(String(Math.round(maxGen / 2)), pad.left + plotW * 0.5, pad.top + plotH + 5);
  ctx.textAlign = "right";
  ctx.fillText(String(maxGen), pad.left + plotW, pad.top + plotH + 5);
  ctx.restore();
}

function drawAll() {
  drawMatrix(els.targetWrap, els.targetCanvas, state.targetGrid);
  drawMatrix(els.bestWrap, els.bestCanvas, state.bestGrid);
  drawFitnessCurve();
}

function postToWorker(payload) {
  if (!worker) return;
  worker.postMessage(payload);
}

function startEvolution() {
  if (!state.isReady || state.isRunning) return;
  state.isRunning = true;
  updateRunControls();
  postToWorker({ type: "start" });
}

function pauseEvolution() {
  if (!state.isReady || !state.isRunning) return;
  state.isRunning = false;
  updateRunControls();
  postToWorker({ type: "pause" });
}

function clearPendingHyperparamTimer() {
  if (state.hyperparamTimer !== null) {
    clearTimeout(state.hyperparamTimer);
    state.hyperparamTimer = null;
  }
}

function clearPendingTargetSyncTimer() {
  if (state.targetSyncTimer !== null) {
    clearTimeout(state.targetSyncTimer);
    state.targetSyncTimer = null;
  }
}

function resetEvolution(autoStart) {
  if (!state.isReady) return;
  clearPendingHyperparamTimer();
  state.pendingResets += 1;
  state.history = [];
  hideRuntimeBanner();
  updateMetrics(null);
  postToWorker({
    type: "reset",
    popSize: state.popSize,
    mutationRate: state.mutationRate,
    mutationSigma: state.mutationSigma,
  });
  if (autoStart) {
    state.isRunning = true;
    postToWorker({ type: "start" });
  } else {
    state.isRunning = false;
  }
  updateRunControls();
  drawFitnessCurve();
}

function sendHyperparamsNow() {
  clearPendingHyperparamTimer();
  if (!state.isReady) return;
  postToWorker({
    type: "setHyperparams",
    mutationRate: state.mutationRate,
    mutationSigma: state.mutationSigma,
    popSize: state.popSize,
  });
}

function scheduleHyperparams() {
  if (!state.isReady) return;
  if (state.hyperparamTimer !== null) return;
  state.hyperparamTimer = setTimeout(() => {
    state.hyperparamTimer = null;
    sendHyperparamsNow();
  }, 50);
}

function sendTargetToWorkerNow() {
  clearPendingTargetSyncTimer();
  if (!state.isReady) return;
  state.pendingResets += 1;
  state.history = [];
  hideRuntimeBanner();
  updateMetrics(null);
  postToWorker({
    type: "setTarget",
    target: [...state.targetGrid],
  });
  drawFitnessCurve();
}

function scheduleTargetSync() {
  if (!state.isReady) return;
  if (state.targetSyncTimer !== null) return;
  state.targetSyncTimer = setTimeout(() => {
    state.targetSyncTimer = null;
    sendTargetToWorkerNow();
  }, 60);
}

function applyPreset(name) {
  if (!state.isReady || !state.presets[name]) return;
  state.activePreset = name;
  state.targetGrid = [...state.presets[name]];
  syncPresetButtons();
  drawMatrix(els.targetWrap, els.targetCanvas, state.targetGrid);
  sendTargetToWorkerNow();
}

function clearTarget() {
  if (!state.isReady) return;
  state.activePreset = null;
  state.targetGrid = new Array(CELL_COUNT).fill(0);
  syncPresetButtons();
  drawMatrix(els.targetWrap, els.targetCanvas, state.targetGrid);
  sendTargetToWorkerNow();
}

function cellFromPointerEvent(event) {
  const rect = els.targetCanvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const col = Math.floor(((event.clientX - rect.left) / rect.width) * GRID_SIZE);
  const row = Math.floor(((event.clientY - rect.top) / rect.height) * GRID_SIZE);
  if (row < 0 || row >= GRID_SIZE || col < 0 || col >= GRID_SIZE) return null;
  return { row, col };
}

function paintLine(fromCell, toCell, value) {
  let x0 = fromCell.col;
  let y0 = fromCell.row;
  const x1 = toCell.col;
  const y1 = toCell.row;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let changed = false;

  while (true) {
    const idx = y0 * GRID_SIZE + x0;
    if (state.targetGrid[idx] !== value) {
      state.targetGrid[idx] = value;
      changed = true;
    }
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
  return changed;
}

function handlePointerDown(event) {
  if (!state.isReady) return;
  if (event.button !== 0 && event.button !== 2) return;
  const cell = cellFromPointerEvent(event);
  if (!cell) return;
  event.preventDefault();
  const erase = event.button === 2 || event.shiftKey;
  state.paintMode = erase ? 0 : 1;
  state.lastPaintedCell = cell;
  if (typeof els.targetCanvas.setPointerCapture === "function") {
    try {
      els.targetCanvas.setPointerCapture(event.pointerId);
    } catch {}
  }
  const changed = paintLine(cell, cell, state.paintMode);
  if (changed) {
    state.activePreset = null;
    syncPresetButtons();
    drawMatrix(els.targetWrap, els.targetCanvas, state.targetGrid);
    scheduleTargetSync();
  }
}

function handlePointerMove(event) {
  if (state.paintMode === null || !state.isReady) return;
  const cell = cellFromPointerEvent(event);
  if (!cell) return;
  const prev = state.lastPaintedCell ?? cell;
  state.lastPaintedCell = cell;
  const changed = paintLine(prev, cell, state.paintMode);
  if (changed) {
    state.activePreset = null;
    syncPresetButtons();
    drawMatrix(els.targetWrap, els.targetCanvas, state.targetGrid);
    scheduleTargetSync();
  }
}

function handlePointerEnd(event) {
  if (state.paintMode === null) return;
  state.paintMode = null;
  state.lastPaintedCell = null;
  if (typeof els.targetCanvas.releasePointerCapture === "function") {
    try {
      if (els.targetCanvas.hasPointerCapture(event.pointerId)) {
        els.targetCanvas.releasePointerCapture(event.pointerId);
      }
    } catch {}
  }
  if (state.targetSyncTimer !== null) {
    sendTargetToWorkerNow();
  }
}

function bindRangeControl(slider, outputEl, decimals, stateKey, parseFn) {
  slider.addEventListener("input", () => {
    const val = parseFn(slider.value);
    state[stateKey] = val;
    const formatted = decimals > 0 ? val.toFixed(decimals) : String(val);
    outputEl.textContent = formatted;
    syncSliderTrack(slider, formatted);
    scheduleHyperparams();
  });
  slider.addEventListener("change", sendHyperparamsNow);
}

function recordFrame(frame) {
  if (Array.isArray(frame.best) && frame.best.length === CELL_COUNT) {
    state.bestGrid = frame.best;
  }
  const gen = frame.generation ?? 0;
  if (gen === 0) {
    state.history = [{ gen: 0, best: frame.best_mse, mean: frame.mean_mse }];
  } else {
    state.history.push({ gen, best: frame.best_mse, mean: frame.mean_mse });
  }
  updateMetrics(frame);
  drawMatrix(els.bestWrap, els.bestCanvas, state.bestGrid);
  drawFitnessCurve();
}

function handleWorkerMessage(event) {
  const msg = event.data;
  if (!msg || typeof msg !== "object") return;

  if (msg.type === "status") {
    if (!state.isReady) {
      els.loadingStatus.textContent = msg.text || "Loading…";
    }
    return;
  }

  if (msg.type === "ready") {
    state.isReady = true;
    state.presets = msg.presets ?? {};
    if (state.presets[state.activePreset]) {
      state.targetGrid = [...state.presets[state.activePreset]];
    }
    els.loadingOverlay.hidden = true;
    els.loadingOverlay.classList.remove("is-error");
    updateRunControls();
    drawMatrix(els.targetWrap, els.targetCanvas, state.targetGrid);
    if (msg.frame) {
      recordFrame(msg.frame);
    }
    startEvolution();
    return;
  }

  if (msg.type === "frame") {
    if (state.pendingResets > 0) {
      if (msg.generation === 0) {
        state.pendingResets -= 1;
        if (state.pendingResets > 0) return;
      } else {
        return;
      }
    }
    recordFrame(msg);
    return;
  }

  if (msg.type === "error") {
    state.pendingResets = 0;
    state.isRunning = false;
    const message = msg.message || "Worker encountered an unexpected error.";
    if (!state.isReady) {
      showLoadingError(message);
    } else {
      showRuntimeBanner(`Worker error: ${message}`);
      updateRunControls();
    }
  }
}

function bindEvents() {
  for (const btn of els.presetButtons) {
    btn.addEventListener("click", () => applyPreset(btn.dataset.preset));
  }
  els.clearTargetBtn.addEventListener("click", clearTarget);

  els.targetCanvas.addEventListener("contextmenu", (event) => {
    event.preventDefault();
  });
  els.targetCanvas.addEventListener("pointerdown", handlePointerDown);
  els.targetCanvas.addEventListener("pointermove", handlePointerMove);
  els.targetCanvas.addEventListener("pointerup", handlePointerEnd);
  els.targetCanvas.addEventListener("pointercancel", handlePointerEnd);

  els.playPauseBtn.addEventListener("click", () => {
    if (state.isRunning) pauseEvolution();
    else startEvolution();
  });

  els.resetBtn.addEventListener("click", () => {
    resetEvolution(state.isRunning);
  });

  els.bannerResetBtn.addEventListener("click", () => {
    resetEvolution(true);
  });

  bindRangeControl(
    els.mutationRateSlider,
    els.mutationRateValue,
    2,
    "mutationRate",
    Number.parseFloat
  );
  bindRangeControl(
    els.mutationSigmaSlider,
    els.mutationSigmaValue,
    2,
    "mutationSigma",
    Number.parseFloat
  );
  bindRangeControl(
    els.popSizeSlider,
    els.popSizeValue,
    0,
    "popSize",
    (v) => Number.parseInt(v, 10)
  );

  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(() => drawAll());
    ro.observe(els.targetWrap);
    ro.observe(els.bestWrap);
    ro.observe(els.fitnessWrap);
  }
  window.addEventListener("resize", () => drawAll());

  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  if (typeof darkQuery.addEventListener === "function") {
    darkQuery.addEventListener("change", () => drawAll());
  }
  window.addEventListener("storage", (event) => {
    if (event.key === "color-scheme") {
      try {
        const meta = document.querySelector('meta[name="color-scheme"]');
        if (meta) meta.content = localStorage.getItem("color-scheme") ?? "light dark";
      } catch {}
      drawAll();
    }
  });
}

function init() {
  syncSliderTrack(els.mutationRateSlider, state.mutationRate.toFixed(2));
  syncSliderTrack(els.mutationSigmaSlider, state.mutationSigma.toFixed(2));
  syncSliderTrack(els.popSizeSlider, String(state.popSize));
  updateMetrics(null);
  updateRunControls();
  drawAll();
  bindEvents();

  try {
    worker = new Worker("./worker.js?v=1");
  } catch (err) {
    showLoadingError(`Unable to start Web Worker: ${err instanceof Error ? err.message : String(err)}`);
    return;
  }

  worker.addEventListener("message", handleWorkerMessage);
  worker.addEventListener("error", (event) => {
    state.pendingResets = 0;
    state.isRunning = false;
    const msg = event.message || "Failed to execute worker script.";
    if (!state.isReady) {
      showLoadingError(msg);
    } else {
      showRuntimeBanner(`Worker error: ${msg}`);
      updateRunControls();
    }
  });

  postToWorker({
    type: "init",
    preset: state.activePreset,
    popSize: state.popSize,
    mutationRate: state.mutationRate,
    mutationSigma: state.mutationSigma,
  });
}

init();
