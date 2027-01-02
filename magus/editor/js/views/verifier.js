import { el } from '../dom.js';
import { renderE2eCharts } from '../verifier-charts.js';

const viewState = {
  mode: 'e2e',
  seeds: '20',
  ai: 'normal',
  maxPaths: '',
  running: false,
  jobId: null,
  progress: null,
  output: '',
  lastResult: null,
  lastError: null
};

let pollTimer = null;
let pollInFlight = false;
let pollFailures = 0;
let activeView = null;
let progressEl = null;
let progressTextEl = null;
let logEl = null;

function okRow(text) {
  const row = el('div', { className: 'issue-row is-ok' });
  row.append(el('div', {}, text));
  return row;
}

function appendStatStrip(scroll, items) {
  const strip = el('div', { className: 'stat-strip' });
  const columns = Math.min(Math.max(items.length, 1), 6);
  strip.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
  for (const [label, value] of items) {
    const box = el('div', { className: 'stat-box' });
    box.append(
      el('span', { className: 'stat-box-label' }, label),
      el('span', { className: 'stat-box-val' }, String(value))
    );
    strip.append(box);
  }
  scroll.append(strip);
}

function failureMeta(failure) {
  const parts = [];
  if (failure.detail) parts.push(String(failure.detail));
  if (Array.isArray(failure.sequence) && failure.sequence.length > 0) {
    parts.push(`lépések: ${failure.sequence.join(' → ')}`);
  }
  return parts.join(' · ');
}

function renderFuzzResult(scroll, report) {
  const failures = Array.isArray(report.failures) ? report.failures : [];
  const scenes = Array.isArray(report.scenes) ? report.scenes : [];
  appendStatStrip(scroll, [
    ['Jelenet', scenes.length],
    ['Állapot', report.total_states ?? 0],
    ['Tiltott próba', report.total_negative_probes ?? 0],
    ['Hiba', failures.length]
  ]);
  if (failures.length === 0) {
    scroll.append(okRow('A fuzzer nem talált hibát.'));
    return;
  }
  for (const failure of failures) {
    const row = el('div', { className: 'issue-row is-error' });
    const left = el('div');
    left.append(
      el('div', { className: 'list-item-title' }, `${failure.scene_id} — ${failure.kind}`),
      el('div', { className: 'list-item-meta' }, failureMeta(failure))
    );
    row.append(left);
    scroll.append(row);
  }
}

function renderE2eResult(scroll, report) {
  const paths = Array.isArray(report.paths) ? report.paths : [];
  const tiers = Array.isArray(report.ai_tiers) ? report.ai_tiers : [];
  const sum = (key) => paths.reduce((total, path) => total + Number(path[key] || 0), 0);
  const stuck = sum('stuck');
  appendStatStrip(scroll, [
    ['Gépi játékos', tiers.join(', ') || '—'],
    ['Kezdőérték', report.seeds ?? 0],
    ['Futás', sum('seeds')],
    ['Győzelem', sum('victories')],
    ['Vereség', sum('defeats')],
    ['Elakadás', stuck]
  ]);
  const variants = Array.isArray(report.variants) ? report.variants : [];
  for (const variant of variants) {
    if (!variant || typeof variant !== 'object') continue;
    const fights = Number(variant.fights || 0);
    const wins = Number(variant.wins || 0);
    const pct = fights > 0 ? `${((100 * wins) / fights).toFixed(1)}%` : '0.0%';
    const goals = Array.isArray(variant.win_goals)
      ? variant.win_goals.map(([key, count]) => `${key} ${count}×`).join(', ')
      : '';
    const row = el('div', { className: 'issue-row' });
    row.append(
      el(
        'div',
        {},
        `${variant.name}${Number.isInteger(variant.level) ? ` (${variant.level}. szint)` : ''}: ${pct} (${wins}/${fights}) · kör ${Number(variant.mean_rounds || 0).toFixed(1)}${goals ? ` · célok: ${goals}` : ''}`
      )
    );
    scroll.append(row);
  }
  scroll.append(renderE2eCharts(report));

  let issueCount = 0;
  const warnings = report.warnings && typeof report.warnings === 'object' ? report.warnings : {};
  for (const tier of Object.keys(warnings)) {
    for (const message of warnings[tier] || []) {
      issueCount += 1;
      const row = el('div', { className: 'issue-row is-warn' });
      row.append(el('div', {}, `[figyelmeztetés · ${tier}] ${message}`));
      scroll.append(row);
    }
  }

  const rows = [];
  for (const path of paths) {
    const row = el('div', { className: 'issue-row' });
    const left = el('div');
    const title = `[${path.ai}] ${path.label || path.plan_id}`;
    const meta = [
      `futás ${path.seeds}`,
      `győzelem ${path.victories}`,
      `vereség ${path.defeats}`,
      `félbehagyva ${path.abandoned}`,
      `befejezetlen ${path.unfinished}`,
      `elakadva ${path.stuck}`,
      `ezüst ${Number(path.mean_silver || 0).toFixed(1)}`,
      `arany ${Number(path.mean_gold || 0).toFixed(2)}`
    ].join(' · ');
    left.append(
      el('div', { className: 'list-item-title' }, title),
      el('div', { className: 'list-item-meta' }, meta)
    );
    row.append(left);
    rows.push(row);
  }
  for (const path of paths) {
    const label = `${path.ai}/${path.label || path.plan_id}`;
    for (const [reason, count] of path.stuck_reasons || []) {
      issueCount += 1;
      const row = el('div', { className: 'issue-row is-error' });
      row.append(el('div', {}, `[elakadás · ${label}] ${reason} (${count}×)`));
      rows.push(row);
    }
    for (const [message, count] of path.ui_failures || []) {
      issueCount += 1;
      const row = el('div', { className: 'issue-row is-error' });
      row.append(el('div', {}, `[UI hiba · ${label}] ${message} (${count}×)`));
      rows.push(row);
    }
  }
  if (stuck === 0 && issueCount === 0) {
    scroll.append(okRow('Az E2E futtatás nem talált elakadást vagy UI hibát.'));
  }
  for (const row of rows) scroll.append(row);
}

