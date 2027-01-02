import { el, button, makeField } from './dom.js';
import { issueTarget, slugify } from './scopes.js';
import {
  ASSET_LICENSES,
  declarationProblems,
  exportLimits,
  formatBytes,
  validateAssetUpload
} from './asset-rules.js';
import { compatibilityState, importedProject, uniqueId } from './projects-model.js';
import { previewKey } from '../../src/community-pack-store.js';
import { publishPack } from './hub-publish.js';
import { helpButton } from './help-content.js';
import { tutorialHook } from './tutorial-hook.js';

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

export function bytesToBase64(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let binary = '';
  const step = 0x8000;
  for (let index = 0; index < bytes.length; index += step) {
    binary += String.fromCharCode(...bytes.subarray(index, index + step));
  }
  return btoa(binary);
}

export function base64ToBytes(encoded) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(encoded, 'base64'));
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function downloadBlob(blob, filename) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}

export function campaignSlugOf(scope) {
  if (typeof scope !== 'string' || !scope.startsWith('campaigns/')) return null;
  const parts = scope.split('/');
  return parts[1] ?? null;
}

export function campaignCandidates(docs) {
  return Object.entries(docs ?? {})
    .filter(([id]) => id.startsWith('campaigns/') && id.endsWith('/campaign.json'))
    .map(([id, doc]) => {
      const len = 'campaigns/'.length;
      const slug = id.slice(len, -'/campaign.json'.length);
      return {
        id: slug,
        scope: `campaigns/${slug}`,
        title: doc?.title || slug,
        order: typeof doc?.order === 'number' ? doc.order : 0
      };
    })
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, 'hu'));
}

export function moveCampaign(list, index, delta) {
  const next = [...list];
  const target = index + delta;
  if (index < 0 || index >= next.length || target < 0 || target >= next.length) return next;
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return next;
}

function pickText(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim() !== '') return value.trim();
  }
  return '';
}

export function assetsForCampaigns(assets, slugs, rows = null) {
  const wanted = new Set(slugs);
  return (assets ?? [])
    .filter((asset) => asset.campaign !== undefined && wanted.has(asset.campaign))
    .map((asset) => {
      const key = assetKey(asset);
      const row = rows?.[key] ?? {};
      let license = pickText(row.license, asset.license, 'CC-BY-SA-4.0');
      if (!ASSET_LICENSES.includes(license)) license = 'CC-BY-SA-4.0';
      return {
        campaign: asset.campaign,
        path: asset.path,
        bytes: asset.data,
        license,
        source: pickText(row.source, asset.source, 'Saját feltöltés'),
        author: pickText(row.author, asset.author, 'Szerző')
      };
    });
}

export function assetKey(asset) {
  return `${asset.campaign ?? ''}/${asset.path}`;
}

export function estimatePackageBytes(docs, assets, slugs) {
  const prefix = (slug) => `campaigns/${slug}/`;
  let total = 0;
  for (const [id, doc] of Object.entries(docs ?? {})) {
    if (!slugs.some((slug) => id.startsWith(prefix(slug)))) continue;
    total += new TextEncoder().encode(typeof doc === 'string' ? doc : JSON.stringify(doc)).length;
  }
  for (const asset of assets ?? []) {
    if (slugs.includes(asset.campaign)) total += Number(asset.bytes) || 0;
  }
  return total;
}

export function buildExportBody({
  campaigns,
  pack = null,
  assets = [],
  project = null
}) {
  const slugs = [...campaigns];
  if (slugs.length === 0) throw new Error('Legalább egy kampányt válassz az exporthoz.');
  if (pack !== null && slugs.length < 2) throw new Error('Kampánycsomaghoz legalább két kampány kell.');
  const body = { campaigns: slugs, assets };
  if (pack !== null) {
    const id = pack.id || 'kampanycsomag';
    const title = String(pack.title ?? '').trim();
    const version = String(pack.version ?? '').trim();
    const author = String(pack.author ?? '').trim();
    const license = String(pack.license ?? '').trim();
    if (title === '') throw new Error('Add meg a csomag címét.');
    if (!SEMVER.test(version)) throw new Error('A verzió három számból álljon, például 1.0.0.');
    if (author === '') throw new Error('Add meg a szerzőt.');
    if (license === '') throw new Error('Válassz licencet.');
    body.pack = {
      id,
      title,
      version,
      author,
      description: String(pack.description ?? '').trim(),
      license,
      category: 'community',
      packType: 'campaign_pack'
    };
  }
  return body;
}

