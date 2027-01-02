import { el, button } from './dom.js';
import { missionDocs } from './scopes.js';

const STORAGE_PREFIX = 'magus-editor-tutorial:';
const PENDING_KEY = 'magus-editor-tutorial-pending';
const TEMPLATE_AUTHOR = 'Szerző';

export const TUTORIAL_STEP_IDS = ['campaign', 'hero', 'guard', 'dialogue', 'issues', 'preview', 'export'];

export const TUTORIAL_STEPS = [
  {
    id: 'campaign',
    title: 'A kampány adatai',
    task: (browser) => browser
      ? 'Az új projektben már van egy kampány. Nyisd meg a Kampány adatait, és írd át a címet, a leírást és a szerzőt.'
      : 'Az „Új…” gombbal hozz létre egy kampányt, majd a Kampány adatainál írd át a címet, a leírást és a szerzőt.',
    why: 'A játékosok ezek alapján választanak a kampányok közül. A lépés akkor teljesül, ha beírtad a szerzőt.'
  },
  {
    id: 'hero',
    title: 'Saját hős',
    task: () => 'A Karakterek nézetben készíts egy hőst: adj neki nevet, válassz kasztot, például tűzvarázslót vagy fejvadászt, és állítsd be a szintjét.',
    why: 'A saját hősöd a kampány része lesz, és a csomaggal együtt utazik. Ha vele is lehessen kezdeni, vedd fel a Kampány adatainál a választható kezdőhősök közé.'
  },
  {
    id: 'guard',
    title: 'Egy őr a szobában',
    task: () => 'A Pályák nézetben válaszd a palettán az Őr elemet, majd kattints egy szabad mezőre. Ha még nincs harcosod, előbb illessz be egyet a tárból.',
    why: 'Az őrt ki lehet kerülni, le lehet győzni, vagy szóba lehet elegyedni vele. Ettől lesz tétje a szobának.'
  },
  {
    id: 'dialogue',
    title: 'Párbeszéd választással',
    task: () => 'A Párbeszédek nézetben adj legalább két választ egy párbeszédhez, és az egyik válasz hatásai közé vedd fel a „Jelző beállítása” hatást.',
    why: 'A jelző megjegyzi, hogyan döntött a játékos, és erre a kampány bármelyik későbbi részében építhetsz.'
  },
  {
    id: 'issues',
    title: 'Hibák ellenőrzése',
    task: () => 'Nyisd meg a Hibák nézetet, és javítsd ki, amit ott találsz. Az „Ugrás” gomb a hibás részhez visz.',
    why: 'Ha egyetlen hiba sincs, a játék be tudja tölteni a kampányt. A figyelmeztetések nem akadályozzák, de érdemes elolvasni őket.'
  },
  {
    id: 'preview',
    title: 'Próbajáték',
    task: () => 'A Gráf nézetben jelölj ki egy jelenetet, majd kattints a „Próbajáték innen” gombra. A játék új lapon nyílik meg.',
    why: 'Játék közben derül ki, hogy tényleg úgy működik-e minden, ahogy kitaláltad.'
  },
  {
    id: 'export',
    title: 'Exportálás',
    task: (browser) => browser
      ? 'A Projekt menüben válaszd az „Exportálás (.maguspack)” pontot, töltsd ki az adatokat, és töltsd le a fájlt.'
      : 'A Kampány nézetben kattints az „Exportálás (.maguspack)” gombra, és töltsd le a fájlt.',
    why: 'Ezt az egy fájlt kell elküldened annak, aki játszani szeretne a kampányoddal. A játékban a közösségi kampányoknál tudja betölteni.'
  }
];

const DEFAULT_PROGRESS = Object.freeze({
  active: false,
  current: 0,
  previewStarted: false,
  exported: false,
  completed: false
});

function list(value) {
  return Array.isArray(value) ? value : [];
}

function campaignScopes(docs) {
  return Object.keys(docs ?? {})
    .filter((id) => id.startsWith('campaigns/') && id.endsWith('/campaign.json'))
    .map((id) => id.slice(0, -'/campaign.json'.length))
    .sort();
}

