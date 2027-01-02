const INLINE = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`)/g;

export function spans(text) {
  return text.split(INLINE).filter(Boolean).map((part) => {
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) return { style: 'strong', text: part.slice(2, -2) };
    if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) return { style: 'em', text: part.slice(1, -1) };
    if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) return { style: 'code', text: part.slice(1, -1) };
    return { style: null, text: part };
  });
}

export function blocks(source) {
  const out = [];
  let open = null;
  for (const line of String(source ?? '').split(/\r?\n/)) {
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const quoted = /^\s*>\s?(.*)$/.exec(line);
    const row = /^\s*\|/.test(line);
    if (!line.trim()) open = null;
    else if (/^\s*-{3,}\s*$/.test(line)) {
      out.push({ type: 'hr' });
      open = null;
    } else if (row || quoted) {
      const type = row ? 'pre' : 'blockquote';
      if (open?.type !== type) {
        open = { type, text: (quoted?.[1] ?? line).trim() };
        out.push(open);
      } else open.text += `${row ? '\n' : ' '}${(quoted?.[1] ?? line).trim()}`;
    } else if (heading) {
      out.push({ type: 'heading', level: heading[1].length, text: heading[2] });
      open = null;
    } else if (bullet || numbered) {
      const type = bullet ? 'ul' : 'ol';
      if (open?.type !== type) {
        open = { type, items: [] };
        out.push(open);
      }
      open.items.push((bullet ?? numbered)[1]);
    } else if (open?.type === 'p') open.text += ` ${line.trim()}`;
    else if (open?.items) open.items[open.items.length - 1] += ` ${line.trim()}`;
    else {
      open = { type: 'p', text: line.trim() };
      out.push(open);
    }
  }
  return out;
}
