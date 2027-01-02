import { el, button, makeField } from './dom.js';
import { exportForPreview, previewUrl } from './pack-actions.js';
import { tutorialHook } from './tutorial-hook.js';

const INTEGER = /^-?\d+$/;

export function sceneNode(mission, scene) {
  return (mission?.nodes ?? []).find((node) => node.type === 'scene' && node.scene_id === scene)?.id;
}

export function varText(value) {
  return value === null || value === undefined ? '' : String(value);
}

export function parseVar(text, initial) {
  const trimmed = text.trim();
  if (typeof initial === 'string') return trimmed;
  if (trimmed === '') return undefined;
  if (INTEGER.test(trimmed)) return Number(trimmed);
  if (trimmed === 'true' || trimmed === 'false') return trimmed === 'true';
  if (typeof initial === 'number' || typeof initial === 'boolean') {
    throw new Error(`Érvénytelen érték: ${trimmed}`);
  }
  return trimmed;
}

export function requestBody({ scope, node, options, form }) {
  if (form.party.length < 1 || form.party.length > options.max_party) {
    throw new Error(`Válassz 1–${options.max_party} hőst.`);
  }
  const seed = form.seed.trim();
  if (seed !== '' && !/^\d+$/.test(seed)) throw new Error('A seed csak nem negatív egész szám lehet.');
  const vars = {};
  for (const variable of options.vars) {
    const value = parseVar(form.vars[variable.id] ?? '', variable.value);
    if (value !== undefined) vars[variable.id] = value;
  }
  const body = { scope, node, party: [...form.party], flags: { ...form.flags }, vars };
  if (seed !== '') body.seed = Number(seed);
  return body;
}

