const MIN_LAYERS = 1;
const MAX_LAYERS = 3;
const MIN_NEURONS = 1;
const MAX_NEURONS = 15;

const X_MIN = -10;
const X_MAX = 10;
const Y_MIN = -2.2;
const Y_MAX = 2.2;
const GAP_MIN = -3;
const GAP_MAX = 1;
const X_TICKS = [-10, -5, -3, 1, 5, 10];
const Y_TICKS = [-1, 0, 1];

const SVG_NS = "http://www.w3.org/2000/svg";

const state = {
  layers: [15, 15],
  dropout: 0.10,
  lr: 0.010,
  isReady: false,
  isRunning: false,
  isDiverged: false,
  pendingResets: 0,
  activeLayerIndex: -1,
  dataset: null,
  latestFrame: null,
  hyperparamTimer: null,
};

const els = {
  canvasWrap: document.getElementById("canvas-wrap"),
  canvas: document.getElementById("plot-canvas"),
  loadingOverlay: document.getElementById("loading-overlay"),
  loadingStatus: document.getElementById("loading-status"),
  divergenceBanner: document.getElementById("divergence-banner"),
  divergenceText: document.getElementById("divergence-text"),
  bannerResetBtn: document.getElementById("banner-reset-btn"),
  epochValue: document.getElementById("epoch-value"),
  lossValue: document.getElementById("loss-value"),
  archSummary: document.getElementById("arch-summary"),
  archSvg: document.getElementById("arch-svg"),
  layerControls: document.getElementById("layer-controls"),
  addLayerBtn: document.getElementById("add-layer-btn"),
  removeLayerBtn: document.getElementById("remove-layer-btn"),
  dropoutSlider: document.getElementById("dropout-slider"),
  dropoutValue: document.getElementById("dropout-value"),
  lrSlider: document.getElementById("lr-slider"),
  lrValue: document.getElementById("lr-value"),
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

function readThemeColors() {
  const styles = getComputedStyle(document.body);
  return {
    paper: styles.getPropertyValue("--paper").trim() || "#fafaf7",
    ink: styles.getPropertyValue("--ink").trim() || "#101010",
    muted: styles.getPropertyValue("--muted").trim() || "#555550",
    accent: styles.getPropertyValue("--accent").trim() || "#d9381e",
    mono: styles.getPropertyValue("--f-mono").trim() || "monospace",
  };
}

function normalizeDataset(raw) {
  if (!raw) return null;
  return {
    xTrain: raw.xTrain ?? raw.x_train ?? [],
    yTrain: raw.yTrain ?? raw.y_train ?? [],
    xGrid: raw.xGrid ?? raw.x_grid ?? [],
    yTrue: raw.yTrue ?? raw.y_true ?? [],
  };
}

function formatLoss(loss) {
  if (typeof loss !== "number" || !Number.isFinite(loss)) {
    return "NaN";
  }
  if (loss > 0 && loss < 0.0001) {
    return loss.toExponential(2);
  }
  return loss.toFixed(4);
}

function updateMetrics(frame) {
  if (!frame) {
    els.epochValue.textContent = "0";
    els.lossValue.textContent = "—";
    return;
  }
  els.epochValue.textContent = String(frame.epoch ?? 0);
  els.lossValue.textContent = formatLoss(frame.loss);
}

function syncLayerControlStates() {
  const cards = els.layerControls.children;
  for (let i = 0; i < cards.length; i += 1) {
    const card = cards[i];
    const widthVal = state.layers[i];
    card.classList.toggle("is-active", i === state.activeLayerIndex);
    const countEl = card.querySelector(".bf-layer-count");
    if (countEl) countEl.textContent = `${widthVal}n`;
    const decBtn = card.querySelector('[data-action="dec"]');
    const incBtn = card.querySelector('[data-action="inc"]');
    if (decBtn) decBtn.disabled = !state.isReady || widthVal <= MIN_NEURONS;
    if (incBtn) incBtn.disabled = !state.isReady || widthVal >= MAX_NEURONS;
  }
}

function updateRunControls() {
  const ready = state.isReady;
  els.dropoutSlider.disabled = !ready;
  els.lrSlider.disabled = !ready;
  els.resetBtn.disabled = !ready;
  els.playPauseBtn.disabled = !ready || state.isDiverged;
  els.playPauseBtn.textContent = state.isRunning ? "Pause" : "Play";
  els.playPauseBtn.setAttribute("aria-pressed", String(state.isRunning));
  els.addLayerBtn.disabled = !ready || state.layers.length >= MAX_LAYERS;
  els.removeLayerBtn.disabled = !ready || state.layers.length <= MIN_LAYERS;
  syncLayerControlStates();
}

function showLoadingError(message) {
  els.loadingOverlay.hidden = false;
  els.loadingOverlay.classList.add("is-error");
  els.loadingStatus.textContent = message;
}

function showRuntimeBanner(message) {
  els.divergenceText.textContent = message;
  els.divergenceBanner.hidden = false;
}

function hideRuntimeBanner() {
  els.divergenceBanner.hidden = true;
}

function createSvgElement(tag, attrs) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, String(value));
  }
  return el;
}

