import {
  RUNE_GLYPHS,
  RUNE_MAX,
  runeAccessibleLabel,
  runePalette,
} from "./runes-model.js";

function pathData(polylines) {
  const parts = [];
  for (const line of Array.isArray(polylines) ? polylines : []) {
    if (!Array.isArray(line) || line.length === 0) {
      continue;
    }
    const points = line
      .map((point) =>
        Array.isArray(point) && point.length >= 2
          ? `${Number(point[0])} ${Number(point[1])}`
          : null,
      )
      .filter((point) => point !== null);
    if (points.length === 0) {
      continue;
    }
    parts.push(`M ${points[0]} ${points.slice(1).map((point) => `L ${point}`).join(" ")}`);
  }
  return parts.join(" ");
}

export function glyphSvgMarkup(id) {
  const polylines = Object.hasOwn(RUNE_GLYPHS, id) ? RUNE_GLYPHS[id] : null;
  if (polylines === null) {
    return "";
  }
  const data = pathData(polylines);
  if (data === "") {
    return "";
  }
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${data}"/></svg>`;
}

export function createRuneRow(runes, { element = null, school = null } = {}) {
  if (!Array.isArray(runes)) {
    return null;
  }
  const list = runes
    .filter((id) => typeof id === "string" && Object.hasOwn(RUNE_GLYPHS, id))
    .slice(0, RUNE_MAX);
  if (list.length === 0) {
    return null;
  }
  const palette = runePalette({ element, school });
  const row = document.createElement("div");
  row.className = `rune-row rune-row-${palette.id}`;
  row.setAttribute("role", "img");
  row.setAttribute("aria-label", runeAccessibleLabel(list));
  row.setAttribute("title", runeAccessibleLabel(list));
  row.setAttribute("data-runes", list.join(" "));
  if (element !== null && typeof element === "string") {
    row.setAttribute("data-element", element);
  }
  if (school !== null && typeof school === "string") {
    row.setAttribute("data-school", school);
  }
  for (const id of list) {
    const glyph = document.createElement("span");
    glyph.className = "rune-glyph";
    glyph.setAttribute("data-rune", id);
    glyph.setAttribute("aria-hidden", "true");
    glyph.innerHTML = glyphSvgMarkup(id);
    row.append(glyph);
  }
  return row;
}