export function manifestChanges(docs, slugs, meta = null) {
  const changes = [];
  for (const slug of slugs) {
    const id = `campaigns/${slug}/manifest.json`;
    const manifest = docs?.[id];
    if (!manifest || typeof manifest !== 'object') continue;
    const wanted = { title: docs[`campaigns/${slug}/campaign.json`]?.title };
    if (meta !== null && slugs.length === 1) {
      if (!SEMVER.test(meta.version)) throw new Error('A verzió három számból álljon, például 1.0.0.');
      if (meta.author === '') throw new Error('Add meg a szerzőt.');
      Object.assign(wanted, {
        version: meta.version,
        author: meta.author,
        license: meta.license,
        description: meta.description || undefined
      });
    }
    const values = Object.fromEntries(
      Object.entries(wanted).filter(([key, value]) => typeof value === 'string' && value !== '' && value !== manifest[key])
    );
    if (Object.keys(values).length > 0) changes.push({ id, values });
  }
  return changes;
}

export async function createProjectFromPackage({ transport, projectStore, encoded, now = Date.now() }) {
  const existing = await projectStore.listProjects();
  const imported = await transport.importPackage(encoded);
  const manifest = imported.manifest ?? {};
  const project = importedProject(existing, manifest, imported.compatibility, now);
  const files = imported.files ?? {};
  const credits = new Map();
  for (const [docId, content] of Object.entries(files)) {
    if (!docId.startsWith('campaigns/') || !docId.endsWith('/manifest.json')) continue;
    const slug = docId.split('/')[1];
    let parsed = content;
    if (typeof content === 'string') {
      try {
        parsed = JSON.parse(content);
      } catch {
        parsed = {};
      }
    }
    for (const credit of parsed?.credits ?? []) {
      if (typeof credit?.file !== 'string') continue;
      credits.set(`${slug}/${credit.file}`, credit);
    }
  }
  const assets = (imported.assets ?? []).map((item) => {
    const credit = credits.get(`${item.campaign}/${item.path}`) ?? {};
    const decoded = base64ToBytes(item.bytes);
    return {
      campaign: item.campaign,
      path: item.path,
      mime: item.mime,
      bytes: decoded.length,
      data: item.bytes,
      license: credit.license ?? '',
      source: credit.source ?? '',
      author: credit.author ?? '',
      declared: Boolean(credit.license)
    };
  });
  await projectStore.applyProjectImport(project, files, assets);
  return {
    project,
    manifest,
    compatibility: imported.compatibility,
    assets,
    files
  };
}

export async function importPackageFile(ctx, file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const encoded = bytesToBase64(bytes);
  const result = await createProjectFromPackage({
    transport: ctx.transport,
    projectStore: ctx.projectStore,
    encoded
  });
  if (typeof ctx.onImported === 'function') {
    await ctx.onImported(result);
  } else {
    await ctx.openProject?.(result.project.id, result.project);
    showCompatibility(ctx, result);
  }
  return result;
}

export function pickPackageFile(ctx) {
  const input = el('input', { type: 'file', accept: '.maguspack,.zip,application/zip' });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      await importPackageFile(ctx, file);
    } catch (error) {
      ctx.toast(error instanceof Error ? error.message : 'Az import nem sikerült.', 'err');
    }
  });
  input.click();
}

export function showCompatibility(ctx, result) {
  const state = compatibilityState(result.compatibility);
  const body = el('div', { className: 'pack-dialog' });
  const badge = el('p', { className: `compat-badge is-${state.tone}`, 'data-compatibility': result.compatibility?.status ?? 'ok' }, state.label);
  body.append(badge);
  if (state.message) body.append(el('p', {}, state.message));
  body.append(el('p', { className: 'f-note' }, `Projekt: ${result.project.title}`));
  body.append(button('Rendben', () => handle.close(), 'btn btn-brass'));
  const handle = ctx.sheet({ title: 'Importálás kész', body });
  ctx.toast(`Importálva: ${result.project.title} (${state.label})`, state.tone === 'ok' ? 'ok' : 'info');
}

