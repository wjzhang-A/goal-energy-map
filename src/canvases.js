const fields = ['nodes', 'events', 'celebrationIndex', 'focus'];

export function canvasSnapshot(state, id = state.activeCanvasId, name) {
  return { id, name: name ?? state.canvases.find(canvas => canvas.id === id)?.name ?? '我的画布',
    ...Object.fromEntries(fields.map(field => [field, state[field] ?? (field === 'nodes' || field === 'events' ? [] : field === 'celebrationIndex' ? 0 : null)])) };
}

export function migrateCanvases(state) {
  if (state.canvases?.length && state.activeCanvasId) return state;
  const id = 'original';
  return { ...state, activeCanvasId: id, canvases: [canvasSnapshot(state, id, state.nodes.find(node => !node.parentId)?.title ?? '我的画布')] };
}

export function syncCanvas(state) {
  if (!state.activeCanvasId) return state;
  return { ...state, canvases: state.canvases.map(canvas => canvas.id === state.activeCanvasId ? canvasSnapshot(state, canvas.id, state.nodes.find(node => !node.parentId)?.title ?? canvas.name) : canvas) };
}

export function switchCanvas(state, id) {
  const saved = syncCanvas(state);
  const target = saved.canvases.find(canvas => canvas.id === id);
  if (!target) return state;
  return { ...saved, activeCanvasId: id, ...Object.fromEntries(fields.map(field => [field, target[field] ?? (field === 'focus' ? null : field === 'celebrationIndex' ? 0 : [])])) };
}

export function createCanvas(state, id, rootId) {
  const saved = syncCanvas(state);
  const name = `新画布 ${saved.canvases.length + 1}`;
  const canvas = { id, name, nodes: [{ id: rootId, parentId: null, title: name, kind: 'goal', due: '', done: false, completedAt: null, rewardedAt: null, collapsed: false }], events: [], celebrationIndex: 0, focus: null };
  return { ...saved, activeCanvasId: id, canvases: [...saved.canvases, canvas], nodes: canvas.nodes, events: [], celebrationIndex: 0, focus: null };
}
