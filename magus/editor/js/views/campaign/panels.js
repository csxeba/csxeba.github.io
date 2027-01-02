import { el, button, makeField } from '../../dom.js';
import { fieldControl } from '../../forms/field-form.js';
import { focusKeyed } from '../../forms/common.js';
import { createImageCropWidget } from '../../image-crop-widget.js';
import { defaultFileBase, imageNames } from '../../forms/image-field.js';
import { tutorialHook } from '../../tutorial-hook.js';
import { choice, confirmSheet, createWriter, nameSheet, readonly } from '../graph/forms.js';
import { follow } from '../story/jump.js';
import { list, removeById } from '../../scopes.js';
import { LOCATION_TEXT_FIELDS, MANIFEST_FIELDS, SETTING_FIELDS } from './fields.js';
import { campaignId, chain, clampPosition, dependents, missionFolders, positionOf, removalProblems, unplaced } from './model.js';

const locationById = (campaign, id) => list(campaign?.locations).find((l) => l.id === id);

export function locationPanel(env) {
  const { ctx, writer, scope, selected, redraw, select } = env;
  const { store } = ctx;
  const campaign = writer.doc();
  const location = locationById(campaign, selected);
  const body = el('div', { className: 'graph-panel', 'data-key': `location:${selected}` });
  if (!location) {
    body.append(el('p', { className: 'view-placeholder' }, 'Kattints egy helyszínre a térképen, vagy vegyél fel egy küldetést.'));
    return body;
  }
  const at = (root) => locationById(root, selected);
  const folders = missionFolders(store.docs(), scope);
  const missionScope = `${scope}/${location.mission}`;

  const head = el('div', { className: 'row-inline graph-actions' });
  const open = button('Megnyitás →', () => ctx.navigate('graph', null, missionScope), 'btn btn-sm btn-primary');
  open.disabled = !folders.includes(location.mission);
  head.append(open, button('Átnevezés', () => nameSheet(ctx, {
    title: 'Helyszín azonosítója', label: 'Új azonosító', value: location.id,
    onSubmit: async (next) => {
      await store.run('rename', { scope, kind: 'location', old: selected, new: next });
      select(next);
    }
  }), 'btn btn-sm'));
  body.append(head, readonly('Azonosító', location.id));
  body.append(writer.form(LOCATION_TEXT_FIELDS, {
    target: at,
    label: 'Helyszín módosítása',
    ignore: ['id', 'pos', 'mission', 'when'],
    after: (name) => name === 'name' && env.redrawMap()
  }));

  const own = [location.mission, ...unplaced(store.docs(), scope)];
  const mission = choice('Küldetés', own.map((folder) => ({ id: folder, label: store.doc(`${scope}/${folder}/mission.json`)?.title ?? folder })), location.mission, (next) => {
    const wasFinal = writer.doc().final_mission === location.mission;
    writer.change('Helyszín küldetése', (root) => {
      at(root).mission = next;
      if (wasFinal) root.final_mission = next;
    });
    env.redrawMap();
    redraw();
    focusKeyed(env.host, ['mission', 'value']);
  });
  const missionRow = el('div', { 'data-key': 'mission' });
  missionRow.append(makeField('Küldetés', mission));
  body.append(missionRow);

  const pos = el('div', { className: 'campaign-pos', 'data-key': 'pos' });
  const placed = positionOf(location.pos);
  ['X', 'Y'].forEach((axis, i) => {
    const input = el('input', { type: 'number', min: 0, max: 100, step: 'any', 'data-key': axis });
    input.value = String(placed[i]);
    input.addEventListener('change', () => {
      const value = Number(input.value);
      if (!Number.isFinite(value) || input.value === '') return;
      writer.change('Helyszín áthelyezése', (root) => {
        const next = [...positionOf(at(root).pos)];
        next[i] = value;
        at(root).pos = clampPosition(...next);
      });
      input.value = String(positionOf(at(writer.doc()).pos)[i]);
      env.redrawMap();
    });
    pos.append(makeField(`${axis} (0–100)`, input));
  });
  body.append(pos);

  const when = fieldControl({ name: 'when', type: 'condition', label: 'Mikor nyílik meg', required: false, world: true }, location.when ?? undefined, {
    ctx,
    onChange: (next) => {
      writer.edit('condition', 'Nyitási feltétel', at(writer.doc())?.when ?? undefined, next, (root) => {
        at(root).when = next ?? null;
      });
      env.redrawMap();
    }
  });
  const whenBox = el('div', { 'data-key': 'when' });
  whenBox.append(el('p', { className: 'f-section-title' }, 'Mikor nyílik meg'), when);
  body.append(whenBox);

  const actions = el('div', { className: 'row-inline graph-actions' });
  actions.append(
    button('Levétel a térképről', () => removeLocation(env, location), 'btn btn-sm'),
    button('Küldetés törlése', () => deleteMission(env, location), 'btn btn-sm btn-danger')
  );
  body.append(actions);
  return body;
}