export async function collectAssets(projectStore, projectId) {
  if (typeof projectStore?.listAssets !== 'function') return [];
  return projectStore.listAssets(projectId);
}

export async function exportProject({
  transport,
  projectStore,
  projectId,
  campaigns,
  pack = null,
  rows = null,
  requireDeclaration = true
}) {
  const stored = await collectAssets(projectStore, projectId);
  const selected = stored.filter((asset) => campaigns.includes(asset.campaign));
  if (requireDeclaration && selected.length > 0) {
    const problems = declarationProblems(selected.map((asset) => ({ ...asset, key: assetKey(asset) })), rows ?? {});
    if (problems.length > 0) throw new Error(problems[0]);
  }
  const assets = assetsForCampaigns(stored, campaigns, rows);
  const body = buildExportBody({ campaigns, pack, assets });
  return transport.exportPackage(body);
}

function errorList(body, ctx, close) {
  const list = el('ul', { className: 'pack-error-list' });
  for (const item of body?.errors ?? []) {
    const target = issueTarget(item, ctx.store.docs());
    const line = el('li');
    if (target) {
      const link = button(item.message ?? 'Hibás hely', () => {
        close();
        ctx.navigate(target.view, target.selection, target.scope);
      }, 'pack-error-link');
      link.dataset.doc = item.doc ?? '';
      line.append(link);
    } else {
      line.append(el('span', {}, item.message ?? 'Hiba'));
    }
    list.append(line);
  }
  return list;
}

export function openDeclarationDialog(ctx, { assets, rows, onConfirm }) {
  const state = {};
  for (const asset of assets) {
    const key = assetKey(asset);
    const previous = rows?.[key] ?? {};
    state[key] = {
      license: previous.license ?? asset.license ?? 'CC-BY-SA-4.0',
      source: previous.source ?? asset.source ?? '',
      author: previous.author ?? asset.author ?? ctx.project?.manifest?.author ?? '',
      checked: previous.checked === true
    };
  }
  const body = el('div', { className: 'pack-dialog' });
  const declarationNote = el('div', { className: 'f-label-row' });
  declarationNote.append(
    el(
      'p',
      { className: 'f-note' },
      'Az export előtt nyilatkozz minden saját assetről. SVG és programkód nem használható.'
    ),
    helpButton('asset-license')
  );
  body.append(declarationNote);
  const list = el('div', { className: 'asset-declaration-list' });
  const error = el('p', { className: 'form-error', role: 'alert' });
  for (const asset of assets) {
    const key = assetKey(asset);
    const card = el('fieldset', { className: 'asset-declaration', 'data-asset': key });
    card.append(el('legend', {}, `${asset.campaign ?? ''} · ${asset.path}`));
    const source = el('input', { type: 'text', value: state[key].source });
    const author = el('input', { type: 'text', value: state[key].author });
    source.addEventListener('input', () => {
      state[key].source = source.value;
    });
    author.addEventListener('input', () => {
      state[key].author = author.value;
    });
    const license = el('select');
    for (const value of ASSET_LICENSES) license.append(el('option', { value }, value));
    license.value = state[key].license;
    license.addEventListener('change', () => {
      state[key].license = license.value;
    });
    const check = el('input', { type: 'checkbox', id: `declare-${slugify(key)}` });
    check.checked = state[key].checked;
    check.addEventListener('change', () => {
      state[key].checked = check.checked;
    });
    const checkLabel = el('label', { className: 'asset-declaration-check', for: check.id });
    checkLabel.append(
      check,
      el('span', {}, 'Nyilatkozom, hogy a kép jogszerűen felhasználható és a megadott licenc alatt terjeszthető.')
    );
    card.append(makeField('Forrás', source), makeField('Szerző', author), makeField('Licenc', license), checkLabel);
    list.append(card);
  }
  const submit = el('button', { type: 'button', className: 'btn btn-brass' }, 'Exportálás');
  let handle = null;
  submit.addEventListener('click', async () => {
    error.textContent = '';
    const problems = declarationProblems(assets.map((asset) => ({ ...asset, key: assetKey(asset) })), state);
    if (problems.length > 0) {
      error.textContent = problems[0];
      return;
    }
    const copy = Object.fromEntries(Object.entries(state).map(([key, value]) => [key, { ...value }]));
    try {
      await onConfirm(copy);
      handle?.close();
    } catch (failure) {
      error.textContent = failure instanceof Error ? failure.message : 'Az export nem sikerült.';
    }
  });
  const actions = el('div', { className: 'row-inline' });
  actions.append(button('Mégse', () => handle?.close(), 'btn btn-sm'), submit);
  body.append(list, error, actions);
  handle = ctx.sheet({ title: 'Saját assetek jogi nyilatkozata', body });
  return handle;
}

