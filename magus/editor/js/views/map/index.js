import { button, el, lockBroken, makeField, placeholder } from '../../dom.js';
import { focusPath } from '../../forms/common.js';
import { missionDocs } from '../../scopes.js';
import { KINDS, KIND_LIST } from './kinds/index.js';
import { BRUSHES, TILES, setTile, tileAt } from './tiles.js';
import {
  addElement, elementOfPath, findRecord, freshId, issuesByElement, neighbour, pathOf, cellsOf, placeProblem, resolveMovedIndex, toggleCell, standable
} from './model.js';
import { sceneState, scopeState, setSelection } from './state.js';
import { repairedShape, shapeProblems } from './shape.js';
import { createStage } from './stage.js';
import { createList } from './list.js';
import { createActions } from './actions.js';
import { drawInspector } from './inspector.js';
import { finishPick, pickingInView, registerMap } from './pick.js';
import { confirmDialog, guarded, idDialog, insertNpcDialog, previewFrom, sceneDialog, usagesDialog } from './dialogs.js';

export { installPickCell } from './pick.js';

const HEROES_DOC = 'characters/heroes.json';
let live = null;
let reported = null;

export function render(container, ctx) {
  let cleanup = null;
  const rerender = () => {
    cleanup?.();
    cleanup = mount(container, ctx, rerender);
  };
  cleanup = mount(container, ctx, rerender);
  return () => cleanup?.();
}

