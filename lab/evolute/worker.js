const PYODIDE_INDEX_URL = "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/";
const BATCH_GENERATIONS = 3;

let loadScriptError = null;
try {
  importScripts(`${PYODIDE_INDEX_URL}pyodide.js`);
} catch (err) {
  loadScriptError = err;
}

let pyodide = null;
let evolverModule = null;
let evolver = null;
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
  if (evolverModule) {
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
    postStatus("Loading Evolute...");
    const [zipBytes, evolverBytes] = await Promise.all([
      fetchBytes("./evolute.zip"),
      fetchBytes("./evolver.py"),
    ]);
    if (!pyodide.FS.analyzePath("/ev").exists) {
      pyodide.FS.mkdir("/ev");
    }
    pyodide.FS.writeFile("/ev/evolute.zip", zipBytes);
    pyodide.FS.writeFile("/ev/evolver.py", evolverBytes);
    pyodide.runPython(
      [
        "import importlib",
        "import sys",
        'for _path in ("/ev", "/ev/evolute.zip"):',
        "    if _path not in sys.path:",
        "        sys.path.insert(0, _path)",
        "importlib.invalidate_caches()",
      ].join("\n")
    );
    evolverModule = pyodide.pyimport("evolver");
  })();
  try {
    await bootPromise;
  } catch (err) {
    bootPromise = null;
    throw err;
  }
}

function toPyTarget(target) {
  if (target === undefined || target === null) {
    return undefined;
  }
  return Array.isArray(target) ? pyodide.toPy(target) : target;
}

function readPresets() {
  const presetsProxy = evolverModule.PRESETS;
  const keysProxy = presetsProxy.keys();
  const presets = {};
  try {
    const keys = keysProxy.toJs();
    for (const key of keys) {
      const gridProxy = presetsProxy.get(key);
      let flatProxy = null;
      let listProxy = null;
      try {
        flatProxy = gridProxy.ravel();
        listProxy = flatProxy.tolist();
        presets[key] = listProxy.toJs();
      } finally {
        destroyIfProxy(listProxy);
        destroyIfProxy(flatProxy);
        destroyIfProxy(gridProxy);
      }
    }
  } finally {
    destroyIfProxy(keysProxy);
    destroyIfProxy(presetsProxy);
  }
  return presets;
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
  if (!running || batchGeneration !== generation || !evolver) {
    return;
  }
  try {
    const frame = readFrame(evolver.step(BATCH_GENERATIONS));
    if (!running || batchGeneration !== generation) {
      return;
    }
    self.postMessage({ type: "frame", ...frame });
    scheduleBatch();
  } catch (err) {
    running = false;
    postError(err);
  }
}

function requireEvolver() {
  if (!evolver) {
    throw new Error("Evolver is not initialized");
  }
}

async function handleInit(msg) {
  stopLoop();
  await ensureRuntime();
  destroyIfProxy(evolver);
  evolver = null;
  const presets = readPresets();
  const presetName = msg.preset ?? "invader";
  const target = msg.target ?? presets[presetName] ?? presets.invader;
  const popSize = msg.popSize ?? 50;
  const mutationRate = msg.mutationRate ?? 0.05;
  const mutationSigma = msg.mutationSigma ?? 0.2;
  const pyTarget = toPyTarget(target);
  try {
    evolver = evolverModule.Evolver(pyTarget, popSize, mutationRate, mutationSigma);
  } finally {
    destroyIfProxy(pyTarget);
  }
  const frame = readFrame(evolver.step(0));
  self.postMessage({ type: "ready", presets, frame });
}

function handleStart() {
  requireEvolver();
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
  requireEvolver();
  const wasRunning = running;
  generation += 1;
  clearPendingTimer();
  let frame;
  try {
    frame = readFrame(
      evolver.reset(
        msg.popSize ?? undefined,
        msg.mutationRate ?? undefined,
        msg.mutationSigma ?? undefined
      )
    );
  } catch (err) {
    running = false;
    throw err;
  }
  self.postMessage({ type: "frame", ...frame });
  if (wasRunning) {
    scheduleBatch();
  }
}

function handleSetHyperparams(msg) {
  requireEvolver();
  evolver.update_hyperparams(
    msg.mutationRate ?? undefined,
    msg.mutationSigma ?? undefined,
    msg.popSize ?? undefined
  );
}

function handleSetTarget(msg) {
  requireEvolver();
  const wasRunning = running;
  generation += 1;
  clearPendingTimer();
  const pyTarget = toPyTarget(msg.target);
  let frame;
  try {
    frame = readFrame(evolver.set_target(pyTarget));
  } catch (err) {
    running = false;
    throw err;
  } finally {
    destroyIfProxy(pyTarget);
  }
  self.postMessage({ type: "frame", ...frame });
  if (wasRunning) {
    scheduleBatch();
  }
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
    case "setTarget":
      handleSetTarget(msg);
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
