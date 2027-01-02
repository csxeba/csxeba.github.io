import { createCapture } from "./capture.js";
import { createErrorCollector } from "./collect.js";
import { createFeedback } from "./index.js";
import { normalizeBuild } from "./bundle.js";

function buildSource(options, win) {
  let value = options.build;
  if (typeof value === "function") {
    value = value();
  }
  const extra = value && typeof value === "object" ? value : {};
  const winBuild =
    win?.MAGUS_BUILD && typeof win.MAGUS_BUILD === "object" ? win.MAGUS_BUILD : {};
  const staticInfo = options.staticInfo ?? null;
  const status = options.status ?? null;
  const source = options.source === "editor" ? "editor" : "game";
  return normalizeBuild(
    {
      version: extra.version ?? staticInfo?.version ?? status?.version ?? winBuild.version,
      commit: extra.commit ?? staticInfo?.commit ?? status?.commit ?? winBuild.commit,
      mode: options.mode ?? extra.mode ?? (source === "editor" ? "editor" : "server"),
    },
    source,
  );
}

export function createBugReporterRuntime(options = {}) {
  const doc = options.document ?? globalThis.document;
  const win = options.window ?? doc?.defaultView ?? globalThis.window;
  const source = options.source === "editor" ? "editor" : "game";
  const errorCollector =
    options.errorCollector ?? createErrorCollector(win, win?.console);
  const capture =
    typeof options.capture === "function"
      ? options.capture
      : createCapture({ document: doc, window: win, render: options.render });
  const build = buildSource(options, win);
  const status = options.status ?? null;
  const playtest =
    options.playtest !== undefined ? options.playtest === true : status?.playtest === true;
  const endpoint =
    options.endpoint !== undefined
      ? options.endpoint
      : playtest
        ? "/api/play/feedback"
        : null;
  const staticInfo = options.staticInfo ?? null;
  const bugReportUrl =
    options.bugReportUrl ??
    staticInfo?.bugReportUrl ??
    win?.MAGUS_BUG_REPORT_URL ??
    null;
  const feedbackOptions = {
    document: doc,
    window: win,
    fetchImpl: options.fetchImpl,
    capture,
    source,
    trigger: options.trigger ?? null,
    installButton: options.installButton,
    snapshot: options.snapshot,
    errors: options.errors ?? (() => errorCollector.list()),
    journal: options.journal ?? (() => null),
    build: () => build,
    bugReportUrl,
    playtest,
    endpoint,
    setModalOpen: options.setModalOpen,
    URL: options.URL,
    download: options.download,
    now: options.now,
    visible: options.visible === true,
  };
  if (options.state !== undefined) {
    feedbackOptions.state = options.state;
  }
  const feedback = createFeedback(feedbackOptions);
  errorCollector.onCrash?.(feedback.offerCrashReport);
  return {
    feedback,
    errorCollector,
    capture,
    build,
    bugReportUrl,
    endpoint,
  };
}
