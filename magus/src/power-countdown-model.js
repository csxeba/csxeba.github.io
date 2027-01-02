export function powerCountdownSeconds(entry) {
  if (entry === null || entry === undefined || typeof entry !== "object") {
    return null;
  }
  if (Number.isInteger(entry.seconds_left)) {
    return Math.max(0, entry.seconds_left);
  }
  if (Number.isInteger(entry.ms_left)) {
    return Math.max(0, Math.ceil(entry.ms_left / 1000));
  }
  return null;
}

export function powerDurationText(entry) {
  if (entry === null || entry === undefined || typeof entry !== "object") {
    return "";
  }
  if (Number.isInteger(entry.rounds_left)) {
    return ` (${entry.rounds_left} kör)`;
  }
  const seconds = powerCountdownSeconds(entry);
  return seconds === null ? "" : ` (${seconds} mp)`;
}

export function activePowerEntry(id, data, existing) {
  const entry = {
    id,
    name: typeof data.name === "string" && data.name !== "" ? data.name : (existing?.name ?? id),
    rounds_left: null,
  };
  if (Number.isInteger(data.ms_left)) {
    entry.ms_left = data.ms_left;
  }
  const seconds = powerCountdownSeconds(data);
  if (seconds !== null) {
    entry.seconds_left = seconds;
  } else {
    entry.rounds_left = Number.isInteger(data.rounds_left)
      ? data.rounds_left
      : (existing?.rounds_left ?? null);
  }
  return entry;
}