export async function requestJson(fetchImpl, url, body) {
  let response;
  try {
    response = await fetchImpl(url, {
      method: body === undefined ? 'GET' : 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new Error('A szerkesztőszerver nem érhető el.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) throw new Error(data?.error ?? `HTTP ${response.status}`);
  return data;
}

export async function launch({ body, fetchImpl, openWindow }) {
  const tab = openWindow('about:blank');
  try {
    const { url } = await requestJson(fetchImpl, '/api/preview', body);
    if (tab) tab.location.href = url;
    tutorialHook.notify('preview-started', { scope: body.scope });
    return { url, opened: Boolean(tab) };
  } catch (error) {
    tab?.close();
    throw error;
  }
}

export function previewStart(body) {
  const start = {
    scope: body.scope,
    node: body.node,
    party: [...body.party],
    flags: { ...(body.flags ?? {}) },
    vars: { ...(body.vars ?? {}) }
  };
  if (Number.isInteger(body.seed)) start.seed = body.seed;
  return start;
}

export function previewBaseUrl(location) {
  return new URL('../index.html', location.href).toString();
}

export async function launchBrowser({ ctx, body, openWindow, location = globalThis.location }) {
  const tab = openWindow('about:blank');
  try {
    const result = await exportForPreview(ctx, {
      scope: body.scope,
      start: previewStart(body)
    });
    const url = previewUrl(previewBaseUrl(location), ctx.projectId, body.node);
    if (tab) tab.location.href = url;
    tutorialHook.notify('preview-started', { scope: body.scope });
    return { url, opened: Boolean(tab), filename: result.filename };
  } catch (error) {
    tab?.close();
    throw error;
  }
}

function checkbox(label, checked, key, needed = false) {
  const input = el('input', { type: 'checkbox', 'data-key': key });
  input.checked = checked;
  const row = el('label', { className: 'preview-check', 'data-key': `${key}:row` });
  row.append(input, el('span', {}, label));
  if (needed) row.append(el('small', { className: 'preview-needed' }, 'a jelenethez kell'));
  return { row, input };
}

function group(title) {
  const set = el('fieldset', { className: 'preview-group' });
  set.append(el('legend', {}, title));
  const list = el('div', { className: 'preview-list' });
  set.append(list);
  return { set, list };
}

function heroLabel(hero) {
  return [hero.name, hero.class, `${hero.level}. szint`].filter(Boolean).join(' · ');
}

function buildForm({ scope, node, options, launchImpl }) {
  const form = el('form', { className: 'new-form preview-form' });
  form.append(el('p', { className: 'preview-node' }, `Kezdés itt: ${options.node.title} (${options.node.id})`));

  const party = group(`Csapat (legfeljebb ${options.max_party} hős, az első a felderítő)`);
  const chosen = [...options.party];
  const heroBoxes = new Map();
  const syncParty = () => {
    for (const [id, input] of heroBoxes) input.disabled = !input.checked && chosen.length >= options.max_party;
  };
  const rank = (hero) => {
    const index = options.party.indexOf(hero.id);
    return index < 0 ? options.party.length : index;
  };
  for (const hero of [...options.heroes].sort((a, b) => rank(a) - rank(b))) {
    const { row, input } = checkbox(heroLabel(hero), chosen.includes(hero.id), `hero:${hero.id}`);
    input.addEventListener('change', () => {
      if (input.checked) chosen.push(hero.id);
      else chosen.splice(chosen.indexOf(hero.id), 1);
      syncParty();
    });
    heroBoxes.set(hero.id, input);
    party.list.append(row);
  }
  syncParty();

  const flags = group('Beállított jelzők');
  const flagBoxes = options.flags.map((flag) => {
    const { row, input } = checkbox(
      flag.id,
      flag.value === true,
      `flag:${flag.id}`,
      flag.needed === true
    );
    flags.list.append(row);
    return [flag.id, input];
  });
  const vars = group('Változók');
  const varInputs = options.vars.map((variable) => {
    const input = el('input', { type: 'text', 'data-key': `var:${variable.id}` });
    input.value = varText(variable.value);
    const field = makeField(variable.id, input);
    if (variable.needed === true) {
      field.append(el('small', { className: 'preview-needed' }, 'a jelenethez kell'));
    }
    vars.list.append(field);
    return [variable.id, input];
  });

  const seed = el('input', {
    type: 'text',
    inputmode: 'numeric',
    placeholder: 'véletlen',
    'data-key': 'seed'
  });
  const error = el('p', { className: 'form-error', role: 'alert' });
  const link = el('a', {
    target: '_blank',
    className: 'preview-link',
    'data-key': 'open-link'
  }, 'A próbajáték megnyitása');
  link.hidden = true;
  const submit = el('button', {
    type: 'submit',
    className: 'btn btn-brass',
    'data-key': 'submit'
  }, 'Indítás');

  form.append(party.set);
  if (flagBoxes.length) form.append(flags.set);
  if (varInputs.length) form.append(vars.set);
  form.append(makeField('Seed (nem kötelező)', seed), error, link, submit);

  return {
    form,
    onSubmit(done) {
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        error.textContent = '';
        link.hidden = true;
        submit.disabled = true;
        try {
          const body = requestBody({
            scope,
            node,
            options,
            form: {
              party: chosen,
              flags: Object.fromEntries(flagBoxes.map(([id, input]) => [id, input.checked])),
              vars: Object.fromEntries(varInputs.map(([id, input]) => [id, input.value])),
              seed: seed.value
            }
          });
          const result = await launchImpl({ body });
          if (result.opened) done();
          else {
            link.href = result.url;
            link.hidden = false;
            error.textContent = 'A böngésző letiltotta az új lapot, nyisd meg innen:';
          }
        } catch (failure) {
          error.textContent = failure.message;
        }
        submit.disabled = false;
      });
    }
  };
}

export async function openPreview(ctx, { scope, node, scene }, {
  fetchImpl = (...args) => globalThis.fetch(...args),
  openWindow = (url) => globalThis.open(url),
  location = globalThis.location
} = {}) {
  if (!(await ctx.store.flush())) {
    ctx.toast('Előbb menteni kell a függő módosításokat.', 'err');
    return;
  }
  const target = node ?? sceneNode(ctx.store.doc(`${scope}/mission.json`), scene);
  if (!target) {
    ctx.toast('Ehhez a jelenethez nincs csomópont a küldetésben.', 'err');
    return;
  }
  let options;
  try {
    options = ctx.browser && typeof ctx.transport?.previewOptions === 'function'
      ? await ctx.transport.previewOptions(scope, target)
      : await requestJson(fetchImpl, `/api/preview/options?${new URLSearchParams({ scope, node: target })}`);
  } catch (error) {
    ctx.toast(error.message, 'err');
    return;
  }
  const launchImpl = ctx.browser
    ? (args) => launchBrowser({ ctx, ...args, openWindow, location })
    : (args) => launch({ ...args, fetchImpl, openWindow });
  const view = buildForm({ scope, node: target, options, launchImpl });
  const handle = ctx.sheet({ title: 'Próbajáték innen', body: view.form });
  view.onSubmit(() => handle.close());
}
