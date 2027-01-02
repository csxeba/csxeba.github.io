import { closeHelp } from './help-content.js';
import { HELP_MENU_ENTRIES, renderHelpMenu } from './help-menu.js';
import { consumeTutorialPending, createTutorialGuide, markTutorialPending, tutorialKey } from './tutorial-guide.js';
import { tutorialHook } from './tutorial-hook.js';
import { formatHash, parseHash } from './url-state.js';

let activeEnv = null;

tutorialHook.set((payload) => {
  if (payload && payload.store) {
    activeEnv?.startTutorial();
    return;
  }
  if (payload && payload.project?.id) {
    markTutorialPending(storageOf(), payload.project.id);
  }
});

function storageOf() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function installHelpShell({ ctx, navigate, buttonId = 'help-button', menuId = 'help-menu' }) {
  const storage = storageOf();
  const projectId = () => ctx.project?.id ?? ctx.projectId ?? 'server';
  const guide = createTutorialGuide({ ctx, navigate });

  function openManual(chapter = null) {
    closeHelp();
    navigate('manual', null);
    if (chapter) {
      const scope = ctx.store.state.scope;
      const current = parseHash(globalThis.location?.hash ?? '');
      const hash = formatHash({ scope, view: 'manual', chapter });
      if (globalThis.history?.replaceState) {
        globalThis.history.replaceState(null, '', hash);
        globalThis.window?.dispatchEvent?.(new Event('hashchange'));
      } else if (current.view !== 'manual') {
        globalThis.location.hash = hash;
      }
    }
  }

  const env = {
    ctx,
    startTutorial: () => guide.start(),
    openManual: (chapter) => openManual(chapter ?? null)
  };
  activeEnv = env;
  ctx.startTutorial = env.startTutorial;
  ctx.openManual = env.openManual;

  const button = globalThis.document?.getElementById?.(buttonId);
  const menu = globalThis.document?.getElementById?.(menuId);
  renderHelpMenu(menu, HELP_MENU_ENTRIES, env);
  button?.addEventListener?.('click', () => renderHelpMenu(menu, HELP_MENU_ENTRIES, env));

  tutorialHook.onEvent((name) => {
    guide.recordEvent(name);
  });

  if (consumeTutorialPending(storage, projectId())) {
    guide.start();
  } else if (storage && loadActive(storage, projectId())) {
    guide.refresh();
  }
  return { guide, env, openManual };
}

function loadActive(storage, projectId) {
  try {
    const raw = storage.getItem(tutorialKey(projectId));
    return raw ? JSON.parse(raw)?.active === true : false;
  } catch {
    return false;
  }
}