function renderResult(scroll) {
  if (viewState.lastError) {
    const row = el('div', { className: 'issue-row is-error' });
    row.append(el('div', {}, `Hiba: ${viewState.lastError}`));
    scroll.append(row);
  }
  const result = viewState.lastResult;
  if (result) {
    const exitCode = result.exit_code ?? '—';
    const report = result.report;
    if (result.mode === 'fuzz' && report) {
      renderFuzzResult(scroll, report);
    } else if (result.mode === 'e2e' && report) {
      renderE2eResult(scroll, report);
    } else {
      const row = el('div', { className: `issue-row ${result.ok ? 'is-ok' : 'is-error'}` });
      row.append(
        el(
          'div',
          {},
          result.ok
            ? 'A verifikáló sikeresen lefutott.'
            : `A verifikáló hibával állt le (kilépési kód: ${exitCode}).`
        )
      );
      scroll.append(row);
    }
    if (result.stdout) {
      const details = el('details', { className: 'verifier-output' });
      details.append(el('summary', {}, `Nyers kimenet (kilépési kód: ${exitCode})`));
      details.append(el('pre', {}, result.stdout));
      scroll.append(details);
    }
  }
}

function progressUnit(mode) {
  return mode === 'fuzz' ? 'jelenet-csomópont' : 'próba';
}

function updateLog(text) {
  if (!logEl) return;
  const next = text || '';
  if (logEl.textContent === next) return;
  const atBottom = logEl.scrollHeight - logEl.scrollTop - logEl.clientHeight <= 4;
  logEl.textContent = next;
  if (atBottom) logEl.scrollTop = logEl.scrollHeight;
}

function updateRunningNodes() {
  if (!progressEl || !progressTextEl) return;
  const progress = viewState.progress;
  const done = progress ? Number(progress.done) : null;
  const total = progress ? Number(progress.total) : null;
  const variant = progress && typeof progress.variant === 'string' ? progress.variant : '';
  if (Number.isFinite(done) && Number.isFinite(total) && total > 0) {
    progressEl.setAttribute('max', String(total));
    progressEl.setAttribute('value', String(done));
    progressTextEl.textContent = `${done}/${total} ${progressUnit(viewState.mode)}${variant ? ` · ${variant}` : ''}`;
  } else {
    progressEl.removeAttribute('value');
    progressEl.removeAttribute('max');
    progressTextEl.textContent = variant ? `Indul… · ${variant}` : 'Indul…';
  }
  const rows = progress && Array.isArray(progress.rows) ? progress.rows.map(String) : [];
  const logText = rows.length
    ? `${viewState.output}${viewState.output && !viewState.output.endsWith('\n') ? '\n' : ''}${rows.join('\n')}`
    : viewState.output;
  updateLog(logText);
}

function appendRunningBlock(scroll) {
  progressEl = el('progress', { className: 'verifier-progress' });
  progressTextEl = el('span', { className: 'verifier-progress-text' });
  logEl = el('pre', { className: 'verifier-log' });
  const row = el('div', { className: 'verifier-progress-row' });
  row.append(progressEl, progressTextEl);
  updateRunningNodes();
  scroll.append(row, logEl);
}