function blockedBy(ctx, location, campaign) {
  const problems = removalProblems(campaign, location);
  if (problems.length) ctx.toast(problems.join(' '), 'err');
  return problems.length > 0;
}

function removeLocation(env, location) {
  const { ctx, writer, scope, select } = env;
  const campaign = writer.doc();
  if (blockedBy(ctx, location, campaign)) return;
  const waiting = dependents(campaign, location);
  confirmSheet(ctx, {
    title: `„${location.name}” levétele`,
    lines: [
      'A küldetés mappája megmarad, később újra felteheted a térképre.',
      ...(waiting.length ? ['Ezek a helyszínek a teljesítésére várnak, ezért soha nem nyílnak meg:'] : [])
    ],
    usages: waiting.map((l) => ({ label: l.name, doc: writer.docId, path: ['locations', `#${l.id}`, 'when'] })),
    confirmLabel: 'Levétel',
    onConfirm: async () => {
      const fresh = locationById(writer.doc(), location.id);
      if (!fresh) {
        ctx.toast('Ezt közben más már törölte.', 'err');
        return;
      }
      if (blockedBy(ctx, fresh, writer.doc())) return;
      writer.change('Helyszín levétele', (root) => {
        removeById(list(root.locations), fresh.id);
      });
      select(list(writer.doc().locations)[0]?.id ?? null);
    }
  });
}

function deleteMission(env, location) {
  const { ctx, writer, scope, select } = env;
  if (blockedBy(ctx, location, writer.doc())) return;
  const id = `${scope}/${location.mission}`;
  const run = (confirm) => ctx.store.run('delete', { scope, kind: 'mission', id, ...(confirm ? { confirm: true } : {}) });
  const after = () => select(list(writer.doc().locations)[0]?.id ?? null);
  confirmSheet(ctx, {
    title: `„${location.name}” küldetés törlése`,
    lines: ['A küldetés teljes mappája törlődik (visszavonható).'],
    onConfirm: async () => {
      if (!store.doc(`${scope}/${location.mission}/mission.json`)) {
        ctx.toast('Ezt közben más már törölte.', 'err');
        return;
      }
      const result = await run(false);
      if (result.deleted) {
        after();
        return;
      }
      confirmSheet(ctx, {
        title: 'Hivatkozások a küldetésre',
        lines: ['Ezek is megszűnnek vagy javításra szorulnak. Biztosan törlöd?'],
        usages: result.usages,
        onConfirm: async () => {
          await run(true);
          after();
        }
      });
    }
  });
}

