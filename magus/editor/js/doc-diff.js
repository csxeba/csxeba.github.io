const KEY_FIELDS = ['id', 'fighter', 'hero'];

export function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

export function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function equal(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((item, i) => equal(item, b[i]));
  }
  if (!isObject(a) || !isObject(b)) return false;
  const keysA = Object.keys(a).filter((k) => a[k] !== undefined);
  const keysB = Object.keys(b).filter((k) => b[k] !== undefined);
  return keysA.length === keysB.length && keysA.every((k) => Object.hasOwn(b, k) && equal(a[k], b[k]));
}

export function elementKey(element) {
  if (!isObject(element)) return null;
  for (const field of KEY_FIELDS) {
    if (element[field] !== undefined) return typeof element[field] === 'string' ? element[field] : null;
  }
  return null;
}

function listKeys(list) {
  const keys = list.map(elementKey);
  return keys.every((k) => k !== null) && new Set(keys).size === keys.length ? keys : null;
}

function diffValue(base, next, path, out, docId) {
  if (equal(base, next)) return;
  if (isObject(base) && isObject(next)) {
    const change = (key) => {
      if (next[key] === undefined) return;
      if (base[key] === undefined) out.push({ op: 'set', doc: docId, path: [...path, key], value: clone(next[key]) });
      else diffValue(base[key], next[key], [...path, key], out, docId);
    };
    KEY_FIELDS.forEach(change);
    for (const key of Object.keys(base)) {
      if (base[key] !== undefined && next[key] === undefined) out.push({ op: 'remove', doc: docId, path: [...path, key] });
    }
    Object.keys(next).filter((key) => !KEY_FIELDS.includes(key)).forEach(change);
    return;
  }
  if (Array.isArray(base) && Array.isArray(next)) {
    diffList(base, next, path, out, docId);
    return;
  }
  out.push({ op: 'set', doc: docId, path, value: clone(next) });
}

function diffList(base, next, path, out, docId) {
  const baseKeys = listKeys(base);
  const nextKeys = listKeys(next);
  if (baseKeys && nextKeys) {
    const wanted = new Set(nextKeys);
    const current = [];
    baseKeys.forEach((key) => {
      if (wanted.has(key)) current.push(key);
      else out.push({ op: 'remove', doc: docId, path: [...path, `#${key}`] });
    });
    nextKeys.forEach((key, i) => {
      const from = current.indexOf(key);
      if (from < 0) {
        const place = i < current.length ? { index: i } : {};
        out.push({ op: 'insert', doc: docId, path, ...place, value: clone(next[i]) });
        current.splice(i, 0, key);
        return;
      }
      if (from !== i) {
        out.push({ op: 'move', doc: docId, path: [...path, `#${key}`], index: i });
        current.splice(from, 1);
        current.splice(i, 0, key);
      }
      diffValue(base[baseKeys.indexOf(key)], next[i], [...path, `#${key}`], out, docId);
    });
    return;
  }
  if (base.length === next.length) {
    base.forEach((item, i) => diffValue(item, next[i], [...path, i], out, docId));
    return;
  }
  out.push({ op: 'set', doc: docId, path, value: clone(next) });
}

export function diffDocs(base, next, docId) {
  const out = [];
  diffValue(clone(base), clone(next), [], out, docId);
  return out;
}

function findIndex(list, token) {
  if (typeof token === 'number') return token >= 0 && token < list.length ? token : -1;
  if (typeof token !== 'string' || !token.startsWith('#')) return -1;
  const key = token.slice(1);
  return list.findIndex((item) => elementKey(item) === key);
}

function step(container, token) {
  if (Array.isArray(container)) {
    const i = findIndex(container, token);
    return i < 0 ? undefined : container[i];
  }
  return isObject(container) && Object.hasOwn(container, token) ? container[token] : undefined;
}

function applyOne(root, edit) {
  const { op, path } = edit;
  if (path.length === 0 && op !== 'insert') {
    return op === 'set' ? { root: clone(edit.value), ok: true } : { root, ok: false };
  }
  if (op === 'insert') {
    let list = root;
    for (const token of path) list = step(list, token);
    if (!Array.isArray(list)) return { root, ok: false };
    const key = elementKey(edit.value);
    if (key !== null) {
      const existing = list.find((item) => elementKey(item) === key);
      if (existing !== undefined) return { root, ok: equal(existing, edit.value) };
    }
    const index = edit.index === undefined ? list.length : Math.min(Math.max(edit.index, 0), list.length);
    list.splice(index, 0, clone(edit.value));
    return { root, ok: true };
  }
  let parent = root;
  for (const token of path.slice(0, -1)) parent = step(parent, token);
  const last = path[path.length - 1];
  if (Array.isArray(parent)) {
    const i = findIndex(parent, last);
    if (i < 0) return { root, ok: op === 'remove' };
    if (op === 'set') parent[i] = clone(edit.value);
    else if (op === 'remove') parent.splice(i, 1);
    else {
      const [item] = parent.splice(i, 1);
      parent.splice(Math.min(Math.max(edit.index, 0), parent.length), 0, item);
    }
    return { root, ok: true };
  }
  if (!isObject(parent)) return { root, ok: op === 'remove' };
  if (op === 'set') parent[last] = clone(edit.value);
  else if (op === 'remove') delete parent[last];
  else return { root, ok: false };
  return { root, ok: true };
}