function stopPolling() {
  if (pollTimer !== null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  pollFailures = 0;
}

function rerenderActive() {
  if (!activeView) return;
  if (progressEl && progressEl.isConnected) {
    renderVerifierView(activeView.container, activeView.store, activeView.toast);
  }
}

function finishJob(status) {
  stopPolling();
  viewState.jobId = null;
  viewState.running = false;
  viewState.progress = null;
  viewState.output = typeof status.output === 'string' ? status.output : '';
  if (status.state === 'error') {
    viewState.lastError = status.error || 'A verifikáló hibával állt le.';
    viewState.lastResult = {
      mode: status.mode || viewState.mode,
      exit_code: null,
      ok: false,
      report: null,
      stdout: viewState.output
    };
    if (activeView) activeView.toast(`Verifikálási hiba: ${viewState.lastError}`, 'err');
  } else {
    const result = status.result || {};
    viewState.lastResult = {
      mode: status.mode || viewState.mode,
      exit_code: result.exit_code,
      ok: Boolean(result.ok),
      report: result.report ?? null,
      stdout: viewState.output
    };
    viewState.lastError = null;
    if (activeView) {
      activeView.toast(
        result.ok ? 'Verifikálás kész, nincs hiba.' : 'Verifikálás kész, hibákat talált.',
        result.ok ? 'ok' : 'err'
      );
    }
  }
  rerenderActive();
}

async function pollJob() {
  const jobId = viewState.jobId;
  if (!jobId) {
    stopPolling();
    return;
  }
  if (pollInFlight) return;
  pollInFlight = true;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`/api/verify/${encodeURIComponent(jobId)}`, {
      cache: 'no-store',
      signal: controller.signal
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (viewState.jobId !== jobId) return;
    pollFailures = 0;
    if (res.status === 404) {
      finishJob({
        state: 'error',
        error: 'A futás nem található (újraindult a szerver?)',
        output: viewState.output
      });
      return;
    }
    if (!res.ok) {
      finishJob({ state: 'error', error: data?.error || `HTTP ${res.status}`, output: viewState.output });
      return;
    }
    if (!data || typeof data !== 'object') {
      finishJob({
        state: 'error',
        error: 'A szerver hibás választ adott a lekérdezésre.',
        output: viewState.output
      });
      return;
    }
    if (typeof data.mode === 'string' && data.mode) viewState.mode = data.mode;
    if (data.state === 'running') {
      viewState.progress = data.progress && typeof data.progress === 'object' ? data.progress : null;
      viewState.output = typeof data.output === 'string' ? data.output : '';
      updateRunningNodes();
      return;
    }
    finishJob(data);
  } catch (err) {
    if (viewState.jobId !== jobId) return;
    pollFailures += 1;
    if (pollFailures >= 5) {
      pollFailures = 0;
      finishJob({
        state: 'error',
        error: 'A szerver nem érhető el a lekérdezés közben.',
        output: viewState.output
      });
    }
  } finally {
    clearTimeout(timeoutId);
    pollInFlight = false;
  }
}

function startPolling() {
  stopPolling();
  pollFailures = 0;
  pollTimer = setInterval(pollJob, 500);
  pollJob();
}

function renderVerifierView(container, store, toast) {
  activeView = { container, store, toast };
  progressEl = null;
  progressTextEl = null;
  logEl = null;
  container.replaceChildren();
  const { state } = store;
  if (!state.loaded || !state.scope) return;

  const bar = el('div', { className: 'pane-bar' });
  bar.append(el('h2', {}, 'Küldetés-verifikáló'));
  const runBtn = el(
    'button',
    { type: 'button', className: 'btn btn-sm btn-primary' },
    viewState.running ? 'Fut…' : 'Futtatás'
  );
  runBtn.disabled = viewState.running;
  bar.append(runBtn);

  const scroll = el('div', { className: 'pane-scroll' });

  const target = el(
    'div',
    { className: 'list-item-meta verifier-target' },
    `Célhatókör: ${state.scope} — a verifikáló a lemezre írt, aktuális állapottal fut.`
  );
  scroll.append(target);

  const form = el('div', { className: 'card' });
  const grid = el('div', { className: 'field-grid-3' });

  const modeField = el('div', { className: 'field' });
  const modeSelect = el('select');
  for (const [value, label] of [['e2e', 'Teljes végigjátszás (egyensúly)'], ['fuzz', 'Véletlen próbák (fuzzer)']]) {
    const opt = el('option', { value }, label);
    if (viewState.mode === value) opt.selected = true;
    modeSelect.append(opt);
  }
  modeField.append(el('label', {}, 'Mód'), modeSelect);

  const seedsField = el('div', { className: 'field' });
  const seedsInput = el('input', {
    type: 'number',
    min: 1,
    max: 500,
    step: 1,
    value: viewState.seeds
  });
  seedsField.append(el('label', {}, 'Futások száma'), seedsInput);

  const aiField = el('div', { className: 'field' });
  const aiSelect = el('select');
  for (const [value, label] of [
    ['weak', 'gyenge'],
    ['normal', 'normál'],
    ['smart', 'okos'],
    ['all', 'mindegyik']
  ]) {
    const opt = el('option', { value }, label);
    if (viewState.ai === value) opt.selected = true;
    aiSelect.append(opt);
  }
  aiField.append(el('label', {}, 'Gépi játékos szintje'), aiSelect);

  const maxPathsField = el('div', { className: 'field' });
  maxPathsField.style.maxWidth = '220px';
  const maxPathsInput = el('input', {
    type: 'number',
    min: 1,
    max: 1000,
    step: 1,
    placeholder: 'összes',
    value: viewState.maxPaths
  });
  maxPathsField.append(el('label', {}, 'Legfeljebb ennyi útvonal'), maxPathsInput);

  modeSelect.disabled = viewState.running;
  seedsInput.disabled = viewState.running;
  aiSelect.disabled = viewState.running;
  maxPathsInput.disabled = viewState.running;

  grid.append(modeField, seedsField, aiField);

  const syncModeFields = () => {
    const e2e = viewState.mode === 'e2e';
    seedsField.hidden = !e2e;
    aiField.hidden = !e2e;
    maxPathsField.hidden = !e2e;
  };

  modeSelect.addEventListener('change', () => {
    viewState.mode = modeSelect.value;
    syncModeFields();
  });
  seedsInput.addEventListener('input', () => {
    viewState.seeds = seedsInput.value;
  });
  aiSelect.addEventListener('change', () => {
    viewState.ai = aiSelect.value;
  });
  maxPathsInput.addEventListener('input', () => {
    viewState.maxPaths = maxPathsInput.value;
  });

  runBtn.addEventListener('click', async () => {
    if (viewState.running) return;
    viewState.mode = modeSelect.value;
    viewState.seeds = seedsInput.value;
    viewState.ai = aiSelect.value;
    viewState.maxPaths = maxPathsInput.value;
    const body = { mission: state.scope, mode: viewState.mode };
    if (viewState.mode === 'e2e') {
      body.seeds = Number(seedsInput.value);
      body.ai = aiSelect.value;
      const rawMax = maxPathsInput.value.trim();
      body.max_paths = rawMax === '' ? null : Number(rawMax);
    }
    let saved = false;
    try {
      saved = await store.flush();
    } catch (err) {
      toast(err.message, 'err');
      return;
    }
    if (!saved) {
      toast('A verifikálás nem indult el: előbb menteni kell a függő módosításokat.', 'err');
      return;
    }
    stopPolling();
    viewState.running = true;
    viewState.jobId = null;
    viewState.progress = null;
    viewState.output = '';
    viewState.lastResult = null;
    viewState.lastError = null;
    if (activeView) renderVerifierView(activeView.container, activeView.store, activeView.toast);
    try {
      const res = await fetch('/api/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (!res.ok) {
        stopPolling();
        viewState.running = false;
        viewState.jobId = null;
        viewState.progress = null;
        const msg = res.status === 409
          ? (data?.error || 'Már fut egy verifikálás, várj a befejezésére.')
          : (data?.error || `HTTP ${res.status}`);
        viewState.lastError = msg;
        toast(res.status === 409 ? `Foglalt: ${msg}` : `Verifikálási hiba: ${msg}`, 'err');
        rerenderActive();
      } else if (!data || typeof data !== 'object') {
        stopPolling();
        viewState.running = false;
        viewState.jobId = null;
        viewState.progress = null;
        viewState.lastError = 'A szerver hibás választ adott a verifikálás indítására.';
        toast(`Verifikálási hiba: ${viewState.lastError}`, 'err');
        rerenderActive();
      } else if (!data.job_id) {
        stopPolling();
        viewState.running = false;
        viewState.lastError = 'A szerver nem adott vissza feladat-azonosítót.';
        toast(`Verifikálási hiba: ${viewState.lastError}`, 'err');
        rerenderActive();
      } else {
        viewState.jobId = data.job_id;
        startPolling();
      }
    } catch (err) {
      stopPolling();
      viewState.running = false;
      viewState.jobId = null;
      viewState.progress = null;
      viewState.lastError = `A szerver nem érhető el: ${err.message}`;
      toast(viewState.lastError, 'err');
      rerenderActive();
    }
  });

  syncModeFields();
  form.append(grid, maxPathsField);
  scroll.append(form);
  if (viewState.running) {
    appendRunningBlock(scroll);
    if (viewState.jobId && pollTimer === null) startPolling();
  }
  renderResult(scroll);

  container.append(bar, scroll);
  if (logEl) {
    const restoredLog = logEl;
    requestAnimationFrame(() => {
      if (restoredLog.isConnected) restoredLog.scrollTop = restoredLog.scrollHeight;
    });
  }
}

export function render(container, ctx) {
  renderVerifierView(container, ctx.store, ctx.toast);
  return () => {
    activeView = null;
  };
}
