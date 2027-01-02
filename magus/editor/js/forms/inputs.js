import { el, nextId } from '../dom.js';
import { convertScalar, parseInteger, same, scalarType } from './values.js';
import { note, originOf, pretty, rawValue, sceneOf } from './common.js';
import { refPicker } from './ref-picker.js';
import { NEW_KINDS } from './candidates.js';
import { normalizeColor } from '../../../src/look-model.js';

const absent = (value) => value === undefined || value === null;
const REQUIRED = 'Kötelező mező.';
const keyOf = (spec) => spec.name ?? 'value';

function stack(...nodes) {
  const box = el('div', { className: 'f-control' });
  box.append(...nodes);
  return box;
}

function textControl(spec, value, { onChange, id }) {
  if (!absent(value) && typeof value !== 'string') return stack(rawValue(value), el('p', { className: 'f-note' }, 'Nem szöveges érték.'));
  const input = el(spec.type === 'text' ? 'textarea' : 'input', { id, 'data-key': keyOf(spec) });
  if (spec.type !== 'text') input.type = 'text';
  input.value = value ?? '';
  const problem = note(input);
  const check = () => problem.set(spec.required && !input.value ? REQUIRED : null);
  input.addEventListener('input', () => {
    check();
    onChange(input.value === '' && !spec.required ? undefined : input.value);
  });
  check();
  return stack(input, problem.node);
}

function intControl(spec, value, { onChange, id, ctx }) {
  const input = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', id, 'data-key': keyOf(spec) });
  input.value = absent(value) ? '' : typeof value === 'number' ? String(value) : pretty(value);
  if (spec.default !== undefined) input.placeholder = `alapértelmezett: ${spec.default}`;
  const problem = note(input);
  const check = () => {
    const max = typeof spec.max === 'function' ? spec.max(ctx?.store?.reference) : spec.max;
    const parsed = parseInteger(input.value, spec.min, max);
    problem.set(parsed.error ?? (parsed.empty && spec.required ? REQUIRED : null));
    return parsed;
  };
  input.addEventListener('input', () => {
    const parsed = check();
    if (parsed.error) return;
    if (parsed.empty) {
      if (!spec.required) onChange(undefined);
    } else {
      onChange(parsed.value);
    }
  });
  check();
  return stack(input, problem.node);
}

function optionsOf(spec, ctx) {
  if (spec.type === 'bool') return [{ value: true, label: 'Igen' }, { value: false, label: 'Nem' }];
  return spec.options ?? ctx?.store.reference?.enums?.[spec.enum] ?? [];
}

function enumControl(spec, value, { onChange, ctx, id }) {
  const options = optionsOf(spec, ctx);
  const select = el('select', { id, 'data-key': keyOf(spec) });
  const at = options.findIndex((o) => same(o.value, value));
  const missing = value === undefined || value === '';
  if (!spec.required) {
    const fallback = options.find((o) => same(o.value, spec.default));
    select.append(el('option', { value: '' }, spec.emptyLabel ?? (fallback ? `alapértelmezett (${fallback.label})` : '—')));
  } else if (missing) {
    select.append(el('option', { value: '' }, '— válassz —'));
  }
  options.forEach((o, i) => select.append(el('option', { value: String(i) }, o.label)));
  const unknown = !missing && at < 0;
  if (unknown) select.append(el('option', { value: 'unknown' }, `Ismeretlen: ${pretty(value)}`));
  select.value = unknown ? 'unknown' : at < 0 ? '' : String(at);
  const problem = note(select);
  const check = () => {
    if (select.value === 'unknown') problem.set('Ismeretlen érték.', 'warn');
    else problem.set(spec.required && select.value === '' ? REQUIRED : null);
  };
  select.addEventListener('change', () => {
    check();
    if (select.value === '') {
      if (!spec.required) onChange(undefined);
    } else if (select.value !== 'unknown') {
      onChange(options[Number(select.value)].value);
    }
  });
  check();
  return stack(select, problem.node);
}

function checkboxControl(spec, value, { onChange, id }) {
  const input = el('input', { type: 'checkbox', id, 'data-key': keyOf(spec) });
  input.checked = value === true;
  input.addEventListener('change', () => {
    if (input.checked) onChange(true);
    else onChange(spec.required ? false : undefined);
  });
  return stack(input);
}

function colorControl(spec, value, { onChange, id }) {
  const fallback = normalizeColor(spec.default) ?? '#000000';
  if (!absent(value) && !normalizeColor(value)) {
    return stack(rawValue(value), el('p', { className: 'f-note' }, 'Érvénytelen szín.'));
  }
  const input = el('input', { type: 'color', id, 'data-key': keyOf(spec) });
  input.value = normalizeColor(value) ?? fallback;
  input.title = `alapértelmezett: ${fallback}`;
  const clear = el('button', { type: 'button', className: 'btn btn-sm f-clear', 'data-key': 'clear' }, 'alap');
  clear.disabled = absent(value);
  input.addEventListener('change', () => {
    const next = normalizeColor(input.value);
    if (!next) return;
    clear.disabled = false;
    onChange(next);
  });
  clear.addEventListener('click', () => {
    input.value = fallback;
    clear.disabled = true;
    onChange(undefined);
  });
  const box = el('div', { className: 'f-pair' });
  box.append(input, clear);
  return stack(box);
}

const SCALAR_TYPES = [['string', 'Szöveg'], ['int', 'Szám'], ['bool', 'Igen/nem']];

