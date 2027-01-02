import { KINDS } from './kinds/index.js';
import { cloneElement, findRecord, freshId, placeProblem, removeElement, addElement, cellsOf, moveElement, resolveMovedIndex } from './model.js';
import { confirmDialog, guarded, idDialog, usagesDialog } from './dialogs.js';
import { setSelection } from './state.js';

const OFFSETS = [[1, 0], [0, 1], [-1, 0], [0, -1], [2, 0], [0, 2], [-2, 0], [0, -2], [1, 1], [-1, -1]];
const RENAMABLE_HERE = new Set(['prop', 'guide', 'hazard']);

export const canRename = (kind) => Boolean(KINDS[kind].tools.rename) || RENAMABLE_HERE.has(kind);
export const canDuplicate = (kind) => kind !== 'guard';

export function createActions(current) {
  const elementId = (session, key) => `${session.sceneId}/${key}`;

  function forget(session) {
    const state = session.state();
    setSelection(state, null);
    state.mode = null;
  }

  function removeHere(session, { kind, key }) {
    const { ctx } = session;
    const record = findRecord(session.scene(), kind, key);
    if (!record) return;
    const commit = () => {
      const live = current();
      live.commit(`${KINDS[kind].label} törlése`, (scene) => removeElement(scene, kind, key));
      forget(live);
      live.drawAll();
    };
    const holdsSurrender = kind === 'guard' && (session.scene().encounters ?? []).some((e) => [e.surrender_rule?.remaining_fighter, e.surrender_rule?.when_ally_incapacitated].includes(key));
    if (!holdsSurrender) {
      commit();
      return;
    }
    confirmDialog(ctx, { title: 'Őr törlése', lines: ['Az őr egy megadási szabályban is szerepel. Törlés után azt ki kell javítanod.'], confirm: 'Törlés mégis', onConfirm: commit });
  }

  async function remove(target) {
    const session = current();
    const { kind, key } = target;
    const spec = KINDS[kind];
    const record = findRecord(session.scene(), kind, key);
    if (!record) return;
    if (!spec.tools.delete || kind === 'guard') {
      removeHere(session, target);
      return;
    }
    await guarded(session.ctx, async () => {
      const { store } = session.ctx;
      await store.flush();
      const { refs } = await store.refs(spec.refKind, elementId(session, key));
      const usages = refs.filter((ref) => ref.role !== 'define');
      if (!usages.length) {
        removeHere(current(), target);
        return;
      }
      usagesDialog(session.ctx, {
        name: session.title(kind, key, record),
        usages,
        onConfirm: async () => {
          await store.run('delete', { scope: session.scope, kind: spec.refKind, id: elementId(session, key), confirm: true });
          forget(current());
          current().drawAll();
        }
      });
    });
  }

  function placeCopy(scene, kind, record, key) {
    if (!cellsOf(kind, record).length) return addElement(scene, kind, record, key);
    for (const [dx, dy] of OFFSETS) {
      const moved = structuredClone(record);
      const shift = (cell) => [cell[0] + dx, cell[1] + dy];
      if (moved.pos) moved.pos = shift(moved.pos);
      if (moved.x !== undefined) [moved.x, moved.y] = shift([moved.x, moved.y]);
      if (moved.cells) moved.cells = moved.cells.map(shift);
      for (const slot of [...(moved.slots ?? []), ...(moved.join_slots ?? [])]) [slot.x, slot.y] = shift([slot.x, slot.y]);
      if (cellsOf(kind, moved).every((cell) => !placeProblem(scene, kind, ...cell))) return addElement(scene, kind, moved, key);
    }
    throw new Error('Nincs szabad hely a másolatnak a közelben.');
  }

  function duplicate(target) {
    const session = current();
    const { kind, key } = target;
    const spec = KINDS[kind];
    if (!canDuplicate(kind)) return null;
    return guarded(session.ctx, async () => {
      if (spec.tools.duplicate) {
        const next = freshId(session.scene(), key.replace(/_\d+$/, ''));
        await session.ctx.store.run('duplicate', { scope: session.scope, kind: spec.refKind, id: elementId(session, key), new_id: next });
        current().select({ kind, key: next }, { centre: true });
        return;
      }
      let added = null;
      session.commit(`${spec.label} másolása`, (scene) => {
        const copy = cloneElement(scene, kind, key);
        added = placeCopy(scene, kind, copy.record, copy.key);
      });
      if (added !== null) session.select({ kind, key: added }, { centre: true });
    });
  }

  function rename(target) {
    const session = current();
    const { kind, key } = target;
    const spec = KINDS[kind];
    if (!canRename(kind)) return;
    idDialog(session.ctx, {
      title: `${spec.label} átnevezése`,
      label: kind === 'entry_point' ? 'Új név' : 'Új azonosító',
      value: key,
      submit: 'Átnevezés',
      onSubmit: async (next) => {
        if (!next || next === key) return;
        if (spec.tools.rename) {
          await session.ctx.store.run('rename', { scope: session.scope, kind: spec.refKind, old: elementId(session, key), new: next });
        } else {
          if (!/^[a-z0-9][a-z0-9_-]*$/.test(next)) throw new Error('Az azonosító kisbetűből, számból, kötőjelből és aláhúzásból állhat.');
          if (findRecord(current().scene(), kind, next)) throw new Error(`Már van ilyen azonosító: ${next}.`);
          current().commit(`${spec.label} átnevezése`, (scene) => {
            findRecord(scene, kind, key).id = next;
          });
        }
        const live = current();
        setSelection(live.state(), { kind, key: next });
        live.drawAll();
      }
    });
  }

  function move(target, dx, dy, slot, from) {
    const session = current();
    const spec = KINDS[target.kind];
    if (spec.shape === 'none') return;
    let at = slot;
    if (slot !== null && slot !== undefined && from) {
      const record = findRecord(session.scene(), target.kind, target.key);
      const cells = record ? cellsOf(target.kind, record) : [];
      at = resolveMovedIndex(cells, slot, from);
      if (at === null) {
        session.ctx.toast('Ez a pont közben megváltozott, a mozgatás elmaradt.', 'err');
        return;
      }
    }
    let moved = false;
    session.commit(`${spec.label} mozgatása`, (scene) => {
      moved = moveElement(scene, target.kind, target.key, dx, dy, at);
    });
    if (moved) session.drawInspector();
    else session.ctx.toast('Oda nem mozgatható.', 'err');
  }

  return { remove, duplicate, rename, move };
}
