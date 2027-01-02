const REASON_META = {
  combat_victory: { label: "Harc", unit: "győzelem" },
  stealth: { label: "Lopakodás", unit: "alkalom" },
  lockpick: { label: "Zárnyitás", unit: "alkalom" },
  pickpocket: { label: "Zsebmetszés", unit: "alkalom" },
  interrogation: { label: "Kihallgatás", unit: "alkalom" },
  add_tp: { label: "Küldetés", unit: null },
  completion_tp: { label: "Küldetés teljesítése", unit: null },
};
const REASON_ORDER = Object.keys(REASON_META);

function countOrZero(value) {
  return Number.isInteger(value) && value >= 0 ? value : 0;
}

function describeReason(raw) {
  if (
    raw === null ||
    typeof raw !== "object" ||
    typeof raw.reason !== "string" ||
    raw.reason === ""
  ) {
    return null;
  }
  const tp = countOrZero(raw.tp);
  if (tp <= 0) {
    return null;
  }
  const acts = countOrZero(raw.acts);
  const classFitting = countOrZero(raw.class_fitting);
  const halved = countOrZero(raw.halved);
  const meta = Object.hasOwn(REASON_META, raw.reason)
    ? REASON_META[raw.reason]
    : { label: raw.reason, unit: null };
  const amount = meta.unit !== null && acts > 0 ? `${acts} ${meta.unit}, ${tp} TP` : `${tp} TP`;
  const tags = [];
  if (classFitting > 0) {
    tags.push("kaszthoz illő");
  }
  if (halved > 0) {
    tags.push(`ebből ${halved} ismétlődő`);
  }
  const suffix = tags.length > 0 ? ` (${tags.join(", ")})` : "";
  return { reason: raw.reason, text: `${meta.label}: ${amount}${suffix}` };
}

export function tpBreakdownLines(breakdown) {
  if (!Array.isArray(breakdown)) {
    return [];
  }
  const entries = [];
  for (const raw of breakdown) {
    const described = describeReason(raw);
    if (described !== null) {
      entries.push(described);
    }
  }
  entries.sort((left, right) => {
    const leftIndex = REASON_ORDER.indexOf(left.reason);
    const rightIndex = REASON_ORDER.indexOf(right.reason);
    if (leftIndex !== rightIndex) {
      if (leftIndex === -1) {
        return 1;
      }
      if (rightIndex === -1) {
        return -1;
      }
      return leftIndex - rightIndex;
    }
    return left.reason < right.reason ? -1 : left.reason > right.reason ? 1 : 0;
  });
  return entries.map((entry) => entry.text);
}
