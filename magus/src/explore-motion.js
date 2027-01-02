function cellOf(value) {
  if (
    !Array.isArray(value) ||
    value.length < 2 ||
    !Number.isFinite(value[0]) ||
    !Number.isFinite(value[1])
  ) {
    return null;
  }
  return [value[0], value[1]];
}

function samePoint(left, right) {
  return left[0] === right[0] && left[1] === right[1];
}

function distanceSquared(left, right) {
  const dx = left[0] - right[0];
  const dy = left[1] - right[1];
  return dx * dx + dy * dy;
}

function nearestIndex(path, position) {
  let best = 0;
  let bestDistance = distanceSquared(path[0], position);
  for (let index = 1; index < path.length; index += 1) {
    const distance = distanceSquared(path[index], position);
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  }
  return best;
}

function trimmedPath(path, position, to) {
  const trimmed = path.filter((cell) => cell !== null);
  if (trimmed.length === 0) {
    return samePoint(position, to) ? [to] : [position, to];
  }
  const nearest = nearestIndex(trimmed, position);
  let result;
  if (samePoint(trimmed[nearest], position)) {
    result = [trimmed[nearest], ...trimmed.slice(nearest + 1)];
  } else if (nearest === trimmed.length - 1) {
    result = [to];
  } else {
    result = [position, ...trimmed.slice(nearest + 1)];
  }
  if (!samePoint(result[result.length - 1], to)) {
    result = [...result, to];
  }
  if (result.length > 1 && samePoint(result[0], result[result.length - 1])) {
    return [result[result.length - 1]];
  }
  return result;
}

export function alignMoveEvent(event, position) {
  if (event === null || typeof event !== "object" || event.type !== "move") {
    return event;
  }
  const actorPosition = cellOf(position);
  if (actorPosition === null) {
    return event;
  }
  const data = event.data ?? {};
  const rawPath = Array.isArray(data.path) ? data.path.map(cellOf) : [];
  const to = cellOf(data.to) ?? rawPath[rawPath.length - 1] ?? null;
  if (to === null) {
    return event;
  }
  const path = trimmedPath(rawPath, actorPosition, to);
  const oldPath = Array.isArray(data.path) ? data.path : null;
  const oldFrom = cellOf(data.from);
  if (
    oldPath !== null &&
    oldPath.length === path.length &&
    oldFrom !== null &&
    samePoint(oldFrom, actorPosition) &&
    oldPath.every((cell, index) => cellOf(cell) !== null && samePoint(cellOf(cell), path[index]))
  ) {
    return event;
  }
  return {
    ...event,
    data: {
      ...data,
      from: [actorPosition[0], actorPosition[1]],
      to: [to[0], to[1]],
      path: path.map((cell) => [cell[0], cell[1]]),
    },
  };
}
