import { el, button } from './dom.js';
import { openAiAssistantDialog } from './ai-assistant.js';

export const HELP_MENU_ENTRIES = [
  {
    id: 'tutorial',
    label: 'Gyorstalpaló',
    run: (env) => env.startTutorial()
  },
  {
    id: 'manual',
    label: 'Kézikönyv',
    run: (env) => env.openManual()
  },
  {
    id: 'shortcuts',
    label: 'Billentyűparancsok',
    run: (env) => env.openManual('hasznalat')
  },
  {
    id: 'assistant',
    label: 'AI asszisztens (AGENTS.md)',
    browserOnly: true,
    run: (env) => openAiAssistantDialog(env.ctx)
  }
];

export function renderHelpMenu(container, entries, env) {
  if (!container) return;
  const parts = [];
  for (const entry of entries) {
    if (entry.browserOnly && !env.ctx?.browser) continue;
    const item = button(entry.label, () => {
      container.hidePopover?.();
      entry.run(env);
    }, `help-menu-item help-menu-${entry.id}`);
    item.dataset.key = entry.id;
    parts.push(item);
  }
  container.replaceChildren(el('h2', { className: 'help-menu-heading' }, 'Súgó'), ...parts);
}
