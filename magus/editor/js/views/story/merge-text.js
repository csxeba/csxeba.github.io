const splitLines = (text) => text.replace(/\r\n/g, '\n').split('\n');

function region(base, other) {
  const max = Math.min(base.length, other.length);
  let prefix = 0;
  while (prefix < max && base[prefix] === other[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < max - prefix && base[base.length - 1 - suffix] === other[other.length - 1 - suffix]) suffix += 1;
  return { start: prefix, end: base.length - suffix, lines: other.slice(prefix, other.length - suffix) };
}

const sameLines = (a, b) => a.length === b.length && a.every((line, i) => line === b[i]);

export function mergeText(base, mine, theirs) {
  const eol = base.includes('\r\n') || mine.includes('\r\n') || theirs.includes('\r\n') ? '\r\n' : '\n';
  const baseLines = splitLines(base);
  const a = region(baseLines, splitLines(mine));
  const b = region(baseLines, splitLines(theirs));
  let lines;
  if (a.start === b.start && a.end === b.end) {
    const same = sameLines(a.lines, b.lines);
    if (a.start === a.end) {
      lines = [...baseLines.slice(0, a.start), ...(same ? a.lines : [...b.lines, ...a.lines]), ...baseLines.slice(a.end)];
    } else if (same) {
      lines = [...baseLines.slice(0, a.start), ...a.lines, ...baseLines.slice(a.end)];
    } else {
      return null;
    }
  } else if (a.end <= b.start) {
    lines = [...baseLines.slice(0, a.start), ...a.lines, ...baseLines.slice(a.end, b.start), ...b.lines, ...baseLines.slice(b.end)];
  } else if (b.end <= a.start) {
    lines = [...baseLines.slice(0, b.start), ...b.lines, ...baseLines.slice(b.end, a.start), ...a.lines, ...baseLines.slice(a.end)];
  } else {
    return null;
  }
  return lines.join(eol);
}