function missionScopes(docs, campaignScope = null) {
  const prefix = campaignScope ? `${campaignScope}/` : '';
  return Object.keys(docs ?? {})
    .filter((id) => id.endsWith('/mission.json') && id.startsWith(prefix))
    .map((id) => id.slice(0, -'/mission.json'.length))
    .sort();
}

export function pickCampaignScope(docs, preferredScope = null) {
  const scopes = campaignScopes(docs);
  if (!scopes.length) return null;
  if (typeof preferredScope === 'string') {
    const parts = preferredScope.split('/');
    const candidate = parts[0] === 'campaigns' && parts[1] ? `campaigns/${parts[1]}` : preferredScope;
    if (scopes.includes(candidate)) return candidate;
  }
  return scopes[0];
}

function firstMissionScope(docs, campaignScope) {
  return missionScopes(docs, campaignScope)[0] ?? missionScopes(docs)[0] ?? null;
}

function ownHeroIn(docs, campaignScope) {
  return list(docs?.[`${campaignScope}/characters/heroes.json`])
    .some((record) => typeof record?.id === 'string' && record.id);
}

export function hasAuthoredCampaign(docs, campaignScope = null) {
  const scopes = campaignScope ? [campaignScope] : campaignScopes(docs);
  return scopes.some((scope) => {
    const author = docs?.[`${scope}/manifest.json`]?.author;
    return typeof author === 'string' && author.trim() !== '' && author.trim() !== TEMPLATE_AUTHOR;
  });
}

export function hasCampaign(docs) {
  return campaignScopes(docs).length > 0;
}

export function hasOwnHero(docs, campaignScope = null) {
  const scopes = campaignScope ? [campaignScope] : campaignScopes(docs);
  return scopes.some((scope) => ownHeroIn(docs, scope));
}

export function hasGuard(docs, campaignScope = null) {
  const scopes = campaignScope ? [campaignScope] : campaignScopes(docs);
  const all = scopes.length ? scopes : [null];
  for (const campaign of all) {
    for (const scope of missionScopes(docs, campaign)) {
      const files = missionDocs(docs, scope);
      if (!files) continue;
      for (const docId of Object.values(files.scenes ?? {})) {
        if (list(docs?.[docId]?.guards).length > 0) return true;
      }
    }
  }
  return false;
}

function dialogueHasBranch(dialogue) {
  for (const node of Object.values(dialogue?.nodes ?? {})) {
    const choices = list(node?.choices);
    if (choices.length >= 2 && choices.some((choice) => typeof choice?.next === 'string')) return true;
  }
  return false;
}

function dialogueHasFlagEffect(dialogue) {
  for (const node of Object.values(dialogue?.nodes ?? {})) {
    for (const choice of list(node?.choices)) {
      for (const effect of list(choice?.effects)) {
        if (effect?.op === 'set_flag' && typeof effect?.name === 'string' && effect.name.trim() !== '') return true;
      }
    }
  }
  return false;
}

export function hasDialogueBranchWithFlag(docs, campaignScope = null) {
  const scopes = campaignScope ? [campaignScope] : campaignScopes(docs);
  const all = scopes.length ? scopes : [null];
  for (const campaign of all) {
    for (const scope of missionScopes(docs, campaign)) {
      const files = missionDocs(docs, scope);
      if (!files?.dialogues) continue;
      const dialogues = Object.values(docs?.[files.dialogues]?.dialogues ?? {});
      if (dialogues.some((dialogue) => dialogueHasBranch(dialogue) && dialogueHasFlagEffect(dialogue))) return true;
    }
  }
  return false;
}

export function hasNoErrors(state, campaignScope = null) {
  if (!state || state.loaded === false) return false;
  if (!state.scope || state.scope === 'characters') return false;
  if (campaignScope && state.scope !== campaignScope) return false;
  if (Object.keys(state.broken ?? {}).length > 0) return false;
  return !list(state.issues).some((issue) => issue?.severity === 'error');
}

export function evaluateTutorial(docs, state = {}, progress = {}) {
  const campaignScope = pickCampaignScope(docs, state?.scope);
  return {
    campaign: hasAuthoredCampaign(docs, campaignScope),
    hero: hasOwnHero(docs, campaignScope),
    guard: hasGuard(docs, campaignScope),
    dialogue: hasDialogueBranchWithFlag(docs, campaignScope),
    issues: hasNoErrors(state, campaignScope),
    preview: progress?.previewStarted === true,
    export: progress?.exported === true
  };
}

