export function childrenOf(state, id) {
  return state.nodes.filter(node => node.parentId === id);
}

export function revealTask(state, id) {
  const byId = new Map(state.nodes.map(node => [node.id, node]));
  const opened = new Set();
  let parentId = byId.get(id)?.parentId;
  while (parentId && !opened.has(parentId)) {
    opened.add(parentId);
    parentId = byId.get(parentId)?.parentId;
  }
  if (!state.nodes.some(node => opened.has(node.id) && node.collapsed)) return state;
  return { ...state, nodes: state.nodes.map(node => opened.has(node.id) ? { ...node, collapsed: false } : node) };
}

export function progressOf(state, id) {
  const children = childrenOf(state, id);
  if (!children.length) {
    const node = state.nodes.find(item => item.id === id);
    if (node?.kind === 'goal' || node?.kind === 'stage') return { done: 0, total: 0 };
    return { done: node?.done ? 1 : 0, total: 1 };
  }
  return children.reduce((sum, child) => {
    const progress = progressOf(state, child.id);
    return { done: sum.done + progress.done, total: sum.total + progress.total };
  }, { done: 0, total: 0 });
}

export function finishTask(state, id, now, makeId) {
  const target = state.nodes.find(node => node.id === id);
  if (!target || childrenOf(state, id).length) return { state, celebrations: [] };
  const before = new Map(state.nodes.filter(node => node.kind === 'stage').map(node => [node.id, progressOf(state, node.id)]));
  const nodes = state.nodes.map(node => node.id === id ? { ...node, done: !node.done, completedAt: node.done ? null : now } : node);
  const next = { ...state, nodes };
  const celebrations = [];
  if (!target.done) {
    const ancestors = [];
    let parentId = target.parentId;
    while (parentId) {
      const parent = nodes.find(node => node.id === parentId);
      if (!parent) break;
      ancestors.push(parent);
      parentId = parent.parentId;
    }
    for (const parent of ancestors) {
      const was = before.get(parent.id);
      const progress = progressOf(next, parent.id);
      if (parent.kind === 'stage' && !parent.rewardedAt && was && was.done < was.total && progress.done === progress.total) {
        celebrations.push(parent.id);
      }
    }
  }
  const firstCompletion = !target.done && !target.completedAt && !target.firstRewardedAt && !state.events.some(event => event.source === 'task-completed' && event.targetId === id);
  const events = [
    ...(!target.done && !celebrations.length ? [{ id: makeId(), source: 'task-completed', targetId: id, occurredAt: now }] : []),
    ...celebrations.map(stageId => ({ id: makeId(), source: 'stage-completed', targetId: stageId, occurredAt: now })),
  ];
  next.nodes = nodes.map(node => node.id === id && !target.done ? { ...node, firstRewardedAt: target.firstRewardedAt ?? (firstCompletion ? now : null) } : celebrations.includes(node.id) ? { ...node, rewardedAt: now } : node);
  if (firstCompletion) next.collection = { ...state.collection, focusSeconds: state.collection?.focusSeconds ?? 0, keys: (state.collection?.keys ?? 0) + 50, cards: state.collection?.cards ?? [] };
  next.events = [...state.events, ...events];
  next.celebrationIndex = state.celebrationIndex + events.length;
  return { state: next, celebrations: events.filter(event => event.source === 'stage-completed') };
}

export function deleteTask(state, id) {
  const target = state.nodes.find(node => node.id === id);
  if (!target?.parentId) return { state, count: 0 };
  const removed = new Set([id]);
  for (let changed = true; changed;) {
    changed = false;
    for (const node of state.nodes) if (removed.has(node.parentId) && !removed.has(node.id)) { removed.add(node.id); changed = true; }
  }
  return { state: { ...state, nodes: state.nodes.filter(node => !removed.has(node.id)) }, count: removed.size, parentId: target.parentId };
}

export function addChild(state, parentId, title, makeId) {
  const parent = state.nodes.find(node => node.id === parentId);
  if (!parent) return state;
  const nodes = [...state.nodes];
  if (!childrenOf(state, parentId).length && parent.done) {
    nodes.push({ ...parent, id: makeId(), parentId, kind: 'task', collapsed: false, rewardedAt: null, starred: false });
  }
  nodes.push({ id: makeId(), parentId, title, kind: 'task', due: '', done: false, completedAt: null, rewardedAt: null, collapsed: false });
  return { ...state, nodes: nodes.map(node => node.id === parentId ? { ...node, done: false, completedAt: null, collapsed: false } : node) };
}
