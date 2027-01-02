let host = null;
let config = {};
let readyPromise = null;

function errorMessage(error) {
  if (error instanceof Error && error.message !== '') {
    return error.message;
  }
  return String(error);
}

function reportProgress(percent, stage) {
  self.postMessage({ op: 'progress', percent: Math.round(percent), stage });
}

async function downloadArchive(response) {
  if (
    response.body === undefined ||
    response.body === null ||
    typeof response.body.getReader !== 'function'
  ) {
    return new Uint8Array(await response.arrayBuffer());
  }
  const header = response.headers?.get?.('Content-Length');
  const total = header === null || header === undefined ? Number.NaN : Number(header);
  const hasTotal = Number.isFinite(total) && total > 0;
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  if (!hasTotal) {
    reportProgress(56, 'Szerkesztőmotor letöltése…');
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
      reportProgress(52 + Math.min(28, (received / total) * 28), 'Szerkesztőmotor letöltése…');
    }
  }
  reportProgress(80, 'Szerkesztőmotor letöltése…');
  const archive = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    archive.set(chunk, offset);
    offset += chunk.length;
  }
  return archive;
}

function defaultUrls() {
  return {
    pyodideUrl: new URL('../../vendor/pyodide/pyodide.mjs', import.meta.url).href,
    indexURL: new URL('../../vendor/pyodide/', import.meta.url).href,
    bundleUrl: new URL('../../engine/bundle.zip', import.meta.url).href,
  };
}

async function createHost() {
  const urls = defaultUrls();
  const pyodideUrl = config.pyodideUrl ?? urls.pyodideUrl;
  const indexURL = config.indexURL ?? urls.indexURL;
  const bundleUrl = config.bundleUrl ?? urls.bundleUrl;
  reportProgress(5, 'Python környezet betöltése…');
  const loaded = await import(pyodideUrl);
  reportProgress(18, 'Python futtatókörnyezet indítása…');
  const packageBaseUrl =
    config.packageBaseUrl ?? `https://cdn.jsdelivr.net/pyodide/v${loaded.version}/full/`;
  const pyodide = await loaded.loadPyodide({ indexURL, packageBaseUrl });
  reportProgress(38, 'Ellenőrző csomag betöltése…');
  try {
    await pyodide.loadPackage('jsonschema');
  } catch {
    reportProgress(48, 'Az ellenőrző csomag nem érhető el.');
  }
  reportProgress(52, 'Szerkesztőmotor letöltése…');
  const response = await fetch(bundleUrl);
  if (!response.ok) {
    throw new Error(`A szerkesztőmotor csomagja nem érhető el (${response.status}).`);
  }
  const archive = await downloadArchive(response);
  reportProgress(84, 'Szerkesztőmotor kibontása…');
  pyodide.unpackArchive(archive, 'zip', { extractDir: '/app' });
  reportProgress(92, 'Szerkesztő inicializálása…');
  pyodide.runPython(
    'import sys\nsys.path.insert(0, "/app/engine")\nfrom magus_editor.browser import BrowserEditorHost\nhost = BrowserEditorHost()',
  );
  reportProgress(96, 'Munkaterület előkészítése…');
  return pyodide.globals.get('host');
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
        self.postMessage({ op: 'fatal', message: errorMessage(error) });
        return null;
      },
    );
  }
  return readyPromise;
}

async function handle(data) {
  if (data === null || typeof data !== 'object') {
    return;
  }
  if (data.op === 'configure') {
    config = data.config && typeof data.config === 'object' ? data.config : {};
    return;
  }
  if (data.id === undefined || data.id === null) {
    return;
  }
  const loaded = await loadHost();
  if (loaded === null) {
    self.postMessage({
      id: data.id,
      ok: false,
      error: { message: 'A szerkesztőmotor nem érhető el.', status: 0, body: null },
    });
    return;
  }
  const method = data.op === 'import_package' || data.op === 'export_package'
    ? data.op
    : String(data.method ?? '');
  const params = data.op === 'import_package'
    ? [String(data.package ?? '')]
    : data.op === 'export_package'
      ? [typeof data.body === 'string' ? data.body : JSON.stringify(data.body ?? {})]
      : data.params ?? [];
  try {
    const envelope = JSON.parse(loaded.dispatch(method, JSON.stringify(params)));
    if (envelope.ok) {
      self.postMessage({ id: data.id, ok: true, result: envelope.result });
    } else {
      self.postMessage({ id: data.id, ok: false, error: envelope.error });
    }
  } catch (error) {
    self.postMessage({
      id: data.id,
      ok: false,
      error: { message: errorMessage(error), status: 500, body: null },
    });
  }
}

self.addEventListener('message', (event) => {
  handle(event.data);
});