export function exportDialogModel(ctx, options = {}) {
  const docs = ctx.store.docs();
  const candidates = campaignCandidates(docs);
  const current = campaignSlugOf(ctx.store.state.scope);
  const selected = options.campaigns?.filter((id) => candidates.some((item) => item.id === id))
    ?? (current && candidates.some((item) => item.id === current) ? [current] : candidates.map((item) => item.id));
  const manifest = docs['campaigns/' + (selected[0] ?? '') + '/manifest.json'] ?? {};
  return { candidates, selected, manifest };
}

export function openExportDialog(ctx, options = {}) {
  const model = exportDialogModel(ctx, options);
  let selected = [...model.selected];
  const body = el('div', { className: 'pack-dialog export-dialog' });
  const chosenList = el('div', { className: 'export-order' });
  const candidateList = el('div', { className: 'export-candidates' });
  const error = el('p', { className: 'form-error', role: 'alert' });
  const sizeLine = el('p', { className: 'f-note export-size' });
  const version = el('input', { type: 'text', value: model.manifest.version ?? '1.0.0' });
  const author = el('input', { type: 'text', value: model.manifest.author ?? ctx.project?.manifest?.author ?? 'Szerző' });
  const license = el('select');
  for (const value of ['CC-BY-SA-4.0', 'CC0-1.0']) license.append(el('option', { value }, value));
  license.value = model.manifest.license ?? 'CC-BY-SA-4.0';
  const description = el('textarea');
  description.value = model.manifest.description ?? model.manifest.title ?? '';
  const packTitle = el('input', { type: 'text', value: ctx.project?.title ?? 'Kampánycsomag' });
  const packField = makeField('Csomag címe', packTitle);
  if (ctx.readOnly) for (const field of [version, author, license, description]) field.disabled = true;
  let storedAssets = [];
  let resultView = el('div', { className: 'export-result' });
  let handle = null;
  let exported = null;

  const rebuild = () => {
    chosenList.replaceChildren();
    candidateList.replaceChildren();
    for (const candidate of model.candidates) {
      const label = el('label', { className: 'export-candidate' });
      const box = el('input', { type: 'checkbox' });
      box.checked = selected.includes(candidate.id);
      box.addEventListener('change', () => {
        if (box.checked) selected.push(candidate.id);
        else selected = selected.filter((id) => id !== candidate.id);
        rebuild();
      });
      label.append(box, el('span', {}, candidate.title));
      candidateList.append(label);
    }
    selected.forEach((id, index) => {
      const entry = model.candidates.find((item) => item.id === id);
      const row = el('div', { className: 'export-order-row' });
      row.append(el('span', { className: 'export-order-title' }, `${index + 1}. ${entry?.title ?? id}`));
      const tools = el('span', { className: 'f-tools' });
      const up = button('↑', () => {
        selected = moveCampaign(selected, index, -1);
        rebuild();
      }, 'btn btn-sm');
      up.title = 'Feljebb';
      up.setAttribute('aria-label', `${entry?.title ?? id} feljebb`);
      up.disabled = index === 0;
      const down = button('↓', () => {
        selected = moveCampaign(selected, index, 1);
        rebuild();
      }, 'btn btn-sm');
      down.title = 'Lejjebb';
      down.setAttribute('aria-label', `${entry?.title ?? id} lejjebb`);
      down.disabled = index === selected.length - 1;
      tools.append(up, down);
      row.append(tools);
      row.addEventListener('keydown', (event) => {
        if (!(event.altKey || event.ctrlKey || event.metaKey)) return;
        if (event.key === 'ArrowUp' && index > 0) {
          event.preventDefault();
          selected = moveCampaign(selected, index, -1);
          rebuild();
        } else if (event.key === 'ArrowDown' && index < selected.length - 1) {
          event.preventDefault();
          selected = moveCampaign(selected, index, 1);
          rebuild();
        }
      });
      chosenList.append(row);
    });
    packField.hidden = selected.length < 2;
    const assets = storedAssets.filter((asset) => selected.includes(asset.campaign));
    const estimate = estimatePackageBytes(ctx.store.docs(), assets, selected);
    const limits = exportLimits(selected.length);
    const assetMix = assets.length > 0 ? `Saját asset: ${assets.length} db. ` : '';
    sizeLine.textContent =
      `Becsült méret: ${formatBytes(estimate)} / legfeljebb ${formatBytes(limits.maxPackageBytes)}. ` +
      `${assetMix}Assetenként legfeljebb ${formatBytes(limits.maxAssetBytes)}, kampányonként legfeljebb ${limits.maxFilesPerCampaign} fájl.`;
  };

  const exportButton = el('button', { type: 'button', className: 'btn btn-brass' }, 'Exportálás');
  exportButton.disabled = true;
  const assetsReady = Promise.resolve(ctx.projectStore?.listAssets?.(ctx.projectId)).then((assets) => {
    storedAssets = assets ?? [];
    rebuild();
    exportButton.disabled = false;
  }).catch(() => {
    exportButton.disabled = false;
  });
  const showFailure = (failure, target, extra) => {
    target.textContent = failure instanceof Error ? failure.message : 'Az export nem sikerült.';
    const bodyErrors = failure?.body?.errors ?? [];
    if (bodyErrors.length > 0) {
      extra.append(errorList(failure.body, ctx, () => handle?.close()));
    }
  };

  const runExport = async (rows) => {
    error.textContent = '';
    resultView.replaceChildren();
    const isPack = selected.length > 1;
    const packId = isPack
      ? uniqueId([], slugify(packTitle.value) || 'kampanycsomag')
      : selected[0];
    const pack = isPack
      ? {
          id: packId,
          title: packTitle.value,
          version: version.value.trim(),
          author: author.value.trim(),
          license: license.value,
          description: description.value.trim()
        }
      : null;
    try {
      if (!ctx.readOnly) {
        const meta = {
          version: version.value.trim(),
          author: author.value.trim(),
          license: license.value,
          description: description.value.trim()
        };
        for (const change of manifestChanges(ctx.store.docs(), selected, meta)) {
          await ctx.store.mutate(change.id, 'Csomagadatok', (manifest) => Object.assign(manifest, change.values));
        }
      }
      if (typeof ctx.store?.flush === 'function' && !(await ctx.store.flush())) {
        throw new Error('Előbb mentsd el a függő módosításokat.');
      }
      const result = await exportProject({
        transport: ctx.transport,
        projectStore: ctx.projectStore,
        projectId: ctx.projectId,
        campaigns: selected,
        pack,
        rows,
        requireDeclaration: true
      });
      exported = result;
      const bytes = base64ToBytes(result.bytes);
      const blob = new Blob([bytes], { type: 'application/zip' });
      downloadBlob(blob, result.filename);
      tutorialHook.notify('exported', { campaigns: [...selected] });
      resultView.append(
        el('p', { className: 'export-success', role: 'status' }, `Elkészült: ${result.filename} (${formatBytes(bytes.length)}).`),
        ...(result.warnings ?? []).map((warning) => el('p', { className: 'f-note' }, warning))
      );
      if (ctx.staticConfig?.communityHubUrl) resultView.append(publishPanel(ctx, result, bytes, packId));
      return true;
    } catch (failure) {
      showFailure(failure, error, resultView);
      return false;
    }
  };

  const onExport = async () => {
    error.textContent = '';
    await assetsReady;
    const assets = storedAssets.filter((asset) => selected.includes(asset.campaign));
    if (assets.length > 0) {
      openDeclarationDialog(ctx, {
        assets,
        rows: null,
        onConfirm: async (rows) => {
          await runExport(rows);
        }
      });
      return;
    }
    await runExport(null);
  };

  exportButton.addEventListener('click', onExport);
  rebuild();
  const actions = el('div', { className: 'row-inline' });
  actions.append(button('Mégse', () => handle?.close(), 'btn btn-sm'), exportButton);
  const versionRow = el('div', { className: 'field-grid' });
  versionRow.append(makeField('Verzió', version), makeField('Szerző', author));
  const licenseRow = el('div', { className: 'field-grid' });
  licenseRow.append(makeField('Licenc', license));
  body.append(
    el('p', { className: 'f-section-title' }, 'Kampányok'),
    candidateList,
    el('p', { className: 'f-section-title' }, 'Sorrend'),
    chosenList,
    versionRow,
    licenseRow,
    packField,
    makeField('Leírás', description),
    sizeLine,
    error,
    resultView,
    actions
  );
  handle = ctx.sheet({ title: 'Exportálás (.maguspack)', body });
  return handle;
}

