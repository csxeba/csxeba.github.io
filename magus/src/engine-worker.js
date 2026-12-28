import { engineReply } from "./server-error.js";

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
      postReplies(engineReply(() => host.tick()));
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

function reportProgress(percent, stage) {
  self.postMessage({ op: "progress", percent: Math.round(percent), stage });
}

async function downloadArchive(response) {
  if (
    response.body === undefined ||
    response.body === null ||
    typeof response.body.getReader !== "function"
  ) {
    return new Uint8Array(await response.arrayBuffer());
  }
  const header = response.headers?.get?.("Content-Length");
  const total = header === null || header === undefined ? Number.NaN : Number(header);
  const hasTotal = Number.isFinite(total) && total > 0;
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  if (!hasTotal) {
    reportProgress(68, "Játékmotor letöltése…");
  }
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    if (!value || value.length === 0) {
      continue;
    }
    chunks.push(value);
    received += value.length;
    if (hasTotal) {
      reportProgress(52 + Math.min(28, (received / total) * 28), "Játékmotor letöltése…");
    }
  }
  reportProgress(80, "Játékmotor letöltése…");
  const archive = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    archive.set(chunk, offset);
    offset += chunk.length;
  }
  return archive;
}

async function createHost() {
  reportProgress(5, "Pyodide környezet betöltése…");
  const { loadPyodide } = await import(
    new URL("../vendor/pyodide/pyodide.mjs", import.meta.url).href
  );
  reportProgress(18, "Python futtatókörnyezet indítása…");
  const pyodide = await loadPyodide({
    indexURL: new URL("../vendor/pyodide/", import.meta.url).href,
  });
  reportProgress(52, "Játékmotor letöltése…");
  const response = await fetch(new URL("../engine/bundle.zip", import.meta.url));
  if (!response.ok) {
    throw new Error(`A játékmotor csomagja nem érhető el (${response.status}).`);
  }
  const archive = await downloadArchive(response);
  reportProgress(84, "Játékmotor kibontása…");
  pyodide.unpackArchive(archive, "zip", { extractDir: "/app" });
  reportProgress(92, "Szabályrendszer inicializálása…");
  pyodide.runPython(
    'import sys\nsys.path.insert(0, "/app/engine")\nfrom magus_api.browser import BrowserHost\nhost = BrowserHost()',
  );
  reportProgress(96, "Katalógus előkészítése…");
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
        readyPromise = null;
        self.postMessage({ op: "fatal", message: errorMessage(error) });
        return null;
      },
    );
  }
  return readyPromise;
}

async function handle(data) {
  if (data.op === "warmup") {
    const loaded = await loadHost();
    if (loaded === null) {
      self.postMessage({
        op: "error",
        id: data.id,
        message: "A játékmotor nem érhető el.",
      });
    } else {
      self.postMessage({ op: "result", id: data.id, value: true });
    }
    return;
  }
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
    if (data.op === "missions" || data.op === "campaigns") {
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
  if (data.op === "campaigns") {
    try {
      const value = JSON.parse(loaded.campaigns());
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
      postReplies(engineReply(() => loaded.handle(data.text)));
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
