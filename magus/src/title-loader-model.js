export function clampPercent(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.round(numeric)));
}

export function createTitleLoaderState() {
  return { phase: "idle", percent: 0, stage: "", error: "", canReplayFallback: false };
}

export function titleLoaderView(state) {
  const phase = state?.phase ?? "idle";
  const percent = clampPercent(state?.percent ?? 0);
  const stage = typeof state?.stage === "string" ? state.stage : "";
  const error = typeof state?.error === "string" ? state.error : "";
  const visible = phase === "loading" || phase === "error";
  let labelText = "";
  if (phase === "error") {
    labelText = error;
  } else if (phase === "loading") {
    labelText = `${stage || "Játékmotor betöltése…"} (${percent}%)`;
  }
  let statusText = "";
  if (phase === "ready") {
    statusText = "A játékmotor készen áll.";
  } else if (phase === "error") {
    statusText = error;
  }
  const blocked = phase === "loading" || phase === "error";
  return {
    visible,
    percent,
    labelText,
    statusText,
    enterDisabled: blocked,
    continueDisabled: blocked,
    showRetry: phase === "error",
    showReplayFallback: phase === "error" && state?.canReplayFallback === true,
  };
}
