const memory = new Map();

export function scopeState(scope) {
  if (!memory.has(scope)) {
    memory.set(scope, {
      tool: 'select',
      tab: 'palette',
      showFov: true,
      query: '',
      options: { fighter: null, dialogue: null, facing: 's' },
      scenes: new Map()
    });
  }
  return memory.get(scope);
}

export function sceneState(scope, sceneId) {
  const { scenes } = scopeState(scope);
  if (!scenes.has(sceneId)) scenes.set(sceneId, { view: null, selected: null, cell: null, mode: null });
  return scenes.get(sceneId);
}

export function setSelection(state, target) {
  const next = target ? { kind: target.kind, key: target.key } : null;
  const changed = state.selected?.kind !== next?.kind || state.selected?.key !== next?.key;
  state.selected = next;
  if (changed) state.mode = null;
  return changed;
}
