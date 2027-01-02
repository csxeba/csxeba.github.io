export function formatAid(event) {
  const data = event.data ?? {};
  const message = typeof data.message === "string" && data.message !== "" ? data.message : "Segítség érkezik.";
  return {
    text: message,
    tone: data.side === "hosok" ? "hit" : "crit",
    actionLabel: null,
  };
}

export function formatAidWarning(event) {
  const data = event.data ?? {};
  const message =
    typeof data.message === "string" && data.message !== "" ? data.message : "Közelgő segítség.";
  return { text: message, tone: "neutral", actionLabel: null };
}
