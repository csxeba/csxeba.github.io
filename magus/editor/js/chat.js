import { createChatView } from '../../src/chat/view.js';
import { describeContext } from '../../src/chat/model.js';
import { buildScopeTree, scopeTitle } from './scopes.js';

const MODEL_PREFIX = 'magus-editor-claude';

export function createChatPanel(ctx) {
  const { store } = ctx;
  const view = createChatView({
    send: (message) => store.send(message),
    online: () => store.state.online === true,
    toast: (text, kind) => ctx.toast(text, kind),
    context: () => {
      const { scope, view: activeView, selection, cells } = store.state;
      return { scope, view: activeView, selection, cells };
    },
    chip: () => {
      const { state } = store;
      if (!state.scope) return '';
      const selection = state.selection;
      const doc = selection?.doc ? store.doc(selection.doc) : null;
      const scopeName = scopeTitle(buildScopeTree(store.docs()), state.scope);
      return describeContext({ selection, cells: state.cells, doc, scopeName });
    },
    placeholder: 'Mit szeretnél? Enter küld, Shift+Enter új sor.',
    connectText: 'Ezzel egy másik Claude Code-munkamenet is szerkesztheti a küldetéseket. A parancs titkos kulcsot tartalmaz, ne oszd meg.',
    offlineText: 'Nincs kapcsolat a szerkesztőszerverrel.',
    endpoints: { conversations: '/api/agent/conversations', connect: '/api/agent/connect' },
    storagePrefix: MODEL_PREFIX,
    undo: (group) => store.undo(group),
  });
  store.subscribe(() => view.refreshChip());
  return { element: view.element, onMessage: view.onMessage };
}