function mount(container, ctx, rerender) {
  const { store } = ctx;
  const { state } = store;
  container.replaceChildren();
  if (!state.mission) {
    container.append(placeholder('Ehhez a hatókörhöz nincs küldetés.'));
    return undefined;
  }
  const scope = state.scope;
  const sceneDoc = (id) => missionDocs(store.docs(), scope)?.scenes?.[id] ?? `${scope}/scenes/${id}.json`;
  const openNewScene = () => sceneDialog(ctx, {
    scope,
    onCreated: (id) => ctx.navigate('map', { kind: 'scene', id, doc: sceneDoc(id), path: [] })
  });
  const sceneIds = Object.keys(state.scenes);
  if (!sceneIds.length) {
    const empty = placeholder('Ebben a küldetésben még nincs pálya.');
    empty.append(button('Új jelenet', openNewScene, 'btn btn-primary'));
    container.append(empty);
    return undefined;
  }
  if (!state.scenes[state.selectedSceneId]) state.selectedSceneId = sceneIds[0];
  const sceneId = state.selectedSceneId;
  const docId = sceneDoc(sceneId);
  const sceneSelect = el('select', { 'aria-label': 'Jelenet választása', className: 'map-scene-select', 'data-key': 'scene' });
  for (const id of sceneIds) sceneSelect.append(el('option', { value: id }, state.scenes[id].name || id));
  sceneSelect.value = sceneId;
  sceneSelect.addEventListener('change', () => {
    finishPick(null);
    ctx.navigate('map', { kind: 'scene', id: sceneSelect.value, doc: sceneDoc(sceneSelect.value), path: [] });
  });
  const problems = shapeProblems(store.doc(docId));
  if (problems.length) {
    const bar = el('div', { className: 'pane-bar map-bar' });
    bar.append(sceneSelect);
    const panel = el('section', { className: 'map-shape-problems', 'data-key': 'shape-problems' });
    panel.append(el('h2', { className: 'map-section-title' }, 'A pálya adatai hibásak'));
    const list = el('ul', { className: 'map-issues is-error', 'data-key': 'problems' });
    problems.forEach((message, i) => {
      const item = el('li', {}, message);
      item.dataset.key = `problem-${i}`;
      list.append(item);
    });
    panel.append(
      list,
      el('p', { className: 'map-hint' }, 'A javítás csak a hibás részeket távolítja el, és visszavonható.')
    );
    const repair = button('Hibás részek eltávolítása', () => {
      try {
        store.mutate(docId, 'Pálya javítása', (doc) => {
          const fixed = repairedShape(doc);
          for (const key of Object.keys(doc)) delete doc[key];
          Object.assign(doc, fixed);
        }).catch((error) => ctx.toast(error.message, 'err'));
      } catch (error) {
        ctx.toast(error.message, 'err');
        return;
      }
      rerender();
    }, 'btn btn-primary');
    repair.dataset.key = 'repair';
    panel.append(repair);
    const root = el('div', { className: 'map-root' });
    root.append(bar, panel);
    container.append(root);
    return undefined;
  }
  const ui = scopeState(scope);
  const incoming = state.selection !== reported && state.selection?.doc === docId && state.selection.path?.length ? state.selection.path : null;

  const session = {
    ctx,
    scope,
    sceneId,
    docId,
    ui,
    current: () => live ?? session,
    state: () => sceneState(scope, sceneId),
    scene: () => store.doc(docId),
    issues: () => issuesByElement(store.doc(docId), state.issues, docId),
    fighterName: (id) => state.fighters.find((f) => f.id === id)?.name
      ?? (store.doc(HEROES_DOC) ?? []).find((h) => h.id === id)?.name
      ?? id,
    title: (kind, key, record) => KINDS[kind].title(record, session.env(), key),
    env: () => ({
      reference: store.reference,
      fighters: state.fighters,
      dialogues: state.dialoguesDoc.dialogues ?? {},
      scene: session.scene(),
      options: ui.options,
      freshId: (prefix) => freshId(session.scene(), prefix),
      neighbour: (x, y) => neighbour(session.scene(), x, y),
      fighterName: session.fighterName
    })
  };

  function report() {
    const current = session.state();
    const selected = current.selected;
    const record = selected && findRecord(session.scene(), selected.kind, selected.key);
    reported = record
      ? { kind: selected.kind, id: selected.key, doc: docId, path: pathOf(session.scene(), selected.kind, selected.key) }
      : { kind: 'scene', id: sceneId, doc: docId, path: [] };
    store.select(reported, current.cell ? [current.cell] : null);
  }

  const split = el('div', { className: 'map-layout' });
  const left = el('div', { className: 'map-left' });
  const centre = el('div', { className: 'map-centre' });
  const right = el('div', { className: 'map-right' });
  const inspectorBody = el('div', { className: 'pane-scroll map-inspector' });
  const paletteBody = el('div', { className: 'pane-scroll map-palette' });

  const stage = createStage({
    sceneState: session.state,
    scene: session.scene,
    issues: session.issues,
    name: (kind, key, record) => session.title(kind, key, record),
    footprints: () => store.reference?.prop_footprints ?? {},
    showFov: () => ui.showFov,
    tool: () => ui.tool,
    picking: pickingInView,
    picked: finishPick,
    describe: (cell) => {
      const ch = tileAt(session.scene(), ...cell);
      return ch === null ? '' : `${cell[0]}, ${cell[1]} · ${session.scene().tile_legend?.[ch] ?? TILES[ch]?.label ?? ch}`;
    },
    selectCell(cell, hits) {
      const current = session.state();
      current.cell = cell;
      const kept = hits.find((h) => h.kind === current.selected?.kind && h.key === current.selected.key);
      session.select(kept ?? hits[0] ?? null, { keepCell: true });
    },
    select: (hit) => session.select(hit, { keepCell: true }),
    place: (kind, cell) => session.addElement(kind, cell),
    face(target, facing) {
      session.commit('Irány beállítása', (scene) => {
        const record = findRecord(scene, target.kind, target.key);
        if (record) record.facing = facing;
      });
      session.drawInspector();
    },
    paint(ch, cells) {
      session.commit('Pálya festése', (scene) => {
        for (const [x, y] of cells) {
          if (!['d', 's', 'r', 'o', 'p'].includes(tileAt(scene, x, y))) setTile(scene, x, y, ch);
        }
      });
      session.drawInspector();
    },
    modeCells() {
      const { target } = session.state().mode;
      if (target.kind === 'scene') return session.scene()[target.field] ?? [];
      const record = findRecord(session.scene(), target.kind, target.key);
      return record ? cellsOf(target.kind, record) : [];
    },
    toggleCells(cells, on) {
      const { target } = session.state().mode;
      let problem = null;
      session.commit('Mezők szerkesztése', (scene) => {
        for (const cell of cells) problem = toggleCell(scene, target, cell, on) ?? problem;
      });
      if (problem) ctx.toast(problem, 'err');
      session.drawInspector();
    },
    move: (target, dx, dy, slot, from) => session.actions.move(target, dx, dy, slot, from),
    addPatrolPoint(cell) {
      const current = session.state();
      const { key } = current.selected;
      const guard = findRecord(session.scene(), 'guard', key);
      if (!standable(session.scene(), ...cell)) {
        ctx.toast('A járőrpont csak járható mezőre kerülhet.', 'err');
        return;
      }
      const point = { x: cell[0], y: cell[1], facing: guard.patrol?.at(-1)?.facing ?? guard.facing };
      if (!guard.patrol) {
        current.mode.draft.push(cell);
        if (current.mode.draft.length < 2) {
          stage.draw();
          return;
        }
      }
      session.commit('Járőrpont hozzáadása', (scene) => {
        const found = findRecord(scene, 'guard', key);
        found.patrol ??= current.mode.draft.slice(0, -1).map(([x, y]) => ({ x, y, facing: found.facing }));
        found.patrol.push(point);
      });
      current.mode.draft = [];
      session.drawInspector();
    },
    movePatrolPoint(index, cell, from) {
      const selected = session.state().selected;
      if (!selected) return;
      const { key } = selected;
      if (!standable(session.scene(), ...cell)) {
        ctx.toast('A járőrpont csak járható mezőre kerülhet.', 'err');
        return;
      }
      const patrol = findRecord(session.scene(), 'guard', key)?.patrol;
      const at = patrol ? resolveMovedIndex(patrol.map((p) => [p.x, p.y]), index, from) : null;
      if (at === null) {
        ctx.toast('Ez a pont közben megváltozott, a mozgatás elmaradt.', 'err');
        return;
      }
      session.commit('Járőrpont mozgatása', (scene) => {
        const point = findRecord(scene, 'guard', key)?.patrol?.[at];
        if (point) [point.x, point.y] = cell;
      });
      session.drawInspector();
    },
    escape() {
      const current = session.state();
      if (pickingInView()) finishPick(null);
      else if (current.mode) current.mode = null;
      else if (ui.tool !== 'select') session.setTool('select');
      else if (current.selected || current.cell) {
        current.cell = null;
        session.select(null);
        return;
      }
      stage.draw();
      session.drawInspector();
    },
    remove: (target) => session.actions.remove(target)
  });

  session.actions = createActions(session.current);
  session.drawStage = () => stage.draw();
  session.drawInspector = () => {
    drawInspector(session, inspectorBody);
    report();
  };

  session.commit = (label, fn) => {
    let failure = null;
    try {
      store.mutate(docId, label, fn).catch((error) => ctx.toast(error.message, 'err'));
    } catch (error) {
      failure = error;
    }
    stage.draw();
    list.draw();
    if (failure) throw failure;
  };
  session.touch = (fn) => {
    fn(store.doc(docId));
    store.markDirty(docId);
    stage.draw();
    list.draw();
  };
  session.select = (target, { centre: centred = false, keepCell = false } = {}) => {
    const current = session.state();
    const changed = setSelection(current, target);
    const record = target && findRecord(session.scene(), target.kind, target.key);
    const cell = record ? cellsOf(target.kind, record)[0] : null;
    if (!keepCell) current.cell = centred && cell ? cell : null;
    if (centred && cell) stage.centre(cell);
    stage.draw();
    list.draw();
    session.drawInspector();
  };
  session.addElement = (kind, cell) => guarded(ctx, () => {
    const spec = KINDS[kind];
    const problem = cell ? placeProblem(session.scene(), kind, ...cell) : null;
    if (problem) throw new Error(problem);
    const env = session.env();
    const record = spec.create(env, ...(cell ?? []));
    const name = spec.map ? env.freshId('bejarat') : null;
    let key = null;
    session.commit(`${spec.label} hozzáadása`, (scene) => {
      key = addElement(scene, kind, record, name);
    });
    session.state().cell = cell;
    session.select({ kind, key }, { keepCell: true });
    drawPalette();
  });

  session.setTool = (tool) => {
    ui.tool = tool;
    ui.tab = 'palette';
    session.state().mode = null;
    drawLeft();
    stage.draw();
  };

  function toolButton(tool, label, color, glyph) {
    const node = button('', () => session.setTool(tool), `map-tool${ui.tool === tool ? ' is-active' : ''}`);
    node.dataset.key = tool;
    node.setAttribute('aria-pressed', String(ui.tool === tool));
    const swatch = el('span', { className: 'map-swatch', 'aria-hidden': 'true' }, glyph);
    swatch.style.background = color;
    node.append(swatch, el('span', {}, label));
    return node;
  }

  function optionSelect(label, key, options, fallback) {
    const select = el('select', { 'data-key': key });
    for (const [value, text] of options) select.append(el('option', { value }, text));
    select.value = ui.options[key] && options.some(([v]) => v === ui.options[key]) ? ui.options[key] : fallback;
    ui.options[key] = select.value || null;
    select.addEventListener('change', () => (ui.options[key] = select.value));
    return makeField(label, select);
  }

  function toolOptions() {
    const box = el('div', { className: 'map-tool-options', 'data-key': 'options' });
    const facings = (store.reference?.enums?.facing ?? []).map((o) => [o.value, o.label]);
    if (ui.tool === 'place:guard') {
      const used = new Set((session.scene().guards ?? []).map((g) => g.fighter));
      const free = state.fighters.filter((f) => !used.has(f.id));
      const preferred = free.find((f) => f.role === 'enemy' || f.role === 'boss') ?? free[0];
      box.append(
        optionSelect('Harcos', 'fighter', free.map((f) => [f.id, f.name || f.id]), preferred?.id ?? ''),
        optionSelect('Irány', 'facing', facings, 's'),
        button('NPC beillesztése a tárból…', () => insertNpcDialog(ctx, {
          scope,
          taken: new Set([...state.fighters.map((f) => f.id), ...(store.doc(HEROES_DOC) ?? []).map((h) => h.id)]),
          onInserted: (id) => {
            ui.options.fighter = id;
            session.current().setTool('place:guard');
          }
        }))
      );
    } else if (ui.tool === 'place:npc') {
      const dialogues = Object.entries(state.dialoguesDoc.dialogues ?? {});
      box.append(
        optionSelect('Alap párbeszéd', 'dialogue', dialogues.map(([id, d]) => [id, d.title || id]), dialogues[0]?.[0] ?? ''),
        optionSelect('Irány', 'facing', facings, 's')
      );
    }
    const hint = ui.tool === 'select'
      ? 'Kattintás: kijelölés. Húzás: mozgatás, üres helyen görgetés. Görgő: nagyítás.'
      : ui.tool.startsWith('paint:')
        ? 'Húzással festhetsz. Jobb gomb: padló.'
        : 'Kattints a pályára az elhelyezéshez. Esc: vissza a kijelöléshez.';
    box.append(el('p', { className: 'map-hint' }, hint));
    return box;
  }

  function drawPalette() {
    const terrain = el('div', { className: 'map-tools', role: 'group', 'aria-label': 'Terep' });
    terrain.append(...BRUSHES.map((ch) => toolButton(`paint:${ch}`, TILES[ch].label, TILES[ch].color, ch)));
    const placeable = el('div', { className: 'map-tools', role: 'group', 'aria-label': 'Elemek' });
    placeable.append(...KIND_LIST.filter((k) => k.shape !== 'none').map((k) => toolButton(`place:${k.kind}`, k.label, k.color, k.glyph)));
    paletteBody.replaceChildren(
      toolButton('select', 'Kijelölés és mozgatás', '#4ca6a8', '↖'),
      toolOptions(),
      el('h3', { className: 'map-group-title' }, 'Elem elhelyezése'),
      placeable,
      el('h3', { className: 'map-group-title' }, 'Falak és terep'),
      terrain
    );
  }

  const list = createList(session);

  const tabs = el('div', { className: 'map-tabs', role: 'tablist' });
  const tabBody = el('div', { className: 'map-tab-body' });
  function drawLeft() {
    tabs.replaceChildren(...[['palette', 'Paletta'], ['list', 'Elemek']].map(([id, label]) => {
      const tab = button(label, () => {
        ui.tab = id;
        drawLeft();
      }, `map-tab${ui.tab === id ? ' is-active' : ''}`);
      tab.dataset.key = id;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(ui.tab === id));
      return tab;
    }));
    if (ui.tab === 'palette') {
      drawPalette();
      tabBody.replaceChildren(paletteBody);
    } else {
      list.draw();
      tabBody.replaceChildren(list.element);
    }
  }
  left.append(tabs, tabBody);

  const bar = el('div', { className: 'pane-bar map-bar' });
  const openScene = (id) => ctx.navigate('map', { kind: 'scene', id, doc: sceneDoc(id), path: [] });

  const duplicateScene = () => idDialog(ctx, {
    title: 'Jelenet másolása',
    label: 'Az új jelenet azonosítója',
    value: `${sceneId}-masolat`,
    submit: 'Másolás',
    onSubmit: async (id) => {
      await store.run('duplicate', { scope, kind: 'scene', id: sceneId, new_id: id });
      openScene(id);
    }
  });
  const renameScene = () => idDialog(ctx, {
    title: 'Jelenet átnevezése',
    label: 'Új azonosító',
    value: sceneId,
    submit: 'Átnevezés',
    onSubmit: async (id) => {
      if (id === sceneId) return;
      await store.run('rename', { scope, kind: 'scene', old: sceneId, new: id });
      openScene(id);
    }
  });
  const deleteScene = () => guarded(ctx, async () => {
    await store.flush();
    const { refs } = await store.refs('scene', sceneId);
    const usages = refs.filter((ref) => ref.role !== 'define');
    const run = async () => {
      await store.run('delete', { scope, kind: 'scene', id: sceneId, confirm: true });
    };
    if (usages.length) usagesDialog(ctx, { name: session.scene().name, usages, onConfirm: run });
    else confirmDialog(ctx, { title: 'Jelenet törlése', lines: [`Törlöd a(z) „${session.scene().name}” jelenetet minden elemével együtt?`], confirm: 'Törlés', onConfirm: run });
  });

  const fovId = 'map-fov';
  const fov = el('input', { type: 'checkbox', id: fovId });
  fov.checked = ui.showFov;
  fov.addEventListener('change', () => {
    ui.showFov = fov.checked;
    stage.draw();
  });
  const fovLabel = el('label', { className: 'map-check', for: fovId });
  fovLabel.append(fov, el('span', {}, 'Őrök látótere'));

  const zoom = (label, name, task) => {
    const node = button(label, task, 'btn btn-sm btn-ghost');
    node.setAttribute('aria-label', name);
    node.title = name;
    return node;
  };
  const sceneActions = el('div', { className: 'map-bar-group' });
  sceneActions.append(sceneSelect, button('Új', openNewScene), button('Másolat', duplicateScene), button('Átnevezés', renameScene), button('Törlés', deleteScene, 'btn btn-sm btn-danger'));
  const viewActions = el('div', { className: 'map-bar-group' });
  viewActions.append(
    fovLabel,
    zoom('−', 'Kicsinyítés', () => stage.zoom(1 / 1.25)),
    zoom('+', 'Nagyítás', () => stage.zoom(1.25)),
    zoom('Illesztés', 'Az egész pálya látszódjon', () => stage.fit()),
    button('Próbajáték innen', () => previewFrom(ctx, { scope, sceneId }), 'btn btn-sm btn-brass')
  );
  bar.append(sceneActions, viewActions);
  centre.append(stage.element);
  right.append(inspectorBody);
  split.append(left, centre, right);
  const root = el('div', { className: 'map-root' });
  root.append(bar, split);
  container.append(root);

  session.drawAll = () => {
    const current = session.state();
    if (current.selected && !findRecord(session.scene(), current.selected.kind, current.selected.key)) setSelection(current, null);
    drawLeft();
    list.draw();
    stage.draw();
    session.drawInspector();
  };

  live = session;
  let jumped = null;
  if (incoming) jumped = elementOfPath(session.scene(), incoming);
  if (jumped) setSelection(session.state(), jumped);
  else if (incoming) setSelection(session.state(), null);
  session.drawAll();
  if (jumped) {
    const [cell] = cellsOf(jumped.kind, findRecord(session.scene(), jumped.kind, jumped.key));
    if (cell) stage.centre(cell);
    ui.tab = 'list';
    drawLeft();
    if (incoming.length > 2) {
      focusPath(inspectorBody, incoming.slice(2), { aliases: { x: 'pos', y: 'pos' } });
    }
  } else if (incoming?.length) {
    const aliases = { tile_legend: 'legend', shadow_cells: 'shadow' };
    if (incoming[0] === 'tile_legend' && incoming[1] !== undefined) aliases[String(incoming[1])] = `tile-${incoming[1]}`;
    if (incoming[0] === 'sanctuary') aliases.pszi_refill = typeof session.scene().sanctuary?.pszi_refill === 'number' ? 'amount' : 'mode';
    focusPath(inspectorBody, incoming, { aliases });
  }

  const unregister = registerMap({
    sceneId: () => sceneId,
    refresh() {
      stage.banner(pickingInView() ? 'Kattints egy mezőre a pályán.' : null, () => finishPick(null));
      stage.draw();
    }
  });
  stage.banner(pickingInView() ? 'Kattints egy mezőre a pályán.' : null, () => finishPick(null));

  const unsubscribe = store.subscribe((_state, reason) => {
    if (reason !== 'issues') return;
    list.draw();
    stage.draw();
  });

  const banner = lockBroken(store, docId, left, centre, right);
  if (banner) container.prepend(banner);

  return () => {
    unsubscribe();
    unregister();
    stage.destroy();
    if (live === session) live = null;
  };
}
