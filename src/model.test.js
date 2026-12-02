import test from 'node:test';
import assert from 'node:assert/strict';
import { addChild, deleteTask, finishTask, progressOf, revealTask } from './model.js';

test('energy grows when tasks are added and keeps completed energy', () => {
  let i = 0;
  const id = () => String(++i);
  let state = { nodes: [{ id: 'root', parentId: null, title: 'Goal', kind: 'goal', done: false }], events: [], celebrationIndex: 0 };
  for (let n = 0; n < 20; n++) state = addChild(state, 'root', `Task ${n}`, id);
  for (const node of state.nodes.slice(1, 9)) state = finishTask(state, node.id, '2026-11-14', id).state;
  assert.deepEqual(progressOf(state, 'root'), { done: 8, total: 20 });
  for (let n = 0; n < 5; n++) state = addChild(state, 'root', `More ${n}`, id);
  assert.deepEqual(progressOf(state, 'root'), { done: 8, total: 25 });
});

test('first completion grants fifty draws once', () => {
  let i = 0;
  const id = () => String(++i);
  let state = { nodes: [{ id: 'root', parentId: null, title: 'Goal', kind: 'goal' }, { id: 'branch', parentId: 'root', title: 'Branch', kind: 'task' }, { id: 'leaf', parentId: 'branch', title: 'Leaf', kind: 'task' }], events: [], celebrationIndex: 0 };
  const result = finishTask(state, 'leaf', 'now', id);
  assert.equal(result.state.collection.keys, 50);
  const undone = finishTask(result.state, 'leaf', 'later', id).state;
  assert.equal(finishTask(undone, 'leaf', 'again', id).state.collection.keys, 50);
});

test('completed leaf becomes a preserved child and stages celebrate once, inside out', () => {
  let i = 0;
  const id = () => String(++i);
  let state = { nodes: [{ id: 'root', parentId: null, title: 'Goal', kind: 'goal' }, { id: 'outer', parentId: 'root', title: 'Outer', kind: 'stage' }, { id: 'inner', parentId: 'outer', title: 'Inner', kind: 'stage' }, { id: 'leaf', parentId: 'inner', title: 'Leaf', kind: 'task', done: false }], events: [], celebrationIndex: 0 };
  const result = finishTask(state, 'leaf', 'now', id);
  assert.deepEqual(result.celebrations.map(event => event.targetId), ['inner', 'outer']);
  assert.equal(result.state.collection.keys, 50);
  state = finishTask(result.state, 'leaf', 'later', id).state;
  const repeated = finishTask(state, 'leaf', 'again', id);
  assert.deepEqual(repeated.celebrations, []);
  state = repeated.state;
  state = addChild(state, 'leaf', 'New', id);
  assert.deepEqual(progressOf(state, 'leaf'), { done: 1, total: 2 });
  assert.equal(state.nodes.find(node => node.parentId === 'leaf' && node.done).completedAt, 'again');
});

test('deleting a branch recalculates ancestor capacity', () => {
  const state = { nodes: [{ id: 'root', parentId: null, kind: 'goal' }, { id: 'branch', parentId: 'root', kind: 'task' }, { id: 'a', parentId: 'branch', kind: 'task', done: true }, { id: 'b', parentId: 'branch', kind: 'task' }], events: [] };
  const result = deleteTask(state, 'branch');
  assert.equal(result.count, 3);
  assert.deepEqual(progressOf(result.state, 'root'), { done: 0, total: 0 });
});

test('splitting a starred completed task keeps the star on its parent only', () => {
  let sequence = 0;
  const state = {
    nodes: [
      { id: 'root', parentId: null, kind: 'goal' },
      { id: 'task', parentId: 'root', kind: 'task', title: '完成项', done: true, starred: true, due: '2026-11-19', completedAt: 'earlier' },
    ],
    events: [],
  };
  const next = addChild(state, 'task', '', () => `child-${++sequence}`);
  assert.deepEqual(next.nodes.filter(node => node.starred).map(node => node.id), ['task']);
  const preserved = next.nodes.find(node => node.parentId === 'task' && node.done);
  assert.equal(preserved.due, '2026-11-19');
  assert.equal(preserved.completedAt, 'earlier');
  assert.equal(deleteTask(next, 'task').state.nodes.some(node => node.starred), false);
});

test('revealing a starred task opens its ancestors and retains its subtree and dates', () => {
  const state = { nodes: [
    { id: 'root', parentId: null, kind: 'goal', collapsed: true, due: '2026-12-01' },
    { id: 'stage', parentId: 'root', collapsed: true, due: '2026-11-30' },
    { id: 'target', parentId: 'stage', collapsed: true, starred: true, due: '2026-11-25' },
    { id: 'other', parentId: 'root', collapsed: true },
  ], events: [] };
  const result = revealTask(state, 'target');
  assert.deepEqual(result.nodes.map(node => node.collapsed), [false, false, true, true]);
  assert.deepEqual(result.nodes.map(node => node.due), state.nodes.map(node => node.due));
  assert.equal(state.nodes[0].collapsed, true);
  assert.strictEqual(revealTask(result, 'target'), result);
  assert.strictEqual(revealTask(state, 'missing'), state);
});