export function settingsPanel(env) {
  const { ctx, writer, scope, redraw } = env;
  const { store } = ctx;
  const campaign = writer.doc();
  const body = el('div', { className: 'graph-panel', 'data-key': 'settings' });
  body.append(readonly('Azonosító (a mappa neve)', campaign.id));
  body.append(writer.form(SETTING_FIELDS, {
    target: (root) => root,
    label: 'Kampány adatai',
    ignore: ['id', 'map', 'locations', 'final_mission']
  }));
  const manifestDoc = `${scope}/manifest.json`;
  if (store.doc(manifestDoc)) {
    const manifestWriter = createWriter(ctx, manifestDoc);
    body.append(el('p', { className: 'f-section-title' }, 'Manifest'));
    body.append(manifestWriter.form(MANIFEST_FIELDS, {
      target: (root) => root,
      label: 'Kampány manifest'
    }));
  } else {
    body.append(el('p', { className: 'f-note' }, 'A kampány manifest.json fájlja hiányzik.'));
  }

  const themes = (store.reference.enums?.theme ?? []).map((o) => ({ id: o.value, label: o.label }));
  const theme = choice('Térkép stílusa', themes, campaign.map?.theme, (next) => {
    writer.change('Térkép stílusa', (root) => {
      root.map = { ...root.map, theme: next };
    });
    env.redrawMap();
  }, { key: 'theme', ids: false });
  const themeRow = el('div', { 'data-key': 'theme' });
  themeRow.append(makeField('Térkép stílusa', theme));
  body.append(themeRow);

  const backgroundRow = el('div', { 'data-key': 'background' });
  const backgroundControl = createImageCropWidget({
    kind: 'map',
    value: campaign.map?.background ?? '',
    ctx,
    id: 'campaign-map-background',
    fileBase: defaultFileBase(ctx, 'map'),
    names: imageNames(ctx, 'map'),
    onChange: (next) => {
      writer.change('Térkép háttérképe', (root) => {
        const map = { ...root.map };
        if (next) map.background = next;
        else delete map.background;
        root.map = map;
      });
      env.redrawMap();
    }
  });
  backgroundRow.append(makeField('Térkép háttérképe (opcionális)', backgroundControl));
  body.append(backgroundRow);

  const locations = list(campaign.locations);
  const finals = locations.map((l) => ({ id: l.mission, label: l.name }));
  const final = choice('Záró küldetés', finals, campaign.final_mission, (next) => {
    writer.change('Záró küldetés', (root) => {
      root.final_mission = next;
    });
    env.redrawMap();
  }, { key: 'final', ids: false });
  const finalRow = el('div', { 'data-key': 'final_mission' });
  finalRow.append(makeField('Záró küldetés', final));
  body.append(finalRow);

  const others = chain(store.docs(), scope);
  if (others.length > 1) {
    const line = el('div', { className: 'campaign-chain' });
    others.forEach((entry, i) => {
      if (i) line.append(el('span', { 'aria-hidden': 'true' }, '→'));
      if (entry.scope === scope) line.append(el('strong', {}, entry.title));
      else line.append(button(entry.title, () => ctx.navigate('campaign', null, entry.scope), 'btn btn-sm btn-ghost'));
    });
    body.append(el('p', { className: 'f-section-title' }, 'Kampánylánc'), line);
  }

  const exportRow = el('div', { className: 'row-inline graph-actions' });
  const exportButton = button('Exportálás (.maguspack)', async () => {
    if (ctx.browser) {
      ctx.openExport?.({ campaigns: [campaignId(scope)] });
      return;
    }
    try {
      const response = await fetch(`/api/export?scope=${encodeURIComponent(scope)}`, { cache: 'no-store' });
      if (!response.ok) {
        let detail = `Az export nem sikerült (${response.status}).`;
        try {
          const data = await response.json();
          if (data && typeof data.error === 'string') detail = data.error;
        } catch {}
        ctx.toast(detail, 'err');
        return;
      }
      const blob = await response.blob();
      const disposition = response.headers.get('Content-Disposition') ?? '';
      const match = /filename="([^"]+)"/.exec(disposition);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = match ? match[1] : `${campaign.id}.maguspack`;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(link.href);
      tutorialHook.notify('exported', { scope });
    } catch (error) {
      ctx.toast(error instanceof Error ? error.message : 'Az export nem sikerült.', 'err');
    }
  }, 'btn btn-sm btn-brass');
  exportButton.dataset.key = 'export-package';
  exportRow.append(exportButton);
  body.append(exportRow);

  body.append(el('p', { className: 'f-section-title' }, 'Toborzás küldetésenként'));
  const recruits = el('ul', { className: 'usage-list' });
  for (const location of locations) {
    const doc = `${scope}/${location.mission}/mission.json`;
    const known = [...(store.doc('characters/heroes.json') ?? []), ...(store.doc(`${scope}/${location.mission}/fighters.json`) ?? [])];
    const names = (store.doc(doc)?.campaign?.recruits ?? []).filter((r) => r.hero).map((r) => known.find((f) => f.id === r.hero)?.name ?? r.hero);
    const item = el('li', {});
    item.append(button(`${location.name}: ${names.length ? names.join(', ') : 'nincs'}`, () => follow(ctx, { doc, path: ['campaign', 'recruits'] }), 'btn btn-sm btn-ghost usage-link'));
    recruits.append(item);
  }
  body.append(recruits);
  return body;
}
