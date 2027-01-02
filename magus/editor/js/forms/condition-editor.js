import { el } from '../dom.js';
import { helpButton, helpEntry } from '../help-content.js';
import { same } from './values.js';
import {
  addClause, addableConditions, addToGroup, anyOfImplicit, canUnwrap, changeKey, committedCondition, emitCondition, firstKey,
  isGroupEntry, moveChild, newEntry, parseCondition, unwrapGroup
} from './condition-model.js';
import { campaignEnabled } from './candidates.js';
import { addButton, focusKeyed, iconButton, note, rawValue } from './common.js';
import { fieldControl, fieldForm } from './field-form.js';

const MODES = { all: 'Mind teljesül', any: 'Bármelyik teljesül' };

export function conditionEditor({ value, onChange, ctx, scene = null, world = false, allowEmpty = true }) {
  const reference = ctx.store.reference;
  const root = el('div', { className: 'f-cond' });
  let tree = value === undefined || value === null ? null : parseCondition(value);
  let last = emitCondition(tree);

  const options = () => addableConditions(reference, {
    world,
    campaign: campaignEnabled(ctx.store.docs(), ctx.store.state.scope)
  });

  function emit() {
    const { hold, value: next } = committedCondition(tree);
    if (hold || same(next, last)) return;
    last = next;
    onChange(structuredClone(next));
  }

  function commit(...focus) {
    emit();
    build();
    focusKeyed(root, ...focus);
  }

  const join = (prefix, key) => (prefix ? `${prefix}.${key}` : String(key));

  function modeSelect(current, onPick) {
    const select = el('select', { className: 'f-mode', 'aria-label': 'Csoport típusa', 'data-key': 'mode' });
    for (const [key, label] of Object.entries(MODES)) select.append(el('option', { value: key }, label));
    select.value = current;
    select.addEventListener('change', () => onPick(select.value));
    return select;
  }

  function ownerOfNode(node, prefix) {
    if (node.entries.length === 1) return join(prefix, node.entries[0].key);
    return prefix || 'and';
  }

  function typeSelect(node, index, prefix) {
    const entry = node.entries[index];
    const select = el('select', { className: 'f-type-select', 'aria-label': 'Feltétel fajtája', 'data-key': 'type' });
    const available = options();
    for (const option of available) select.append(el('option', { value: option.value }, option.label));
    if (!available.some((o) => o.value === entry.key)) {
      const label = reference.conditions?.[entry.key]?.label ?? `Ismeretlen: ${entry.key}`;
      select.append(el('option', { value: entry.key }, label));
    }
    select.value = entry.key;
    select.addEventListener('change', () => {
      const key = select.value;
      changeKey(node, index, key, reference);
      const owner = join(prefix, node.entries[index]?.key === key ? key : 'all');
      commit([owner, 'type'], [owner, 'mode']);
    });
    return select;
  }

  function clauseValue(entry) {
    const spec = reference.conditions?.[entry.key];
    if (!spec || spec.shape === 'conditions') {
      const box = el('div', {});
      if (!spec) box.append(el('p', { className: 'f-note' }, `Ismeretlen mező: ${entry.key}`));
      box.append(rawValue(entry.value));
      return box;
    }
    const set = (next) => {
      entry.value = next;
      emit();
    };
    if (spec.shape === 'object') {
      return fieldForm({ fields: spec.params, value: entry.value, onChange: set, ctx, scene });
    }
    const [param] = spec.params;
    const type = spec.shape === 'strings' ? 'strings' : param.type;
    const control = fieldControl({ ...param, type, required: true }, entry.value, { onChange: set, ctx, scene });
    if (type !== 'strings') control.querySelector('input, select, textarea')?.setAttribute('aria-label', param.label);
    return control;
  }

  function renderEntry(node, index, prefix, remove, tools) {
    const entry = node.entries[index];
    const path = join(prefix, entry.key);
    const head = el('div', { className: 'f-head' });
    const buttons = el('span', { className: 'f-tools' });
    buttons.append(...tools);
    const box = el('div', { className: isGroupEntry(entry) ? 'f-group' : 'f-clause' });
    box.dataset.key = path;
    if (isGroupEntry(entry)) {
      head.append(modeSelect(entry.key, (mode) => {
        changeKey(node, index, mode, reference);
        commit([join(prefix, mode), 'mode']);
      }));
      if (helpEntry(`condition:${entry.key}`)) head.append(helpButton(`condition:${entry.key}`));
      if (canUnwrap(node, index)) {
        buttons.append(iconButton('⇤', 'Csoport megszüntetése', () => {
          unwrapGroup(node, index);
          const owner = ownerOfNode(node, prefix);
          commit([owner, 'type'], [owner, 'mode']);
        }, 'unwrap'));
      }
    } else {
      head.append(typeSelect(node, index, prefix));
      if (helpEntry(`condition:${entry.key}`)) head.append(helpButton(`condition:${entry.key}`));
    }
    buttons.append(iconButton('✕', isGroupEntry(entry) ? 'Csoport törlése' : 'Feltétel törlése', remove, 'remove'));
    head.append(buttons);
    box.append(head);
    if (!isGroupEntry(entry)) {
      box.append(clauseValue(entry));
      return box;
    }
    const children = el('div', { className: 'f-children' });
    const childOwner = (i) => ownerOfNode(entry.items[i], `${path}.${i}`);
    const focusChild = (i, control) => (entry.items[i]?.entries ? [childOwner(i), control] : ['', 'add']);
    entry.items.forEach((child, i) => {
      const move = (delta, symbol, label, key) => {
        const button = iconButton(symbol, label, () => {
          moveChild(entry, i, delta);
          commit(focusChild(i + delta, key), focusChild(i + delta, 'type'));
        }, key);
        button.disabled = i + delta < 0 || i + delta >= entry.items.length;
        return button;
      };
      const childTools = entry.items.length > 1 ? [move(-1, '↑', 'Feljebb', 'up'), move(1, '↓', 'Lejjebb', 'down')] : [];
      children.append(renderNode(child, `${path}.${i}`, () => {
        entry.items.splice(i, 1);
        const near = [i, i - 1].filter((j) => entry.items[j]).flatMap((j) => [focusChild(j, 'type'), focusChild(j, 'mode')]);
        commit(...near, [path, 'add']);
      }, childTools, false));
    });
    if (entry.key === 'any' && !entry.items.length) {
      const warning = note(null);
      warning.set('Üres „bármelyik” csoport: soha nem teljesül.', 'warn');
      children.append(warning.node);
    }
    children.append(addButton('+ Feltétel', () => {
      addToGroup(entry, options(), reference);
      commit(focusChild(entry.items.length - 1, 'type'));
    }));
    box.append(children);
    return box;
  }

  function renderNode(node, prefix, removeNode, tools, isRoot) {
    if (!node.entries) {
      const box = el('div', { className: 'f-clause' });
      box.dataset.key = prefix || 'raw';
      const head = el('div', { className: 'f-head' });
      const buttons = el('span', { className: 'f-tools' });
      buttons.append(...tools, iconButton('✕', 'Feltétel törlése', removeNode, 'remove'));
      head.append(el('span', { className: 'f-title' }, 'Nem értelmezhető feltétel'), buttons);
      box.append(head, rawValue(node.raw));
      return box;
    }
    const addHere = () => addButton('+ Feltétel', () => {
      addClause(node, options(), reference);
      const [first] = node.entries;
      if (node.entries.length === 1 && isGroupEntry(first)) {
        const at = first.items.length - 1;
        commit([ownerOfNode(first.items[at], `${join(prefix, first.key)}.${at}`), 'type']);
      } else {
        commit([join(prefix, node.entries.at(-1).key), 'type']);
      }
    });
    if (node.entries.length === 1) {
      const [entry] = node.entries;
      const single = renderEntry(node, 0, prefix, removeNode, tools);
      if (!isRoot || isGroupEntry(entry)) return single;
      const box = el('div', {});
      box.append(single, addHere());
      return box;
    }
    const box = el('div', { className: 'f-group' });
    box.dataset.key = prefix || 'and';
    const head = el('div', { className: 'f-head' });
    const buttons = el('span', { className: 'f-tools' });
    buttons.append(...tools, iconButton('✕', 'Csoport törlése', removeNode, 'remove'));
    head.append(modeSelect('all', () => {
      anyOfImplicit(node);
      commit([join(prefix, 'any'), 'mode']);
    }), buttons);
    const children = el('div', { className: 'f-children' });
    node.entries.forEach((_, i) => {
      children.append(renderEntry(node, i, prefix, () => {
        node.entries.splice(i, 1);
        const near = [i, i - 1].filter((j) => node.entries[j]).map((j) => [join(prefix, node.entries[j].key), 'remove']);
        commit(...near, [prefix || 'and', 'add']);
      }, []));
    });
    children.append(addHere());
    box.append(head, children);
    return box;
  }

  function removeRoot() {
    const available = options();
    const key = available.some((o) => o.value === 'always') ? 'always' : firstKey(available);
    tree = allowEmpty ? null : { entries: [newEntry(key, reference)] };
    commit(['', 'add'], [key, 'type']);
  }

  function build() {
    root.replaceChildren();
    if (tree) {
      root.append(renderNode(tree, '', removeRoot, [], true));
      return;
    }
    const line = el('div', { className: 'f-empty' });
    line.append(el('span', {}, allowEmpty ? 'Nincs feltétel.' : 'Kötelező mező.'), addButton('+ Feltétel', () => {
      tree = { entries: [newEntry(firstKey(options()), reference)] };
      commit([tree.entries[0].key, 'type']);
    }));
    root.append(line);
  }

  build();
  return root;
}