function renderArchitectureDiagram() {
  const hidden = state.layers;
  els.archSummary.textContent = `1 → ${hidden.join(" → ")} → 1 · tanh + dropout`;

  const columns = [
    { kind: "input", label: "IN", units: 1, hiddenIndex: -1 },
    ...hidden.map((width, idx) => ({
      kind: "hidden",
      label: `H${idx + 1}`,
      units: width,
      hiddenIndex: idx,
    })),
    { kind: "output", label: "OUT", units: 1, hiddenIndex: -1 },
  ];

  const width = 360;
  const padX = 42;
  const topY = 26;
  const bottomY = 178;
  const spanX = columns.length > 1 ? (width - padX * 2) / (columns.length - 1) : 0;

  const positions = columns.map((col, colIdx) => {
    const cx = padX + colIdx * spanX;
    const spanY = bottomY - topY;
    const stepY = spanY / (col.units + 1);
    const nodes = [];
    for (let i = 0; i < col.units; i += 1) {
      nodes.push({
        x: cx,
        y: topY + stepY * (i + 1),
        kind: col.kind,
        hiddenIndex: col.hiddenIndex,
      });
    }
    return { col, cx, nodes, stepY };
  });

  const fragment = document.createDocumentFragment();
  const edgeGroup = createSvgElement("g", {});
  const nodeGroup = createSvgElement("g", {});
  const labelGroup = createSvgElement("g", {});

  for (let c = 0; c < positions.length - 1; c += 1) {
    const left = positions[c];
    const right = positions[c + 1];
    const edgeHighlighted =
      state.activeLayerIndex !== -1 &&
      (left.col.hiddenIndex === state.activeLayerIndex ||
        right.col.hiddenIndex === state.activeLayerIndex);

    for (const a of left.nodes) {
      for (const b of right.nodes) {
        edgeGroup.append(
          createSvgElement("line", {
            x1: a.x.toFixed(1),
            y1: a.y.toFixed(1),
            x2: b.x.toFixed(1),
            y2: b.y.toFixed(1),
            class: edgeHighlighted ? "bf-edge is-active" : "bf-edge",
          })
        );
      }
    }
  }

  for (const pos of positions) {
    const colLabel = createSvgElement("text", {
      x: pos.cx.toFixed(1),
      y: 16,
      class: "bf-col-label",
    });
    colLabel.textContent = pos.col.label;
    labelGroup.append(colLabel);

    for (const node of pos.nodes) {
      const isOutput = node.kind === "output";
      const isHidden = node.kind === "hidden";
      const isActive = isHidden && node.hiddenIndex === state.activeLayerIndex;
      const classes = ["bf-node"];
      if (isOutput) classes.push("bf-node-output");
      if (isHidden) classes.push("bf-node-hidden");
      if (isActive) classes.push("is-active");

      const hiddenR = Math.min(11.5, Math.max(4.0, pos.stepY * 0.36));
      nodeGroup.append(
        createSvgElement("circle", {
          cx: node.x.toFixed(1),
          cy: node.y.toFixed(1),
          r: isHidden ? hiddenR.toFixed(1) : 13.5,
          class: classes.join(" "),
        })
      );

      if (node.kind === "input" || node.kind === "output") {
        const text = createSvgElement("text", {
          x: node.x.toFixed(1),
          y: node.y.toFixed(1),
          class: "bf-node-label",
        });
        text.textContent = node.kind === "input" ? "x" : "ŷ";
        nodeGroup.append(text);
      }
    }
  }

  fragment.append(edgeGroup, nodeGroup, labelGroup);
  els.archSvg.replaceChildren(fragment);
}