export function tutorialKey(projectId) {
  return `${STORAGE_PREFIX}${projectId ?? 'server'}`;
}

export function loadTutorialProgress(storage, projectId) {
  let parsed = null;
  try {
    const raw = storage?.getItem?.(tutorialKey(projectId));
    parsed = raw ? JSON.parse(raw) : null;
  } catch {
    parsed = null;
  }
  if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_PROGRESS };
  return {
    active: parsed.active === true,
    current: Number.isInteger(parsed.current) && parsed.current >= 0 ? parsed.current : 0,
    previewStarted: parsed.previewStarted === true,
    exported: parsed.exported === true,
    completed: parsed.completed === true
  };
}

export function saveTutorialProgress(storage, projectId, progress) {
  try {
    storage?.setItem?.(tutorialKey(projectId), JSON.stringify({ ...DEFAULT_PROGRESS, ...progress }));
  } catch {
    return;
  }
}

export function markTutorialPending(storage, projectId) {
  try {
    storage?.setItem?.(PENDING_KEY, String(projectId ?? 'server'));
  } catch {
    return;
  }
}

export function consumeTutorialPending(storage, projectId) {
  try {
    const wanted = String(projectId ?? 'server');
    if (storage?.getItem?.(PENDING_KEY) !== wanted) return false;
    storage.removeItem?.(PENDING_KEY);
    return true;
  } catch {
    return false;
  }
}

export function stepTarget(docs, state, stepId) {
  const campaignScope = pickCampaignScope(docs, state?.scope);
  const missionScope = firstMissionScope(docs, campaignScope);
  if (stepId === 'campaign') {
    if (!campaignScope) return null;
    return {
      scope: campaignScope,
      view: 'campaign',
      selection: { kind: 'settings', id: 'settings', doc: `${campaignScope}/campaign.json`, path: [] }
    };
  }
  if (stepId === 'hero') {
    return campaignScope
      ? { scope: campaignScope, view: 'characters', selection: null }
      : { scope: 'characters', view: 'characters', selection: null };
  }
  if (stepId === 'guard') {
    if (!missionScope) return null;
    return { scope: missionScope, view: 'map', selection: null };
  }
  if (stepId === 'dialogue') {
    if (!missionScope) return null;
    const files = missionDocs(docs, missionScope);
    const dialogues = docs?.[files?.dialogues]?.dialogues ?? {};
    const first = Object.keys(dialogues)[0] ?? null;
    return {
      scope: missionScope,
      view: 'dialogues',
      selection: first
        ? { kind: 'dialogue', id: first, doc: files.dialogues, path: ['dialogues', first] }
        : null
    };
  }
  if (stepId === 'issues') {
    const scope = campaignScope ?? state?.scope ?? null;
    return scope ? { scope, view: 'issues', selection: null } : null;
  }
  if (stepId === 'preview') {
    if (!missionScope) return null;
    const mission = docs?.[`${missionScope}/mission.json`];
    const nodes = list(mission?.nodes);
    const node = nodes.find((item) => item?.type === 'scene' && item.scene_id) ?? nodes.find((item) => item?.type !== 'briefing') ?? nodes[0];
    return {
      scope: missionScope,
      view: 'graph',
      selection: node
        ? { kind: 'node', id: node.id, doc: `${missionScope}/mission.json`, path: ['nodes', `#${node.id}`] }
        : null
    };
  }
  if (stepId === 'export') {
    if (!campaignScope) return null;
    return {
      scope: campaignScope,
      view: 'campaign',
      selection: { kind: 'settings', id: 'settings', doc: `${campaignScope}/campaign.json`, path: [] }
    };
  }
  return null;
}

