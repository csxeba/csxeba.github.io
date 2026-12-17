const EXPLORE_TICK_MS = 100;

let host = null;
let tickTimer = null;
let readyPromise = null;
let currentSession = null;

function errorMessage(error) {
  if (error instanceof Error && error.message !== "") {
    return error.message;
  }
  return String(error);
}

function stopTicking() {
  if (tickTimer !== null) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
}

function postReplies(encoded) {
  for (const reply of JSON.parse(encoded)) {
    self.postMessage({ op: "message", session: currentSession, text: JSON.stringify(reply) });
  }
}

function startTicking() {
  if (host === null || !host.is_exploring() || tickTimer !== null) {
    return;
  }
  tickTimer = setInterval(() => {
    if (host === null) {
      stopTicking();
      return;
    }
    try {
      postReplies(host.tick());
    } catch (error) {
      self.postMessage({ op: "fatal", message: errorMessage(error) });
      stopTicking();
      return;
    }
    if (!host.is_exploring()) {
      stopTicking();
    }
  }, EXPLORE_TICK_MS);
}

async function createHost() {
  const { loadPyodide } = await import(
    new URL("../vendor/pyodide/pyodide.mjs", import.meta.url).href
  );
  const pyodide = await loadPyodide({
    indexURL: new URL("../vendor/pyodide/", import.meta.url).href,
  });
  const response = await fetch(new URL("../engine/bundle.zip", import.meta.url));
  if (!response.ok) {
    throw new Error(`A játékmotor csomagja nem érhető el (${response.status}).`);
  }
  const archive = await response.arrayBuffer();
  pyodide.unpackArchive(archive, "zip", { extractDir: "/app" });
  pyodide.runPython(
    'import sys\nsys.path.insert(0, "/app/engine")\nfrom magus_api.browser import BrowserHost\nhost = BrowserHost()',
  );
  return pyodide.globals.get("host");
}

function loadHost() {
  if (readyPromise === null) {
    readyPromise = createHost().then(
      (created) => {
        host = created;
        return created;
      },
      (error) => {
        self.postMessage({ op: "fatal", message: errorMessage(error) });
        return null;
      },
    );
  }
  return readyPromise;
}

async function handle(data) {
  if (data.op === "close") {
    const loaded = await loadHost();
    stopTicking();
    if (loaded !== null) {
      loaded.close();
    }
    return;
  }
  const loaded = await loadHost();
  if (loaded === null) {
    if (data.op === "missions") {
      self.postMessage({
        op: "error",
        id: data.id,
        message: "A játékmotor nem érhető el.",
      });
    }
    return;
  }
  if (data.op === "missions") {
    try {
      const value = JSON.parse(loaded.missions());
      self.postMessage({ op: "result", id: data.id, value });
    } catch (error) {
      self.postMessage({ op: "error", id: data.id, message: errorMessage(error) });
    }
    return;
  }
  if (data.op === "send") {
    if (currentSession !== data.session) {
      currentSession = data.session;
      stopTicking();
      loaded.close();
    }
    try {
      postReplies(loaded.handle(data.text));
    } catch (error) {
      self.postMessage({ op: "fatal", message: errorMessage(error) });
      stopTicking();
      return;
    }
    if (loaded.is_exploring()) {
      startTicking();
    } else {
      stopTicking();
    }
  }
}

self.addEventListener("message", (event) => {
  handle(event.data);
});
