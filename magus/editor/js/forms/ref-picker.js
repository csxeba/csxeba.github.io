import { el, nextId } from '../dom.js';
import { filterCandidates, matchTyped, refCandidates, SCENE_KINDS } from './candidates.js';
import { note, pretty, sceneOf } from './common.js';

const KIND_NAMES = {
  character: 'Karakter', fighter: 'Harcos', weapon: 'Fegyver', item: 'Tárgy', dialogue: 'Párbeszéd',
  dialogue_result: 'Párbeszéd-eredmény', scene: 'Jelenet', node: 'Csomópont', encounter: 'Harci esemény', door: 'Ajtó',
  interactable: 'Interaktív elem', exit: 'Kijárat', entry_point: 'Belépési pont', npc: 'NPC', guard: 'Őr',
  secret_wall: 'Titkos fal', trap: 'Csapda', trigger: 'Kiváltó mező', flag: 'Jelző', var: 'Változó',
  mission: 'Küldetés', location: 'Helyszín', campaign: 'Kampány', status: 'Státuszhatás', class: 'Kaszt', god: 'Isten',
  armor: 'Páncél', shield: 'Pajzs', skill: 'Képzettség', school: 'Iskola', power: 'Képesség',
  weapon_group: 'Fegyvercsoport'
};

const LIMIT = 200;

export function refPicker({ kind, value, onChange, ctx, scene = null, allowEmpty = false, allowNew = false, id = null, key = 'value' }) {
  let current = value;
  let options = [];
  let active = -1;
  let session = null;
  const listId = nextId('options');
  const input = el('input', {
    type: 'text',
    id: id ?? nextId('ref'),
    role: 'combobox',
    autocomplete: 'off',
    spellcheck: 'false',
    'aria-autocomplete': 'list',
    'aria-expanded': 'false',
    'aria-controls': listId,
    'data-key': key
  });
  if (!id) input.setAttribute('aria-label', KIND_NAMES[kind] ?? kind);
  input.placeholder = allowNew ? 'Válassz, vagy írj újat' : 'Keresés…';
  const popup = el('ul', { className: 'f-options', id: listId, role: 'listbox', hidden: '' });
  const code = el('p', { className: 'f-code', hidden: '' });
  const problem = note(input);
  const wrapper = el('div', { className: 'f-combo' });
  wrapper.append(input, popup, code, problem.node);

  const candidates = () => refCandidates({
    docs: ctx.store.docs(),
    scope: ctx.store.state.scope,
    reference: ctx.store.reference,
    kind,
    scene: sceneOf(scene)
  });

  const shown = (found) => found?.label ?? (typeof current === 'string' ? current : '');

  function describe(rewrite = true) {
    const found = candidates().find((c) => c.id === current);
    if (rewrite) input.value = shown(found);
    code.hidden = !found || found.label === found.id;
    code.textContent = found?.id ?? '';
    const here = sceneOf(scene);
    if (current !== undefined && current !== null && typeof current !== 'string') {
      problem.set(`Érvénytelen érték: ${pretty(current)}`);
    } else if (!current) {
      problem.set(allowEmpty ? null : 'Kötelező mező.');
    } else if (!found && !allowNew) {
      problem.set(`Nincs ilyen: ${current}`);
    } else if (found && here && SCENE_KINDS.has(kind) && found.scene !== here) {
      problem.set('Ez egy másik jelenetben van.', 'warn');
    } else {
      problem.set(null);
    }
  }

  function commit(next) {
    if (next === current) return;
    current = next;
    onChange(next);
  }

  function highlight(index) {
    active = index;
    const items = popup.querySelectorAll('[role="option"]');
    items.forEach((item, i) => item.setAttribute('aria-selected', String(i === active)));
    if (items[active]) {
      input.setAttribute('aria-activedescendant', items[active].id);
      items[active].scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function close() {
    popup.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function begin() {
    session ??= { list: candidates(), original: current };
    return session;
  }

  function confirm() {
    if (session) session.original = current;
  }

  function choose(option) {
    commit(option.id);
    confirm();
    close();
    describe();
  }

  function open(query, preset = null) {
    const matches = filterCandidates(begin().list, query);
    options = matches.slice(0, LIMIT);
    popup.replaceChildren();
    let group = '';
    options.forEach((option, i) => {
      if (option.group !== group) {
        group = option.group;
        popup.append(el('li', { className: 'f-option-group', role: 'presentation' }, group));
      }
      const item = el('li', { id: `${listId}-${i}`, role: 'option', className: 'f-option' });
      item.append(el('span', {}, option.label));
      if (option.label !== option.id) item.append(el('span', { className: 'f-option-id' }, option.id));
      item.addEventListener('click', () => choose(option));
      popup.append(item);
    });
    const text = query.trim();
    const fresh = allowNew && text && !begin().list.some((c) => c.id === text);
    const hint = fresh ? 'Új név lesz.' : options.length ? null : allowNew ? 'Még nincs ilyen név.' : 'Nincs találat.';
    if (hint) popup.append(el('li', { className: 'f-option-empty', role: 'presentation' }, hint));
    if (matches.length > LIMIT) popup.append(el('li', { className: 'f-option-empty', role: 'presentation' }, 'Szűkítsd a keresést a többihez.'));
    popup.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    const selected = options.findIndex((o) => o.id === current);
    highlight(preset ?? (query ? (allowNew ? -1 : 0) : selected));
  }

  const unsettled = () => input.value !== shown(candidates().find((c) => c.id === current));

  function keyboard(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (popup.hidden) {
        open('');
        return;
      }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      if (!options.length) return;
      if (active < 0) highlight(step > 0 ? 0 : options.length - 1);
      else highlight((active + step + options.length) % options.length);
    } else if (event.key === 'Enter') {
      const emptied = allowEmpty && !input.value.trim() && unsettled();
      if (popup.hidden && !emptied) return;
      event.preventDefault();
      if (!popup.hidden && options[active]) {
        choose(options[active]);
        return;
      }
      if (emptied) commit(undefined);
      confirm();
      close();
      describe();
    } else if (event.key === 'Escape' && (!popup.hidden || unsettled())) {
      event.preventDefault();
      event.stopPropagation();
      if (allowNew) commit(begin().original);
      close();
      describe();
    }
  }

  function settle() {
    if (!input.isConnected) return;
    if (unsettled()) {
      if (!input.value.trim()) {
        if (allowEmpty) commit(undefined);
      } else if (!allowNew) {
        const match = matchTyped(candidates(), input.value);
        if (match) commit(match.id);
      }
    }
    describe();
  }

  popup.addEventListener('mousedown', (event) => event.preventDefault());
  input.addEventListener('focus', begin);
  input.addEventListener('click', () => {
    if (popup.hidden) open('');
  });
  input.addEventListener('input', () => {
    begin();
    const text = input.value.trim();
    if (allowNew && (text || !allowEmpty)) {
      commit(text);
      describe(false);
    }
    open(input.value, text ? null : -1);
  });
  input.addEventListener('keydown', keyboard);
  input.addEventListener('blur', () => {
    close();
    queueMicrotask(() => {
      settle();
      session = null;
    });
  });

  describe();
  return wrapper;
}
