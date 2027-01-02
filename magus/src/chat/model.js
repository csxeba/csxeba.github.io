export const MODELS = [
  { value: 'haiku', label: 'Haiku (gyors)' },
  { value: 'sonnet', label: 'Sonnet' },
  { value: 'opus', label: 'Opus' }
];

export const EFFORTS = [
  { value: 'low', label: 'Alacsony' },
  { value: 'medium', label: 'Közepes' },
  { value: 'high', label: 'Magas' },
  { value: 'xhigh', label: 'Nagyon magas' },
  { value: 'max', label: 'Maximális' }
];

export const STATUS_TEXT = { idle: '', starting: 'Claude indul…', thinking: 'Claude dolgozik…' };
export const HISTORY_EMPTY = 'Még nincs korábbi beszélgetés.';
export const HISTORY_BUSY = 'Előbb várd meg, amíg Claude végez, vagy állítsd le.';
export const CURRENT_LABEL = 'most nyitva';
export const UNTITLED = 'Névtelen beszélgetés';
const MODEL_ERROR = `Válassz a modellek közül: ${MODELS.map((choice) => choice.value).join(', ')}.`;
const EFFORT_ERROR = `Válassz a szintek közül: ${EFFORTS.map((choice) => choice.value).join(', ')}.`;
const RESET_COMMANDS = new Set(['/clear', '/new', '/reset']);

export function localCommand(text) {
  const trimmed = text.trim();
  if (trimmed === '/resume') return { kind: 'history' };
  const match = /^\/(model|effort)(?:\s+(.*))?$/.exec(trimmed);
  if (!match) return null;
  const kind = match[1];
  const value = (match[2] ?? '').trim().toLowerCase();
  const choices = kind === 'model' ? MODELS : EFFORTS;
  if (choices.some((choice) => choice.value === value)) return { kind, value };
  return { kind, error: kind === 'model' ? MODEL_ERROR : EFFORT_ERROR };
}

function closeTools(items) {
  let closed = false;
  for (const item of items) {
    if (item.type !== 'tool' || item.status !== 'run') continue;
    Object.assign(item, { status: 'fail', error: 'Megszakadt' });
    closed = true;
  }
  return closed;
}

export function createChatModel() {
  return { items: [], status: 'idle', queued: null };
}

export function applyEvent(model, event) {
  const { items } = model;
  const added = (item) => {
    items.push(item);
    return { type: 'add', index: items.length - 1 };
  };
  const updated = (index) => ({ type: 'update', index });

  switch (event.kind) {
    case 'snapshot': {
      items.length = 0;
      for (const past of event.events ?? []) applyEvent(model, past);
      model.status = event.state ?? 'idle';
      model.queued = event.queued ?? null;
      if (model.status === 'idle') closeTools(items);
      return { type: 'all' };
    }
    case 'reset':
      items.length = 0;
      model.status = 'idle';
      model.queued = null;
      return { type: 'all' };
    case 'status':
      model.status = event.state;
      return { type: 'status' };
    case 'queued':
      model.queued = event.text;
      return { type: 'queued' };
    case 'undone': {
      const index = items.findIndex((item) => item.type === 'turn' && item.group === event.group);
      if (index < 0) return { type: 'none' };
      items[index].undone = event.undone;
      return updated(index);
    }
    case 'user':
      return added({ type: 'user', text: event.text });
    case 'delta': {
      const last = items.at(-1);
      if (last?.type === 'assistant' && last.id === event.id) {
        last.text += event.text;
        return updated(items.length - 1);
      }
      return added({ type: 'assistant', id: event.id, text: event.text });
    }
    case 'tool': {
      if (event.phase === 'start') {
        return added({ type: 'tool', id: event.id, label: event.label, summary: event.summary ?? '', status: 'run' });
      }
      const index = items.findIndex((item) => item.type === 'tool' && item.id === event.id);
      if (index < 0) return { type: 'none' };
      items[index].status = event.ok ? 'ok' : 'fail';
      if (!event.ok && event.summary) items[index].error = event.summary;
      return updated(index);
    }
    case 'turn_end': {
      const closed = closeTools(items);
      const change = added({ type: 'turn', group: event.group, changes: event.changes, reverted: event.reverted ?? 0, duration: event.duration, outcome: event.outcome, undone: event.undone ?? false, expired: event.expired ?? false });
      return closed ? { type: 'all' } : change;
    }
    case 'notice':
    case 'error':
      return added({ type: event.kind, text: event.text });
    default:
      return { type: 'none' };
  }
}

export function settleInput({ pending, value }, event) {
  if (event.kind === 'error') return { pending: null, value };
  if (event.kind === 'reset' && RESET_COMMANDS.has(pending)) {
    return { pending: null, value: value.trim() === pending ? '' : value };
  }
  const taken = (event.kind === 'user' || event.kind === 'queued') && event.text === pending && pending !== null;
  if (!taken) return { pending, value };
  return { pending: null, value: value.trim() === pending ? '' : value };
}

export function canUndo(item) {
  return item.changes > 0 && !item.undone && !item.expired;
}

