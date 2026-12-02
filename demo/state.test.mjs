import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createDemoState } from './state.mjs';

test('demo has five bundled people, a complete mystery card and independent fictional progress', async () => {
  const people=JSON.parse(await readFile(new URL('./characters.json',import.meta.url),'utf8'));
  const state=createDemoState('/example',people,new Date('2026-12-02T04:00:00Z'));
  assert.equal(state.characters.length,5);
  assert.equal(state.collection.keys,200);
  assert.equal(state.nodes.filter(n=>n.done).length,1);
  assert.equal(new Set(state.collection.cards.filter(c=>c.wallpaperId===people[0].id&&c.effect!=='none').map(c=>c.effect)).size,14);
  assert.ok(state.characters.every(p=>p.entry.includes('demo')&&p.entry.endsWith('index.html')));
  state.nodes[0].title='changed';
  assert.notEqual(createDemoState('/example',people).nodes[0].title,'changed');
});
