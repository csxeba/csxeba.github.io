const PYODIDE_INDEX_URL = "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/";
const BATCH_EPOCHS = 5;

let loadScriptError = null;
try {
  importScripts(`${PYODIDE_INDEX_URL}pyodide.js`);
} catch (err) {
  loadScriptError = err;
}

let pyodide = null;
let trainerModule = null;
let trainer = null;
let bootPromise = null;
let running = false;
let generation = 0;
let timerId = null;
let messageQueue = Promise.resolve();

function postStatus(text) {
  self.postMessage({ type: "status", text });
}

function postError(err) {
  self.postMessage({ type: "error", message: String(err) });
}

function destroyIfProxy(value) {
  if (value && typeof value.destroy === "function") {
    value.destroy();
  }
}

function clearPendingTimer() {
  if (timerId !== null) {
    clearTimeout(timerId);
    timerId = null;
  }
}

function stopLoop() {
  running = false;
  generation += 1;
  clearPendingTimer();
}

async function fetchBytes(url) {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status}`);
  }
  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

async function ensureRuntime() {
  if (trainerModule) {
    return;
  }
  if (bootPromise) {
    await bootPromise;
    return;
  }
  bootPromise = (async () => {
    if (loadScriptError) {
      throw loadScriptError;
    }
    postStatus("Loading Pyodide runtime...");
    pyodide = await loadPyodide({ indexURL: PYODIDE_INDEX_URL });
    postStatus("Loading NumPy...");
    await pyodide.loadPackage("numpy");
    postStatus("Loading BrainForge...");
    const [zipBytes, trainerBytes] = await Promise.all([
      fetchBytes("./brainforge.zip"),
      fetchBytes("./trainer.py"),
    ]);
    if (!pyodide.FS.analyzePath("/bf").exists) {
      pyodide.FS.mkdir("/bf");
    }
    pyodide.FS.writeFile("/bf/brainforge.zip", zipBytes);
    pyodide.FS.writeFile("/bf/trainer.py", trainerBytes);
    pyodide.runPython(
      [
        "import importlib",
        "import sys",
        'for _path in ("/bf", "/bf/brainforge.zip"):',
        "    if _path not in sys.path:",
        "        sys.path.insert(0, _path)",
        "importlib.invalidate_caches()",
      ].join("\n")
    );
    trainerModule = pyodide.pyimport("trainer");
  })();
  try {
    await bootPromise;
  } catch (err) {
    bootPromise = null;
    throw err;
  }
}

function toPyLayers(layers) {
  if (layers === undefined || layers === null) {
    return undefined;
  }
  return Array.isArray(layers) ? pyodide.toPy(layers) : layers;
}

function readVector(datasetProxy, key) {
  const arrayProxy = datasetProxy.get(key);
  let listProxy = null;
  try {
    listProxy = arrayProxy.tolist();
    return listProxy.toJs();
  } finally {
    destroyIfProxy(listProxy);
    destroyIfProxy(arrayProxy);
  }
}

function readDataset(trainerInstance) {
  const datasetProxy = trainerInstance.dataset;
  try {
    return {
      xTrain: readVector(datasetProxy, "x_train"),
      yTrain: readVector(datasetProxy, "y_train"),
      xGrid: readVector(datasetProxy, "x_grid"),
      yTrue: readVector(datasetProxy, "y_true"),
    };
  } finally {
    destroyIfProxy(datasetProxy);
  }
}

function readFrame(frameProxy) {
  try {
    return frameProxy.toJs({ dict_converter: Object.fromEntries });
  } finally {
    destroyIfProxy(frameProxy);
  }
}

function scheduleBatch() {
  clearPendingTimer();
  const scheduledGeneration = generation;
  timerId = setTimeout(() => {
    timerId = null;
    runBatch(scheduledGeneration);
  }, 0);
}

function runBatch(batchGeneration) {
  if (!running || batchGeneration !== generation || !trainer) {
    return;
  }
  try {
    const frame = readFrame(trainer.step(BATCH_EPOCHS));
    if (!running || batchGeneration !== generation) {
      return;
    }
    self.postMessage({ type: "frame", ...frame });
    if (frame.diverged) {
      running = false;
      return;
    }
    scheduleBatch();
  } catch (err) {
    running = false;
    postError(err);
  }
}

function requireTrainer() {
  if (!trainer) {
    throw new Error("Trainer is not initialized");
  }
}

async function handleInit(msg) {
  stopLoop();
  await ensureRuntime();
  destroyIfProxy(trainer);
  trainer = null;
  const layers = msg.layers ?? [5, 5, 5];
  const dropout = msg.dropout ?? 0.1;
  const lr = msg.lr ?? 0.01;
  const pyLayers = toPyLayers(layers);
  try {
    trainer = trainerModule.Trainer(pyLayers, dropout, lr);
  } finally {
    destroyIfProxy(pyLayers);
  }
  const dataset = readDataset(trainer);
  const frame = readFrame(trainer.step(0));
  self.postMessage({ type: "ready", dataset, frame });
}

function handleStart() {
  requireTrainer();
  if (running) {
    return;
  }
  running = true;
  generation += 1;
  scheduleBatch();
}

function handlePause() {
  stopLoop();
}

function handleReset(msg) {
  requireTrainer();
  const wasRunning = running;
  generation += 1;
  clearPendingTimer();
  const pyLayers = toPyLayers(msg.layers);
  let frame;
  try {
    frame = readFrame(
      trainer.reset(pyLayers, msg.dropout ?? undefined, msg.lr ?? undefined)
    );
  } catch (err) {
    running = false;
    throw err;
  } finally {
    destroyIfProxy(pyLayers);
  }
  self.postMessage({ type: "frame", ...frame });
  if (wasRunning && !frame.diverged) {
    scheduleBatch();
  } else if (frame.diverged) {
    running = false;
  }
}

function handleSetHyperparams(msg) {
  requireTrainer();
  trainer.update_hyperparams(msg.dropout ?? undefined, msg.lr ?? undefined);
}

async function handleMessage(msg) {
  if (!msg || typeof msg.type !== "string") {
    throw new Error("Invalid worker message");
  }
  switch (msg.type) {
    case "init":
      await handleInit(msg);
      break;
    case "start":
      handleStart();
      break;
    case "pause":
      handlePause();
      break;
    case "reset":
      handleReset(msg);
      break;
    case "setHyperparams":
      handleSetHyperparams(msg);
      break;
    default:
      throw new Error(`Unknown message type: ${msg.type}`);
  }
}

self.onmessage = (event) => {
  messageQueue = messageQueue
    .then(() => handleMessage(event.data))
    .catch((err) => {
      postError(err);
    });
};