export function publishPanel(ctx, result, bytes, packId) {
  const box = el('div', { className: 'publish-panel' });
  box.append(el('p', { className: 'f-section-title' }, 'Közzététel a közösségi tárban'));
  const nick = el('input', { type: 'text', maxlength: '64', placeholder: 'Becenév' });
  const accept = el('input', { type: 'checkbox' });
  const licenseLabel = el('label', { className: 'asset-declaration-check' });
  licenseLabel.append(
    accept,
    el('span', {}, 'Nyilatkozom, hogy jogosult vagyok a csomag közzétételére.')
  );
  const status = el('p', { className: 'f-note', role: 'status' });
  const publish = button('Közzététel a közösségi tárban', async () => {
    status.textContent = '';
    try {
      const answer = await publishPack({
        hubUrl: ctx.staticConfig.communityHubUrl,
        bytes,
        filename: result.filename,
        nick: nick.value,
        acceptLicense: accept.checked,
        editToken: ctx.project?.hubEditTokens?.[packId] ?? null
      });
      if (answer.editToken) {
        ctx.project = {
          ...(ctx.project ?? {}),
          hubEditTokens: {
            ...(ctx.project?.hubEditTokens ?? {}),
            [packId]: answer.editToken
          }
        };
        await ctx.projectStore?.saveProject?.(ctx.project);
      }
      status.textContent = answer.message;
      status.dataset.status = answer.status;
      ctx.toast(answer.message, answer.status === 'published' ? 'ok' : 'info');
    } catch (failure) {
      status.textContent = failure instanceof Error ? failure.message : 'A közzététel nem sikerült.';
      status.dataset.status = 'error';
    }
  }, 'btn btn-sm btn-brass');
  box.append(makeField('Becenév', nick), licenseLabel, publish, status);
  return box;
}