function scalarControl(spec, value, { onChange, ctx, id }) {
  if (!absent(value) && typeof value === 'object') return stack(rawValue(value));
  let current = value;
  const kind = el('select', { 'aria-label': 'Érték típusa', className: 'f-type', 'data-key': 'type' });
  for (const [key, label] of SCALAR_TYPES) kind.append(el('option', { value: key }, label));
  kind.value = scalarType(value);
  const slot = el('div', { className: 'f-grow' });
  const emit = (next) => {
    current = next;
    onChange(next);
  };
  const build = () => {
    const inner = { ...spec, name: 'value', type: kind.value, default: undefined };
    const make = kind.value === 'bool' ? enumControl : kind.value === 'int' ? intControl : textControl;
    slot.replaceChildren(make(inner, absent(current) ? undefined : current, { onChange: emit, ctx, id }));
  };
  const remembered = {};
  let shown = kind.value;
  kind.addEventListener('change', () => {
    if (current !== undefined && current !== null) {
      remembered[shown] = current;
      emit(remembered[kind.value] ?? convertScalar(current, kind.value));
    }
    shown = kind.value;
    build();
  });
  build();
  const box = el('div', { className: 'f-pair' });
  box.append(kind, slot);
  return box;
}

const pickPlaces = new WeakMap();

function placeOf(button) {
  const origin = originOf(button);
  return origin && JSON.stringify([origin, pickPlaces.get(button)?.() ?? null]);
}

const isCell = (value) => Array.isArray(value) && value.length === 2 && value.every(Number.isInteger);

export function positionControl(spec, value, { onChange, ctx, scene = null, id }) {
  const valid = isCell(value);
  const box = el('div', { className: 'f-position' });
  const problem = note(null);
  const inputs = ['X', 'Y'].map((axis, i) => {
    const input = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', id: i === 0 ? (id ?? nextId('cell')) : nextId('cell'), 'data-key': axis.toLowerCase() });
    input.value = valid ? String(value[i]) : '';
    const caption = el('label', { className: 'f-axis' });
    caption.append(el('span', { 'aria-hidden': 'true' }, axis), input);
    input.setAttribute('aria-label', `${spec.label ? `${spec.label} ` : ''}${axis}`);
    box.append(caption);
    return input;
  });
  const check = () => {
    const parsed = inputs.map((input) => parseInteger(input.value));
    const empties = parsed.filter((p) => p.empty).length;
    inputs.forEach((input, i) => {
      const bad = Boolean(parsed[i].error) || (Boolean(parsed[i].empty) && (empties === 1 || Boolean(spec.required)));
      if (bad) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    });
    if (parsed.some((p) => p.error)) problem.set('Egész számot adj meg.');
    else if (empties === 1) problem.set('Mindkét koordináta kell.');
    else if (empties === 2 && spec.required) problem.set(REQUIRED);
    else problem.set(null);
    return { parsed, empties };
  };
  const emit = () => {
    const { parsed, empties } = check();
    if (parsed.some((p) => p.error) || empties === 1) return;
    if (empties === 2) {
      if (!spec.required) onChange(undefined);
    } else {
      onChange(parsed.map((p) => p.value));
    }
  };
  inputs.forEach((input) => input.addEventListener('input', emit));
  if (typeof ctx?.pickCell === 'function') {
    const pick = el('button', { type: 'button', className: 'btn btn-sm f-pick', 'data-key': 'pick' }, 'Kijelölés a pályán');
    pickPlaces.set(pick, () => [ctx.store?.state.scope ?? null, sceneOf(scene) ?? null]);
    pick.addEventListener('click', async () => {
      const origin = placeOf(pick);
      const cell = await ctx.pickCell({ scene: sceneOf(scene) });
      if (!isCell(cell)) return;
      const live = pick.isConnected
        ? inputs
        : origin && [...document.querySelectorAll('.f-pick')].find((n) => placeOf(n) === origin)?.parentElement.querySelectorAll('input');
      live?.forEach((input, i) => {
        input.value = String(cell[i]);
      });
      live?.[0].dispatchEvent(new Event('input', { bubbles: true }));
    });
    box.append(pick);
  }
  check();
  if (!absent(value) && !valid) problem.set(`Érvénytelen érték: ${pretty(value)}`);
  return stack(box, problem.node);
}

function refControl(spec, value, { onChange, ctx, scene, id }) {
  return refPicker({
    kind: spec.ref,
    value: absent(value) ? undefined : value,
    onChange,
    ctx,
    scene,
    id,
    key: keyOf(spec),
    allowEmpty: !spec.required,
    allowNew: spec.allowNew ?? NEW_KINDS.has(spec.ref)
  });
}

function jsonControl(spec, value, { onChange, id }) {
  if (absent(value)) value = undefined;
  const input = el('textarea', { id, 'data-key': keyOf(spec) });
  input.value = value === undefined ? '' : JSON.stringify(value, null, 2);
  const problem = note(input);
  const check = () => {
    if (input.value.trim() === '') {
      problem.set(spec.required ? REQUIRED : null);
      return { empty: true };
    }
    try {
      return { value: JSON.parse(input.value) };
    } catch {
      problem.set('Érvénytelen JSON.', 'warn');
      return { error: true };
    }
  };
  input.addEventListener('input', () => {
    const result = check();
    if (result.error) return;
    if (result.empty) {
      if (!spec.required) onChange(undefined);
      return;
    }
    onChange(result.value);
  });
  check();
  return stack(input, problem.node);
}

const LEAVES = {
  string: textControl,
  text: textControl,
  int: intControl,
  bool: enumControl,
  checkbox: checkboxControl,
  enum: enumControl,
  color: colorControl,
  ref: refControl,
  scalar: scalarControl,
  json: jsonControl,
  position: positionControl
};

export function leafControl(spec, value, options) {
  const make = LEAVES[spec.type];
  return make ? make(spec, value, options) : rawValue(value);
}
