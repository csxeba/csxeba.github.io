export function foldText(text) {
  return String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function tokenize(query) {
  const seen = new Set();
  const tokens = [];
  for (const raw of String(query ?? '').trim().split(/\s+/)) {
    const token = foldText(raw);
    if (!token || seen.has(token)) continue;
    seen.add(token);
    tokens.push(token);
  }
  return tokens;
}

function foldedWithMap(text) {
  const original = String(text ?? '');
  let folded = '';
  const starts = [];
  const ends = [];
  for (let i = 0; i < original.length; i += 1) {
    const piece = foldText(original[i]);
    for (let j = 0; j < piece.length; j += 1) {
      folded += piece[j];
      starts.push(i);
      ends.push(i + 1);
    }
  }
  return { original, folded, starts, ends };
}

const WORD = /[a-z0-9]/;

function wordStart(folded, index) {
  return index === 0 || !WORD.test(folded[index - 1]);
}

function occurrences(folded, token) {
  const found = [];
  let from = 0;
  for (;;) {
    const at = folded.indexOf(token, from);
    if (at < 0) break;
    if (wordStart(folded, at)) found.push(at);
    from = at + 1;
  }
  return found;
}

function intervalsFor(text, tokens) {
  if (!tokens.length) return [];
  const { folded, starts, ends } = foldedWithMap(text);
  const raw = [];
  for (const token of tokens) {
    for (const at of occurrences(folded, token)) {
      raw.push([starts[at], ends[at + token.length - 1]]);
    }
  }
  raw.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged = [];
  for (const [start, end] of raw) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

function matchesAll(text, tokens) {
  const { folded } = foldedWithMap(text);
  return tokens.every((token) => occurrences(folded, token).length > 0);
}

function snippetOf(text, tokens, limit = 150) {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (flat.length <= limit) return flat;
  const found = intervalsFor(flat, tokens);
  const at = found[0]?.[0] ?? 0;
  const start = Math.max(0, Math.min(at - 40, flat.length - limit));
  const end = Math.min(flat.length, start + limit);
  return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`;
}

export function highlightParts(text, query) {
  const tokens = Array.isArray(query) ? query : tokenize(query);
  const original = String(text ?? '');
  const intervals = intervalsFor(original, tokens);
  if (!intervals.length) return original ? [{ text: original, match: false }] : [];
  const parts = [];
  let cursor = 0;
  for (const [start, end] of intervals) {
    if (start > cursor) parts.push({ text: original.slice(cursor, start), match: false });
    parts.push({ text: original.slice(start, end), match: true });
    cursor = end;
  }
  if (cursor < original.length) parts.push({ text: original.slice(cursor), match: false });
  return parts;
}

export function searchManual(chapters, query) {
  const tokens = tokenize(query);
  if (!tokens.length) return [];
  const results = [];
  chapters.forEach((chapter, chapterIndex) => {
    const blocks = Array.isArray(chapter.blocks) && chapter.blocks.length
      ? chapter.blocks
      : [{ id: 'tartalom', title: '', text: chapter.text ?? '' }];
    blocks.forEach((block, blockIndex) => {
      const titleText = `${chapter.title ?? ''} ${block.title ?? ''}`;
      const titleMatch = matchesAll(titleText, tokens);
      const bodyMatch = matchesAll(block.text ?? '', tokens);
      if (!titleMatch && !bodyMatch) return;
      results.push({
        chapterId: chapter.id,
        chapterTitle: chapter.title ?? '',
        blockId: block.id ?? null,
        title: block.title || chapter.title || '',
        titleMatch,
        snippet: snippetOf(block.text ?? '', tokens),
        tokens,
        chapterIndex,
        blockIndex
      });
    });
  });
  results.sort((a, b) => Number(b.titleMatch) - Number(a.titleMatch)
    || a.chapterIndex - b.chapterIndex
    || a.blockIndex - b.blockIndex);
  return results;
}

export { tokenize };
