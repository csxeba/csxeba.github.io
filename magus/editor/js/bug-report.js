import { createErrorCollector } from '../../src/feedback/collect.js';
import { createBugReporterRuntime } from '../../src/feedback/runtime.js';
import { sanitizeValue } from '../../src/feedback/sanitize.js';

export function createEditorErrorCollector(target = globalThis.window ?? globalThis, logger = target?.console) {
  return createErrorCollector(target, logger);
}

export function editorBugReportUrl(staticInfo) {
  if (!staticInfo || typeof staticInfo !== 'object') return null;
  const value = staticInfo.bug_report_url ?? staticInfo.bugReportUrl ?? null;
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

export function editorBuild(win = globalThis.window) {
  const raw = win?.MAGUS_BUILD && typeof win.MAGUS_BUILD === 'object' ? win.MAGUS_BUILD : {};
  return {
    version: typeof raw.version === 'string' && raw.version.trim() !== '' ? raw.version.trim() : 'dev',
    commit: typeof raw.commit === 'string' && raw.commit.trim() !== '' ? raw.commit.trim() : 'dev',
    mode: 'editor'
  };
}

function summarizeSelection(selection) {
  if (!selection || typeof selection !== 'object') {
    return null;
  }
  const summary = {
    kind: typeof selection.kind === 'string' ? selection.kind : null,
    id: typeof selection.id === 'string' ? selection.id : null,
    doc: typeof selection.doc === 'string' ? selection.doc : null,
    path: Array.isArray(selection.path) ? [...selection.path] : []
  };
  if (typeof selection.node === 'string') {
    summary.node = selection.node;
  }
  return sanitizeValue(summary);
}

function summarizeIssue(issue) {
  if (!issue || typeof issue !== 'object') {
    return sanitizeValue(issue);
  }
  return sanitizeValue({
    severity: typeof issue.severity === 'string' ? issue.severity : null,
    code: typeof issue.code === 'string' ? issue.code : null,
    scope: typeof issue.scope === 'string' ? issue.scope : null,
    doc: typeof issue.doc === 'string' ? issue.doc : null,
    path: Array.isArray(issue.path) ? [...issue.path] : [],
    message: typeof issue.message === 'string' ? issue.message : ''
  });
}

export function collectEditorState(store, view = null, options = {}) {
  const state = store?.state ?? {};
  const scope = typeof state.scope === 'string' ? state.scope : (options.scope ?? null);
  const activeView = view ?? state.view ?? null;
  const issues = Array.isArray(state.issues) ? state.issues : [];
  const broken = state.broken && typeof state.broken === 'object' ? Object.keys(state.broken).sort() : [];
  const dirtyState =
    typeof store?.connectionState === 'function' ? store.connectionState() : 'unknown';
  return sanitizeValue({
    scope,
    view: activeView,
    validationIssues: issues.map(summarizeIssue),
    dirtyState,
    unsaved: typeof store?.hasUnsaved === 'function' ? Boolean(store.hasUnsaved()) : false,
    revision: Number.isInteger(state.revision) ? state.revision : null,
    broken,
    selection: summarizeSelection(state.selection ?? state.target ?? null)
  });
}

export function collectEditorContext(options = {}) {
  const { store, view = null, errors = [] } = options;
  const state = collectEditorState(store, view, options);
  const snapshot = {
    gameId: null,
    screen: state.view,
    title: typeof state.scope === 'string' ? state.scope : null,
    scene: null,
    scope: state.scope,
    view: state.view,
    selection: state.selection,
    openPanels: []
  };
  return sanitizeValue({
    source: 'editor',
    build: editorBuild(options.window),
    snapshot,
    state,
    errors: Array.isArray(errors) ? errors : []
  });
}

export function installEditorBugReport(options = {}) {
  const doc = options.document ?? globalThis.document;
  const win = options.window ?? doc?.defaultView ?? globalThis.window;
  const collector =
    options.errorCollector ??
    createEditorErrorCollector(win, win?.console);
  const button = options.button ?? null;
  const readView = () =>
    typeof options.view === 'function'
      ? options.view()
      : (options.view ?? options.store?.state?.view ?? null);
  const readErrors = () => collector?.list?.() ?? [];
  const context = () =>
    collectEditorContext({
      store: options.store,
      view: readView(),
      errors: readErrors(),
      window: win
    });
  const runtime = createBugReporterRuntime({
    document: doc,
    window: win,
    source: 'editor',
    mode: 'editor',
    trigger: button,
    installButton: button === null,
    capture: options.capture,
    errorCollector: collector,
    build: options.build,
    bugReportUrl: options.bugReportUrl ?? editorBugReportUrl(options.staticInfo),
    playtest: false,
    endpoint: null,
    fetchImpl: options.fetchImpl,
    now: options.now,
    download: options.download,
    snapshot: () => {
      const current = context();
      return { ...current.snapshot, gameId: null, mission: null };
    },
    state: () => context().state,
    journal: () => null,
    visible: true
  });
  runtime.feedback.setVisible(true);
  return runtime;
}

export const createEditorBugReporter = installEditorBugReport;
export const collectContext = collectEditorContext;
export const collectEditorBugReportContext = collectEditorContext;
export const createEditorBugReport = installEditorBugReport;