export async function exportForPreview(ctx, { scope, start }) {
  const campaign = campaignSlugOf(scope);
  if (!campaign) throw new Error('A próbajátékhoz a küldetésnek kampányban kell lennie.');
  const stored = await collectAssets(ctx.projectStore, ctx.projectId);
  const assets = assetsForCampaigns(stored, [campaign]);
  const result = await ctx.transport.exportPackage({ campaigns: [campaign], assets });
  const record = {
    key: previewKey(ctx.projectId),
    projectId: ctx.projectId,
    package: result.bytes,
    filename: result.filename,
    start: { ...start, mission: scope.split('/').pop() },
    updatedAt: Date.now()
  };
  await ctx.packStore.put(record);
  return { ...result, record };
}

export function previewUrl(baseUrl, projectId, sceneId) {
  const url = new URL(baseUrl);
  url.searchParams.set('previewPack', projectId);
  url.searchParams.set('scene', sceneId);
  return url.toString();
}

export async function uploadAssetFile(ctx, { campaign, path, name, type, bytes, data }) {
  const extension = name.split('.').pop()?.toLowerCase() ?? 'png';
  const problem = validateAssetUpload({ name, type, bytes: bytes.length });
  if (problem) throw new Error(problem);
  return {
    campaign,
    path,
    mime: type || `image/${extension}`,
    bytes: bytes.length,
    data: data ?? bytesToBase64(bytes),
    license: 'CC-BY-SA-4.0',
    source: 'Saját feltöltés',
    author: ctx.project?.manifest?.author ?? 'Szerző',
    declared: false
  };
}
