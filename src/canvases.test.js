import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, migrateCanvases, switchCanvas, syncCanvas } from './canvases.js';

test('old map becomes the original canvas and both maps share collection only', () => {
  const original = migrateCanvases({ nodes: [{ id: 'root', parentId: null, title: '旧目标', starred: true }], events: [{ source: 'focus-completed', seconds: 60 }], celebrationIndex: 1, collection: { focusSeconds: 60, keys: 10, cards: ['owned'] } });
  const second = createCanvas(original, 'new', 'new-root');
  assert.equal(second.nodes[0].title, '新画布 2');
  assert.deepEqual(second.events, []);
  assert.equal(second.collection, original.collection);
  const back = switchCanvas(syncCanvas({ ...second, nodes: [{ ...second.nodes[0], title: '第二目标', starred: true }], events: [{ source: 'focus-completed', seconds: 30 }] }), 'original');
  assert.equal(back.nodes[0].title, '旧目标');
  assert.equal(back.nodes[0].starred, true);
  assert.equal(back.events[0].seconds, 60);
  assert.equal(back.canvases.find(canvas => canvas.id === 'new').events[0].seconds, 30);
  assert.equal(back.collection.cards[0], 'owned');
});