export function formatConversationDate(updated) {
  const seconds = typeof updated === 'number' ? updated : 0;
  return new Date(seconds * 1000).toLocaleString('hu-HU', { dateStyle: 'medium', timeStyle: 'short' });
}

export function conversationItems(conversations) {
  if (!Array.isArray(conversations)) return [];
  return conversations
    .filter((entry) => entry && typeof entry.id === 'string')
    .map((entry) => ({
      id: entry.id,
      title: typeof entry.title === 'string' && entry.title ? entry.title : UNTITLED,
      date: formatConversationDate(entry.updated),
      current: entry.current === true
    }));
}

export function turnSummary(item) {
  const parts = [];
  if (item.outcome === 'stopped') parts.push('Leállítva');
  if (item.changes > 0) parts.push(`${item.changes} módosítás`);
  else if (item.outcome === 'ok' && !item.reverted) parts.push('Nem történt módosítás');
  if (item.reverted > 0) parts.push(`${item.reverted} visszavonás`);
  if (item.undone) parts.push('visszavonva');
  if (typeof item.duration === 'number') parts.push(`${Math.round(item.duration)} mp`);
  return parts.join(' · ');
}

export function parseSpans(text) {
  const spans = [];
  const pattern = /`([^`\n]+)`|\*\*([^*\n]+)\*\*/g;
  let from = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > from) spans.push({ kind: 'text', text: text.slice(from, match.index) });
    spans.push(match[1] !== undefined ? { kind: 'code', text: match[1] } : { kind: 'strong', text: match[2] });
    from = match.index + match[0].length;
  }
  if (from < text.length) spans.push({ kind: 'text', text: text.slice(from) });
  return spans;
}

function tableCells(line) {
  if (!line.includes('|')) return null;
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

function separatorCells(line) {
  const cells = tableCells(line);
  if (!cells || !cells.length || !cells.every((cell) => /^:?-+:?$/.test(cell))) return null;
  return cells;
}

export function parseBlocks(source) {
  const blocks = [];
  const lines = source.split('\n');
  let paragraph = [];
  let list = null;
  let code = null;
  const endParagraph = () => {
    if (paragraph.length) blocks.push({ type: 'p', spans: parseSpans(paragraph.join('\n')) });
    paragraph = [];
  };
  const endList = () => {
    if (list) blocks.push(list);
    list = null;
  };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (code) {
      if (line.trim().startsWith('```')) {
        blocks.push({ type: 'pre', text: code.join('\n') });
        code = null;
      } else code.push(line);
      continue;
    }
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const heading = /^\s*#{1,6}\s+(.*)$/.exec(line);
    const head = tableCells(line);
    const separator = index + 1 < lines.length ? separatorCells(lines[index + 1]) : null;
    if (line.trim().startsWith('```')) {
      endParagraph();
      endList();
      code = [];
    } else if (head && separator && separator.length === head.length && !bullet && !numbered && !heading) {
      endParagraph();
      endList();
      const rows = [];
      let next = index + 2;
      while (next < lines.length) {
        const cells = tableCells(lines[next]);
        if (!cells || !lines[next].trim()) break;
        rows.push(cells.map(parseSpans));
        next += 1;
      }
      blocks.push({ type: 'table', head: head.map(parseSpans), rows });
      index = next - 1;
    } else if (bullet || numbered) {
      endParagraph();
      const type = bullet ? 'ul' : 'ol';
      if (list?.type !== type) {
        endList();
        list = { type, items: [] };
      }
      list.items.push(parseSpans((bullet ?? numbered)[1]));
    } else if (heading) {
      endParagraph();
      endList();
      blocks.push({ type: 'p', spans: [{ kind: 'strong', text: heading[1] }] });
    } else if (!line.trim()) {
      endParagraph();
      endList();
    } else {
      endList();
      paragraph.push(line);
    }
  }
  if (code) blocks.push({ type: 'pre', text: code.join('\n') });
  endParagraph();
  endList();
  return blocks;
}

function findById(value, id) {
  if (!value || typeof value !== 'object') return null;
  if (!Array.isArray(value) && (value.id === id || value.fighter === id)) return value;
  for (const [key, child] of Object.entries(value)) {
    if (key === id && child && typeof child === 'object') return child;
    const found = findById(child, id);
    if (found) return found;
  }
  return null;
}

function follow(value, path) {
  let current = value;
  for (const token of path) {
    if (!current || typeof current !== 'object') return null;
    if (Array.isArray(current) && typeof token === 'string' && token.startsWith('#')) {
      current = current.find((item) => [item?.id, item?.fighter, item?.hero].includes(token.slice(1)));
    } else current = current[token];
  }
  return current ?? null;
}

const nameOf = (value) => value?.name ?? value?.title ?? value?.label ?? null;

export function describeContext({ selection, cells, doc, scopeName }) {
  if (selection) {
    const target = selection.path?.length ? follow(doc, selection.path) : findById(doc, selection.id);
    const name = nameOf(target) ?? selection.id;
    const place = doc && target !== doc ? nameOf(doc) : scopeName;
    return `A kijelölés: ${[name, place].filter(Boolean).join(', ')}`;
  }
  if (cells?.length) return `A kijelölés: ${cells.length} mező, ${scopeName}`;
  return `A nézet: ${scopeName}`;
}
