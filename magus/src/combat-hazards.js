export function normalizeHazards(list) {
  if (!Array.isArray(list)) {
    return [];
  }
  return list
    .filter((hazard) => hazard !== null && typeof hazard === "object")
    .map((hazard) => ({
      id: typeof hazard.id === "string" ? hazard.id : "",
      cells: Array.isArray(hazard.cells)
        ? hazard.cells
            .filter((cell) => Array.isArray(cell) && cell.length === 2)
            .map((cell) => [cell[0], cell[1]])
        : [],
      rounds_left: Number.isInteger(hazard.rounds_left) ? hazard.rounds_left : 0,
      element: typeof hazard.element === "string" ? hazard.element : "none",
      ...(typeof hazard.name === "string" && hazard.name !== ""
        ? { name: hazard.name }
        : {}),
      ...(typeof hazard.damage === "string" && hazard.damage !== ""
        ? { damage: hazard.damage }
        : {}),
      ...(Number.isInteger(hazard.dice) ? { dice: hazard.dice } : {}),
    }));
}

export function applyHazardEvents(events, hazards) {
  if (!Array.isArray(events) || events.length === 0) {
    return hazards;
  }
  let next = [...hazards];
  for (const event of events) {
    const data = event?.data !== null && typeof event?.data === "object" ? event.data : {};
    if (event?.type === "hazard_start") {
      const entry = normalizeHazards([data])[0];
      if (entry !== undefined && entry.id !== "") {
        next = [...next.filter((hazard) => hazard.id !== entry.id), entry];
      }
    } else if (event?.type === "hazard_end" && typeof data.id === "string") {
      next = next.filter((hazard) => hazard.id !== data.id);
    }
  }
  return next;
}