function buildLayerControls() {
  const cards = state.layers.map((_, idx) => {
    const card = document.createElement("div");
    card.className = "bf-layer-card";

    const meta = document.createElement("div");
    meta.className = "bf-layer-meta";
    const nameEl = document.createElement("span");
    nameEl.className = "bf-layer-name";
    nameEl.textContent = `H${idx + 1}`;
    const countEl = document.createElement("span");
    countEl.className = "bf-layer-count";
    meta.append(nameEl, countEl);

    const stepper = document.createElement("div");
    stepper.className = "bf-stepper";

    const decBtn = document.createElement("button");
    decBtn.type = "button";
    decBtn.className = "bf-btn bf-btn-sm";
    decBtn.dataset.action = "dec";
    decBtn.textContent = "−";
    decBtn.setAttribute("aria-label", `Remove neuron from hidden layer ${idx + 1}`);
    decBtn.addEventListener("click", () => updateNeuronCount(idx, -1));

    const incBtn = document.createElement("button");
    incBtn.type = "button";
    incBtn.className = "bf-btn bf-btn-sm";
    incBtn.dataset.action = "inc";
    incBtn.textContent = "+";
    incBtn.setAttribute("aria-label", `Add neuron to hidden layer ${idx + 1}`);
    incBtn.addEventListener("click", () => updateNeuronCount(idx, 1));

    card.addEventListener("mouseenter", () => setActiveLayer(idx));
    card.addEventListener("mouseleave", () => setActiveLayer(-1));
    card.addEventListener("focusin", () => setActiveLayer(idx));
    card.addEventListener("focusout", (event) => {
      if (!card.contains(event.relatedTarget)) {
        setActiveLayer(-1);
      }
    });

    stepper.append(decBtn, incBtn);
    card.append(meta, stepper);
    return card;
  });

  els.layerControls.replaceChildren(...cards);
}

function renderArchitecture(rebuildCards = true) {
  renderArchitectureDiagram();
  if (rebuildCards || els.layerControls.children.length !== state.layers.length) {
    buildLayerControls();
  }
  updateRunControls();
}

function setActiveLayer(idx) {
  if (state.activeLayerIndex === idx) return;
  state.activeLayerIndex = idx;
  syncLayerControlStates();
  renderArchitectureDiagram();
}

