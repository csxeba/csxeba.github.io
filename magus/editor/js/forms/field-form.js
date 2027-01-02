import { el, nextId } from '../dom.js';
import { helpButton } from '../help-content.js';
import { copy, isPlainObject, moveItem, same, setKey } from './values.js';
import { addButton, focusKeyed, iconButton, note, pretty, rawValue, sceneOf } from './common.js';
import { leafControl } from './inputs.js';
import { conditionEditor } from './condition-editor.js';
import { centerControl } from './center-field.js';
import { effectListEditor } from './effect-editor.js';
import { imageFieldControl } from './image-field.js';

const COMPOSITE = new Set(['condition', 'effects', 'strings', 'positions', 'list', 'object', 'position']);

function itemSpec(spec) {
  const type = spec.ref ? 'ref' : spec.enum || spec.options ? 'enum' : 'string';
  return { type, ref: spec.ref, enum: spec.enum, options: spec.options, allowNew: spec.allowNew, required: true };
}

function listControl(spec, value, { onChange, render, fresh, addLabel, title, sortable, minItems = 0, minMessage = null, canAdd = null }) {
  if (value !== undefined && value !== null && !Array.isArray(value)) return rawValue(value);
  let items = copy(value ?? []);
  const root = el('div', { className: 'f-list' });
  const missing = note(null);
  let addNode = null;
  const check = () => {
    if (minItems && items.length <= minItems && minMessage) missing.set(minMessage, 'warn');
    else missing.set(spec.required && !items.some((item) => item !== '') ? 'Kötelező mező.' : null);
  };
  const syncAdd = () => {
    if (addNode) addNode.disabled = Boolean(canAdd && !canAdd(copy(items)));
  };
  const emit = () => {
    check();
    syncAdd();
    onChange(items.length || spec.required ? copy(items) : undefined);
  };
  const keyOfItem = (item, i) => {
    const own = isPlainObject(item) && typeof item.id === 'string' && item.id ? item.id : null;
    const taken = own && items.filter((other) => other?.id === own).length > 1;
    return own && !taken ? own : String(i);
  };
  const at = (i, key) => [items[i] === undefined ? '' : keyOfItem(items[i], i), key];
  const restructure = (next, focus) => {
    items = next;
    emit();
    build();
    if (focus) focusKeyed(root, ...focus());
  };
  function build() {
    root.replaceChildren();
    items.forEach((item, i) => {
      const row = el('div', { className: title ? 'f-item' : 'f-row' });
      row.dataset.key = keyOfItem(item, i);
      const tools = el('span', { className: 'f-tools' });
      if (sortable) {
        const up = iconButton('↑', 'Feljebb', () => restructure(moveItem(items, i, -1), () => [at(i - 1, 'up'), at(i - 1, 'down')]), 'up');
        const down = iconButton('↓', 'Lejjebb', () => restructure(moveItem(items, i, 1), () => [at(i + 1, 'down'), at(i + 1, 'up')]), 'down');
        up.disabled = i === 0;
        down.disabled = i === items.length - 1;
        tools.append(up, down);
      }
      if (items.length > minItems) {
        tools.append(iconButton('✕', 'Elem törlése', () => {
          restructure(items.filter((_, j) => j !== i), () => [at(i, 'remove'), at(i - 1, 'remove'), ['', 'add']]);
        }, 'remove'));
      }
      let heading = null;
      const body = render(item, i, (next) => {
        items[i] = next;
        emit();
        row.dataset.key = keyOfItem(next, i);
        if (heading) {
          heading.textContent = title(next, i);
          row.setAttribute('aria-label', title(next, i));
        }
      });
      if (title) {
        const head = el('div', { className: 'f-head' });
        heading = el('span', { className: 'f-title' }, title(item, i));
        head.append(heading, tools);
        row.append(head, body);
      } else {
        row.append(body, tools);
      }
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', title ? title(item, i) : `${i + 1}. elem`);
      root.append(row);
    });
    check();
    root.append(missing.node);
    addNode = addButton(addLabel, () => {
      const next = fresh(copy(items));
      if (next === null || next === undefined) return;
      restructure([...items, next]);
      root.querySelector(`:scope > [role="group"]:nth-child(${items.length})`)?.querySelector('input, select, textarea')?.focus();
    });
    syncAdd();
    root.append(addNode);
  }
  build();
  return root;
}

function freshRecord(fields) {
  return Object.fromEntries(
    fields.filter((f) => f.required && f.default !== undefined).map((f) => [f.name, structuredClone(f.default)])
  );
}

