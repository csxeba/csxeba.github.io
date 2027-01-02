import { actorOf } from "./log-context.js";

function nameOf(event, context) {
  const data = event.data ?? {};
  if (typeof data.name === "string" && data.name !== "") {
    return data.name;
  }
  const actor = actorOf(event, context);
  return actor !== null && actor !== "Valaki" ? actor : "A beavatkozó";
}

export function formatIntervenerWarning(event, context) {
  const data = event.data ?? {};
  const name = nameOf(event, context);
  const label = typeof data.label === "string" && data.label !== "" ? data.label : "beavatkozás";
  if (data.kind === "gate") {
    return {
      text: `${name} készül: „${label}”. A kapu a következő kör elején nyílik.`,
      tone: "magic",
      actionLabel: null,
    };
  }
  return {
    text: `${name} készül: „${label}”. A szó a következő kör elején hat a megjelölt területen.`,
    tone: "magic",
    actionLabel: null,
  };
}

export function formatIntervenerGate(event, context) {
  const data = event.data ?? {};
  const name = nameOf(event, context);
  const label = typeof data.label === "string" && data.label !== "" ? data.label : "kapu";
  if (data.opened !== true) {
    const reason = typeof data.reason === "string" && data.reason !== "" ? ` ${data.reason}` : "";
    return {
      text: `${name} kapuja elmarad: „${label}”.${reason}`,
      tone: "miss",
      actionLabel: null,
    };
  }
  const arrived = Array.isArray(data.members)
    ? data.members
        .map((id) => context.nameOf(id, null))
        .filter((value) => typeof value === "string" && value !== "")
    : [];
  const parts = [`${name} kapuja kinyílik: „${label}”.`];
  if (arrived.length > 0) {
    parts.push(`Megérkezik: ${arrived.join(", ")}.`);
  }
  if (Array.isArray(data.lost) && data.lost.length > 0) {
    parts.push(`Kinn rekedt: ${data.lost.length}.`);
  }
  return { text: parts.join(" "), tone: "crit", actionLabel: null };
}

export function formatIntervenerWord(event, context) {
  const data = event.data ?? {};
  const name = nameOf(event, context);
  const label = typeof data.label === "string" && data.label !== "" ? data.label : "szó";
  return { text: `${name} kimondja a szót: „${label}”.`, tone: "magic", actionLabel: null };
}

export function formatIntervenerLeave(event, context) {
  const data = event.data ?? {};
  const name = nameOf(event, context);
  const farewell = typeof data.farewell === "string" ? data.farewell : "";
  return {
    text: farewell !== "" ? `${name} eltávozik. ${farewell}` : `${name} eltávozik.`,
    tone: "neutral",
    actionLabel: null,
  };
}