function highlightSelector(stepId, docs) {
  if (stepId === 'campaign') return hasCampaign(docs) ? '[data-key="tab-settings"]' : '#btn-new';
  if (stepId === 'hero') return '[data-key="new-character"]';
  if (stepId === 'guard') return '[data-key="place:guard"]';
  if (stepId === 'dialogue') return '[data-key^="choice-"] [data-key="effects"]';
  if (stepId === 'issues') return '#btn-issues';
  if (stepId === 'preview') return '[data-key="preview-from-node"]';
  if (stepId === 'export') return '[data-key="export-package"]';
  return null;
}

function defaultStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function createTutorialGuide({ ctx, navigate, storage = defaultStorage(), doc = globalThis.document }) {
  const projectId = () => ctx.project?.id ?? ctx.projectId ?? 'server';
  let bar = null;
  let unsubscribe = null;
  let highlighted = null;
  let ensureTimer = null;

  function restoreHighlight() {
    if (!highlighted) return;
    const { node, previous } = highlighted;
    node.classList?.remove?.('is-tutorial-highlight');
    if (previous) node.setAttribute('aria-describedby', previous);
    else node.removeAttribute?.('aria-describedby');
    highlighted = null;
  }

  function applyHighlight(stepId, scroll = false) {
    restoreHighlight();
    if (!doc) return;
    const selector = highlightSelector(stepId, ctx.store.docs());
    const target = selector ? doc.querySelector?.(selector) : null;
    if (!target) return;
    if (scroll) target.scrollIntoView?.({ block: 'center', inline: 'nearest' });
    const previous = target.getAttribute?.('aria-describedby') ?? '';
    const parts = previous.split(/\s+/).filter((part) => part && part !== 'tutorial-step-text');
    parts.push('tutorial-step-text');
    target.setAttribute('aria-describedby', parts.join(' '));
    target.classList?.add?.('is-tutorial-highlight');
    highlighted = { node: target, previous };
  }

  function ensureMounted() {
    if (bar || !doc) return;
    bar = el('section', {
      className: 'tutorial-bar',
      'aria-label': 'Gyorstalpaló',
      'data-key': 'tutorial-bar'
    });
    doc.body?.append(bar);
  }

  function browserMode() {
    return Boolean(ctx.browser);
  }

  function advance(progress, done, reviewing) {
    if (reviewing) return false;
    let changed = false;
    if (progress.completed) return false;
    while (progress.current < TUTORIAL_STEPS.length - 1 && done[TUTORIAL_STEP_IDS[progress.current]]) {
      progress.current += 1;
      changed = true;
    }
    if (progress.current === TUTORIAL_STEPS.length - 1 && done[TUTORIAL_STEP_IDS[progress.current]]) {
      progress.completed = true;
      changed = true;
    }
    return changed;
  }

  function persist() {
    saveTutorialProgress(storage, projectId(), progress);
  }

  let progress = loadTutorialProgress(storage, projectId());
  let reviewing = false;

  const handle = {
    start() {
      const pending = consumeTutorialPending(storage, projectId());
      progress = loadTutorialProgress(storage, projectId());
      if (pending) {
        progress.active = true;
        progress.current = 0;
        progress.completed = false;
        progress.previewStarted = false;
        progress.exported = false;
      } else if (!progress.active || progress.completed) {
        progress = { ...DEFAULT_PROGRESS, active: true };
      }
      progress.active = true;
      reviewing = false;
      persist();
      refresh();
    },
    stop() {
      progress.active = false;
      persist();
      restoreHighlight();
      if (bar) bar.hidden = true;
      render();
    },
    restart() {
      progress = { ...DEFAULT_PROGRESS, active: true };
      reviewing = false;
      persist();
      refresh();
    },
    back() {
      if (progress.current > 0) {
        progress.current -= 1;
        reviewing = true;
        progress.completed = false;
        persist();
        refresh();
      }
    },
    next() {
      if (progress.current < TUTORIAL_STEPS.length - 1) {
        progress.current += 1;
        reviewing = !evaluateTutorial(ctx.store.docs(), ctx.store.state, progress)[TUTORIAL_STEP_IDS[progress.current]];
        persist();
        refresh();
      }
    },
    showTarget() {
      const step = TUTORIAL_STEPS[progress.current];
      const target = step ? stepTarget(ctx.store.docs(), ctx.store.state, step.id) : null;
      if (!target) return;
      navigate(target.view, target.selection, target.scope);
      if (typeof globalThis.requestAnimationFrame === 'function') globalThis.requestAnimationFrame(() => applyHighlight(step.id, true));
      else setTimeout(() => applyHighlight(step.id, true), 0);
    },
    recordEvent(name) {
      const current = loadTutorialProgress(storage, projectId());
      if (name === 'preview-started') current.previewStarted = true;
      if (name === 'exported') current.exported = true;
      progress = { ...progress, previewStarted: current.previewStarted, exported: current.exported };
      persist();
      refresh();
    },
    refresh,
    destroy() {
      restoreHighlight();
      clearTimeout(ensureTimer);
      unsubscribe?.();
      unsubscribe = null;
      bar?.remove?.();
      bar = null;
    }
  };

  function render() {
    ensureMounted();
    if (!bar) return;
    if (!progress.active) {
      bar.hidden = true;
      restoreHighlight();
      return;
    }
    bar.hidden = false;
    const done = evaluateTutorial(ctx.store.docs(), ctx.store.state, progress);
    const changed = advance(progress, done, reviewing);
    if (changed) persist();
    bar.dataset.step = progress.completed ? 'completed' : TUTORIAL_STEP_IDS[progress.current];
    bar.replaceChildren();
    const head = el('div', { className: 'tutorial-head' });
    const counter = el('span', { className: 'tutorial-counter' }, progress.completed
      ? 'Kész'
      : `${progress.current + 1}/${TUTORIAL_STEPS.length}`);
    head.append(counter, el('strong', { className: 'tutorial-title' }, progress.completed
      ? 'Elkészült az első kampányod'
      : TUTORIAL_STEPS[progress.current].title));
    const body = el('div', { className: 'tutorial-body' });
    if (progress.completed) {
      const list = el('p', { className: 'tutorial-text', id: 'tutorial-step-text' }, 'Kipróbáltad és le is töltötted. Bővítsd tovább, vagy nézd meg a Kézikönyvet a Súgó menüben.');
      body.append(list);
    } else {
      const step = TUTORIAL_STEPS[progress.current];
      const task = el('p', { className: 'tutorial-text', id: 'tutorial-step-text' }, step.task(browserMode()));
      const why = el('p', { className: 'tutorial-why' }, step.why);
      body.append(task, why);
      const steps = el('ol', { className: 'tutorial-steps', 'aria-label': 'A gyorstalpaló lépései' });
      TUTORIAL_STEPS.forEach((item, index) => {
        const entry = el('li', {
          className: `tutorial-step${index === progress.current ? ' is-current' : ''}${done[item.id] && index <= progress.current ? ' is-done' : ''}`
        }, item.title);
        steps.append(entry);
      });
      body.append(steps);
    }
    const actions = el('div', { className: 'tutorial-actions' });
    if (!progress.completed) {
      const target = stepTarget(ctx.store.docs(), ctx.store.state, TUTORIAL_STEPS[progress.current]?.id);
      if (target) actions.append(button('Mutasd meg', () => handle.showTarget(), 'btn btn-sm btn-brass tutorial-show'));
      if (progress.current > 0) actions.append(button('Vissza', () => handle.back(), 'btn btn-sm tutorial-back'));
      if (reviewing || done[TUTORIAL_STEP_IDS[progress.current]]) {
        actions.append(button('Következő', () => handle.next(), 'btn btn-sm tutorial-next'));
      }
    }
    actions.append(
      button('Újrakezdés', () => handle.restart(), 'btn btn-sm btn-ghost tutorial-restart'),
      button(progress.completed ? 'Bezárás' : 'Kihagyás', () => handle.stop(), 'btn btn-sm btn-ghost tutorial-skip')
    );
    body.append(actions);
    bar.append(head, body);
    if (!progress.completed) {
      const step = TUTORIAL_STEPS[progress.current];
      applyHighlight(step.id);
    }
  }

  function refresh() {
    render();
  }

  unsubscribe = ctx.store.subscribe((_state, reason) => {
    if (reason === 'notice' || reason === 'chat') return;
    refresh();
  });
  render();
  return handle;
}

export function tutorialStorageKeys() {
  return { key: STORAGE_PREFIX, pending: PENDING_KEY };
}