export function applyWithDrops(doc, edits) {
  let root = clone(doc);
  const dropped = [];
  for (const edit of edits) {
    const result = applyOne(root, edit);
    root = result.root;
    if (!result.ok) dropped.push(edit);
  }
  return { doc: root, dropped };
}

export function applyEdits(doc, edits) {
  return applyWithDrops(doc, edits).doc;
}

function touched(edit) {
  if (edit.op === 'insert') return { path: edit.path, list: true };
  const last = edit.path[edit.path.length - 1];
  if (edit.op !== 'set' && typeof last === 'number') return { path: edit.path.slice(0, -1), list: false };
  return { path: edit.path, list: false };
}

function isPrefix(short, long) {
  return short.length <= long.length && short.every((token, i) => token === long[i]);
}

export function overlapping(a, b) {
  return a.some((left) => b.some((right) => {
    if (equal(left, right)) return false;
    if (left.op === 'insert' && right.op === 'insert' && equal(left.path, right.path)) return false;
    const x = touched(left);
    const y = touched(right);
    if (x.list && !y.list) return isPrefix(y.path, x.path);
    if (y.list && !x.list) return isPrefix(x.path, y.path);
    return isPrefix(x.path, y.path) || isPrefix(y.path, x.path);
  }));
}

function relocate(list, other, index) {
  const element = list[index];
  if (equal(other[index], element)) return index;
  const matches = other.flatMap((item, i) => (equal(item, element) ? [i] : []));
  if (matches.length === 1) return matches[0];
  return list.length === other.length ? index : -1;
}

function relocatePath(base, remote, path) {
  let from = base;
  let to = remote;
  const out = [];
  for (const token of path) {
    let next = token;
    if (typeof token === 'number' && Array.isArray(from) && Array.isArray(to)) {
      next = relocate(from, to, token);
      if (next < 0) return null;
    }
    out.push(next);
    from = from === undefined ? undefined : step(from, token);
    to = to === undefined ? undefined : step(to, next);
  }
  return out;
}

export function replay(base, remote, edits) {
  const dropped = [];
  const moved = edits.flatMap((edit) => {
    const path = relocatePath(base, remote, edit.path);
    if (path) return [{ ...edit, path }];
    dropped.push(edit);
    return [];
  });
  const result = applyWithDrops(remote, moved);
  return { doc: result.doc, dropped: [...dropped, ...result.dropped] };
}

export function rebaseWithDrops(base, local, remote, docId) {
  const edits = diffDocs(base, local, docId);
  const { doc, dropped } = replay(base, remote, edits);
  return { doc, dropped, overlap: overlapping(edits, diffDocs(base, remote, docId)) };
}

export function rebase(base, local, remote, docId) {
  return rebaseWithDrops(base, local, remote, docId).doc;
}

function matchByContent(previous, source) {
  const used = new Set();
  const found = source.map((item, i) => {
    const same = (j) => !used.has(j) && equal(previous[j], item);
    const j = i < previous.length && same(i) ? i : previous.findIndex((_, k) => same(k));
    if (j < 0) return undefined;
    used.add(j);
    return j;
  });
  return found.map((j, i) => {
    if (j !== undefined) return previous[j];
    if (i >= previous.length || used.has(i)) return undefined;
    used.add(i);
    return previous[i];
  });
}

export function reconcile(target, source) {
  if (Array.isArray(target) && Array.isArray(source)) {
    const keys = listKeys(source) && listKeys(target);
    const byKey = keys ? new Map(target.map((item) => [elementKey(item), item])) : null;
    const previous = [...target];
    const matched = byKey ? source.map((item) => byKey.get(elementKey(item))) : matchByContent(previous, source);
    const next = source.map((item, i) => adopt(matched[i], item));
    target.length = 0;
    target.push(...next);
    return target;
  }
  for (const key of Object.keys(target)) {
    if (!Object.hasOwn(source, key)) delete target[key];
  }
  for (const key of Object.keys(source)) target[key] = adopt(target[key], source[key]);
  return target;
}

export function adopt(current, next) {
  if ((Array.isArray(current) && Array.isArray(next)) || (isObject(current) && isObject(next))) {
    return reconcile(current, next);
  }
  return clone(next);
}