export function fieldControl(spec, value, { onChange, ctx, scene = null, id }) {
  if (spec.type === 'image') {
    return imageFieldControl(spec, value, { onChange, ctx, id });
  }
  if (spec.type === 'center') {
    return centerControl(spec, value, { onChange, ctx, scene, id });
  }
  if (spec.type === 'condition') {
    return conditionEditor({ value, onChange, ctx, scene, world: spec.world ?? false, allowEmpty: !spec.required });
  }
  if (spec.type === 'effects') {
    return effectListEditor({ value, onChange: (next) => onChange(next ?? (spec.required ? [] : undefined)), ctx, scene });
  }
  if (spec.type === 'object') {
    if (value !== undefined && value !== null && !isPlainObject(value)) return rawValue(value);
    return fieldForm({
      fields: spec.fields,
      value,
      ctx,
      scene,
      onChange: (next) => onChange(Object.keys(next).length || spec.required ? next : undefined)
    });
  }
  if (spec.type === 'strings') {
    return listControl(spec, value, {
      onChange,
      addLabel: spec.addLabel ?? '+ Elem',
      fresh: () => '',
      render: (item, i, change) => {
        const control = leafControl({ ...itemSpec(spec), label: spec.label }, item, { onChange: (next) => change(next ?? ''), ctx, scene });
        control.querySelector('input, select, textarea')?.setAttribute('aria-label', `${spec.label} ${i + 1}.`);
        return control;
      }
    });
  }
  if (spec.type === 'positions') {
    return listControl(spec, value, {
      onChange,
      sortable: true,
      addLabel: spec.addLabel ?? '+ Mező',
      fresh: () => [0, 0],
      render: (item, i, change) => leafControl({ type: 'position', label: `${spec.label} ${i + 1}.`, required: true }, item, {
        onChange: change, ctx, scene
      })
    });
  }
  if (spec.type === 'list') {
    return listControl(spec, value, {
      onChange,
      sortable: true,
      addLabel: spec.addLabel ?? '+ Elem',
      title: spec.title ?? ((_, i) => `${i + 1}. elem`),
      minItems: spec.minItems,
      minMessage: spec.minMessage,
      canAdd: spec.canAdd,
      fresh: (items) => (spec.newItem ? spec.newItem(items) : freshRecord(typeof spec.fields === 'function' ? spec.fields({}) : spec.fields)),
      render: (item, i, change) => (isPlainObject(item)
        ? fieldForm({ fields: spec.fields, value: item, ctx, scene, onChange: change })
        : rawValue(item))
    });
  }
  return leafControl(spec, value, { onChange, ctx, scene, id });
}

function visible(field, value) {
  const rule = field.visibleIf;
  if (!rule) return true;
  if (typeof rule === 'function') return Boolean(rule(value));
  return Object.entries(rule).every(([key, expected]) =>
    Array.isArray(expected) ? expected.some((e) => same(e, value[key])) : same(expected, value[key])
  );
}

export function fieldForm({ fields, value, onChange, ctx, scene = null, ignore = [] }) {
  if (value !== undefined && value !== null && !isPlainObject(value)) return rawValue(value);
  let current = copy(value ?? {});
  const order = Object.keys(current);
  const defs = typeof fields === 'function' ? fields(current) : fields;
  const known = new Set([...defs.map((f) => f.name), ...ignore]);
  const root = el('div', { className: 'f-form' });
  const rows = [];

  const identify = () => {
    const identity = current.id ?? current.fighter ?? current.hero;
    if (typeof identity === 'string' && identity) root.dataset.identity = identity;
    else delete root.dataset.identity;
  };
  const refresh = () => {
    identify();
    for (const { field, row } of rows) row.hidden = !visible(field, current);
    for (const section of root.querySelectorAll(':scope > .f-section')) {
      section.hidden = [...section.querySelectorAll(':scope > .f-field')].every((row) => row.hidden);
    }
  };
  const update = (name, next) => {
    const record = setKey(current, name, next, order);
    if (same(record, current)) return;
    current = record;
    refresh();
    onChange(copy(current), name);
  };

  let section = root;
  let group = null;
  for (const field of defs) {
    if ((field.group ?? null) !== group) {
      group = field.group ?? null;
      if (group === null) {
        section = root;
      } else {
        section = el('div', { className: 'f-section', role: 'group', 'aria-label': group });
        section.append(el('p', { className: 'f-section-title' }, group));
        root.append(section);
      }
    }
    const row = el('div', { className: 'f-field' });
    row.dataset.key = field.name;
    const id = nextId('field');
    const fieldScene = field.scene ? () => sceneOf(field.scene, current) : scene;
    const control = fieldControl(field, current[field.name], {
      onChange: (next) => update(field.name, next),
      ctx,
      scene: fieldScene,
      id
    });
    let caption;
    if (COMPOSITE.has(field.type)) {
      caption = el('span', { className: 'f-label', id: `${id}-label` }, field.label);
      row.setAttribute('role', 'group');
      row.setAttribute('aria-labelledby', `${id}-label`);
    } else {
      caption = el('label', { className: 'f-label', for: id }, field.label);
    }
    const captionBox = el('div', { className: 'f-label-row' });
    captionBox.append(caption);
    if (field.helpKey) captionBox.append(helpButton(field.helpKey));
    row.append(captionBox, control);
    if (field.help) row.append(el('p', { className: 'f-help' }, field.help));
    section.append(row);
    rows.push({ field, row });
  }

  for (const key of Object.keys(current).filter((k) => !known.has(k))) {
    const row = el('div', { className: 'f-unknown' });
    row.dataset.key = key;
    const head = el('div', { className: 'f-head' });
    head.append(
      el('span', { className: 'f-title' }, `Ismeretlen mező: ${key}`),
      iconButton('✕', `A(z) ${key} mező törlése`, () => {
        const next = row.nextElementSibling ?? row.previousElementSibling;
        row.remove();
        update(key, undefined);
        next?.querySelector('input, select, textarea, button')?.focus();
      }, 'remove')
    );
    row.append(head, el('code', { className: 'f-raw' }, pretty(current[key])));
    root.append(row);
  }
  refresh();
  return root;
}