function drawPlot() {
  const rect = els.canvasWrap.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const dpr = window.devicePixelRatio || 1;
  const targetW = Math.max(1, Math.round(rect.width * dpr));
  const targetH = Math.max(1, Math.round(rect.height * dpr));

  if (els.canvas.width !== targetW || els.canvas.height !== targetH) {
    els.canvas.width = targetW;
    els.canvas.height = targetH;
  }

  const ctx = els.canvas.getContext("2d");
  if (!ctx) return;

  const w = rect.width;
  const h = rect.height;
  const theme = readThemeColors();

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = theme.paper;
  ctx.fillRect(0, 0, w, h);

  const pad = {
    left: Math.max(36, Math.round(w * 0.065)),
    right: 16,
    top: 18,
    bottom: 28,
  };
  const plotW = Math.max(1, w - pad.left - pad.right);
  const plotH = Math.max(1, h - pad.top - pad.bottom);

  const mapX = (x) => pad.left + ((x - X_MIN) / (X_MAX - X_MIN)) * plotW;
  const mapY = (y) => pad.top + ((Y_MAX - y) / (Y_MAX - Y_MIN)) * plotH;

  const gapLeft = mapX(GAP_MIN);
  const gapRight = mapX(GAP_MAX);

  ctx.save();
  ctx.fillStyle = theme.ink;
  ctx.globalAlpha = 0.06;
  ctx.fillRect(gapLeft, pad.top, gapRight - gapLeft, plotH);

  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.25;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(gapLeft, pad.top);
  ctx.lineTo(gapLeft, pad.top + plotH);
  ctx.moveTo(gapRight, pad.top);
  ctx.lineTo(gapRight, pad.top + plotH);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = theme.muted;
  ctx.globalAlpha = 0.9;
  ctx.font = `600 10px ${theme.mono}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  if (gapRight - gapLeft >= 58) {
    ctx.fillText("GAP (-3, +1)", (gapLeft + gapRight) / 2, pad.top + 6);
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 1;
  for (const xTick of X_TICKS) {
    const px = Math.round(mapX(xTick)) + 0.5;
    ctx.globalAlpha = 0.1;
    ctx.beginPath();
    ctx.moveTo(px, pad.top);
    ctx.lineTo(px, pad.top + plotH);
    ctx.stroke();
  }
  for (const yTick of Y_TICKS) {
    const py = Math.round(mapY(yTick)) + 0.5;
    ctx.globalAlpha = yTick === 0 ? 0.24 : 0.1;
    ctx.beginPath();
    ctx.moveTo(pad.left, py);
    ctx.lineTo(pad.left + plotW, py);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(pad.left, pad.top, plotW, plotH);
  ctx.clip();

  const frame = state.latestFrame;
  const dataset = state.dataset;

  if (frame && Array.isArray(frame.x) && frame.x.length > 1) {
    const xs = frame.x;
    const means = frame.mean;
    const stds = frame.std;

    const drawBand = (multiplier, alpha) => {
      ctx.save();
      ctx.fillStyle = theme.accent;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      for (let i = 0; i < xs.length; i += 1) {
        const s = Math.max(0, stds[i] ?? 0);
        const px = mapX(xs[i]);
        const py = mapY(means[i] + multiplier * s);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let i = xs.length - 1; i >= 0; i -= 1) {
        const s = Math.max(0, stds[i] ?? 0);
        const px = mapX(xs[i]);
        const py = mapY(means[i] - multiplier * s);
        ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    drawBand(2, 0.14);
    drawBand(1, 0.28);
  }

  if (dataset && dataset.xGrid.length > 1) {
    ctx.save();
    ctx.strokeStyle = theme.ink;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.75;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    for (let i = 0; i < dataset.xGrid.length; i += 1) {
      const px = mapX(dataset.xGrid[i]);
      const py = mapY(dataset.yTrue[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  if (dataset && dataset.xTrain.length > 0) {
    ctx.save();
    ctx.fillStyle = theme.ink;
    ctx.globalAlpha = 0.78;
    for (let i = 0; i < dataset.xTrain.length; i += 1) {
      const px = mapX(dataset.xTrain[i]);
      const py = mapY(dataset.yTrain[i]);
      ctx.beginPath();
      ctx.arc(px, py, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (frame && Array.isArray(frame.x) && frame.x.length > 1) {
    ctx.save();
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < frame.x.length; i += 1) {
      const yVal = frame.mean[i];
      if (!Number.isFinite(yVal)) {
        started = false;
        continue;
      }
      const px = mapX(frame.x[i]);
      const py = mapY(yVal);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();

  ctx.save();
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.85;
  ctx.strokeRect(pad.left + 0.5, pad.top + 0.5, plotW - 1, plotH - 1);

  ctx.fillStyle = theme.muted;
  ctx.font = `500 11px ${theme.mono}`;
  ctx.globalAlpha = 1;

  ctx.textBaseline = "top";
  for (const xTick of X_TICKS) {
    const px = mapX(xTick);
    if (xTick === X_MIN) ctx.textAlign = "left";
    else if (xTick === X_MAX) ctx.textAlign = "right";
    else ctx.textAlign = "center";
    ctx.fillText(String(xTick), px, pad.top + plotH + 6);
  }

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const yTick of Y_TICKS) {
    ctx.fillText(String(yTick), pad.left - 8, mapY(yTick));
  }
  ctx.restore();
}

function postToWorker(payload) {
  if (!worker) return;
  worker.postMessage(payload);
}

function startTraining() {
  if (!state.isReady || state.isDiverged || state.isRunning) return;
  state.isRunning = true;
  updateRunControls();
  postToWorker({ type: "start" });
}

function pauseTraining() {
  if (!state.isReady || !state.isRunning) return;
  state.isRunning = false;
  updateRunControls();
  postToWorker({ type: "pause" });
}

function resetTraining(autoStart) {
  if (!state.isReady) return;
  clearPendingHyperparamTimer();
  state.isDiverged = false;
  state.pendingResets += 1;
  hideRuntimeBanner();
  updateMetrics(null);
  postToWorker({
    type: "reset",
    layers: [...state.layers],
    dropout: state.dropout,
    lr: state.lr,
  });
  if (autoStart) {
    state.isRunning = true;
    postToWorker({ type: "start" });
  } else {
    state.isRunning = false;
  }
  updateRunControls();
}

function updateNeuronCount(layerIndex, delta) {
  if (!state.isReady) return;
  const current = state.layers[layerIndex];
  const next = Math.max(MIN_NEURONS, Math.min(MAX_NEURONS, current + delta));
  if (next === current) return;
  state.layers[layerIndex] = next;
  renderArchitecture(false);
  resetTraining(state.isRunning || state.isDiverged);
}

function addHiddenLayer() {
  if (!state.isReady || state.layers.length >= MAX_LAYERS) return;
  const width = state.layers[state.layers.length - 1] ?? 3;
  state.layers.push(width);
  renderArchitecture(true);
  resetTraining(state.isRunning || state.isDiverged);
}

function removeHiddenLayer() {
  if (!state.isReady || state.layers.length <= MIN_LAYERS) return;
  state.layers.pop();
  state.activeLayerIndex = -1;
  renderArchitecture(true);
  resetTraining(state.isRunning || state.isDiverged);
}

function clearPendingHyperparamTimer() {
  if (state.hyperparamTimer !== null) {
    clearTimeout(state.hyperparamTimer);
    state.hyperparamTimer = null;
  }
}

function sendHyperparamsNow() {
  clearPendingHyperparamTimer();
  if (!state.isReady) return;
  postToWorker({
    type: "setHyperparams",
    dropout: state.dropout,
    lr: state.lr,
  });
}

function scheduleHyperparams() {
  if (!state.isReady) return;
  if (state.hyperparamTimer !== null) return;
  state.hyperparamTimer = setTimeout(() => {
    state.hyperparamTimer = null;
    postToWorker({
      type: "setHyperparams",
      dropout: state.dropout,
      lr: state.lr,
    });
  }, 50);
}

function bindRangeControl(slider, outputEl, decimals, stateKey) {
  slider.addEventListener("input", () => {
    const val = Number.parseFloat(slider.value);
    state[stateKey] = val;
    const formatted = val.toFixed(decimals);
    outputEl.textContent = formatted;
    syncSliderTrack(slider, formatted);
    scheduleHyperparams();
  });
  slider.addEventListener("change", sendHyperparamsNow);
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
    state.isDiverged = Boolean(msg.frame?.diverged);
    state.dataset = normalizeDataset(msg.dataset);
    state.latestFrame = msg.frame ?? null;
    els.loadingOverlay.hidden = true;
    els.loadingOverlay.classList.remove("is-error");
    renderArchitecture(false);
    updateMetrics(state.latestFrame);
    drawPlot();
    if (!state.isDiverged) {
      startTraining();
    } else {
      showRuntimeBanner("Training diverged (NaN/Inf weights). Lower the learning rate and reset.");
    }
    return;
  }

  if (msg.type === "frame") {
    if (state.pendingResets > 0) {
      if (msg.epoch === 0) {
        state.pendingResets -= 1;
        if (state.pendingResets > 0) return;
      } else {
        return;
      }
    }

    state.latestFrame = msg;
    updateMetrics(msg);
    drawPlot();

    if (msg.diverged && !state.isDiverged) {
      state.isDiverged = true;
      state.isRunning = false;
      postToWorker({ type: "pause" });
      showRuntimeBanner("Training diverged (NaN/Inf weights). Lower the learning rate and reset.");
      updateRunControls();
    }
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
  els.addLayerBtn.addEventListener("click", addHiddenLayer);
  els.removeLayerBtn.addEventListener("click", removeHiddenLayer);

  els.playPauseBtn.addEventListener("click", () => {
    if (state.isRunning) pauseTraining();
    else startTraining();
  });

  els.resetBtn.addEventListener("click", () => {
    resetTraining(state.isRunning || state.isDiverged);
  });

  els.bannerResetBtn.addEventListener("click", () => {
    resetTraining(true);
  });

  bindRangeControl(els.dropoutSlider, els.dropoutValue, 2, "dropout");
  bindRangeControl(els.lrSlider, els.lrValue, 3, "lr");

  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(() => drawPlot());
    ro.observe(els.canvasWrap);
  }
  window.addEventListener("resize", () => drawPlot());

  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  if (typeof darkQuery.addEventListener === "function") {
    darkQuery.addEventListener("change", () => drawPlot());
  }
  window.addEventListener("storage", (event) => {
    if (event.key === "color-scheme") {
      try {
        const meta = document.querySelector('meta[name="color-scheme"]');
        if (meta) meta.content = localStorage.getItem("color-scheme") ?? "light dark";
      } catch {}
      drawPlot();
    }
  });
}

function init() {
  syncSliderTrack(els.dropoutSlider, state.dropout.toFixed(2));
  syncSliderTrack(els.lrSlider, state.lr.toFixed(3));
  renderArchitecture(true);
  updateMetrics(null);
  drawPlot();
  bindEvents();

  try {
    worker = new Worker("./worker.js?v=3");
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
    layers: [...state.layers],
    dropout: state.dropout,
    lr: state.lr,
  });
}

init();
