import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLO_EFFECTS } from '@kongyo2/cards-css';
import { completeFocus, drawCard, drawCards, effectOfCard, focusDayTotals, focusStats, removeCharacters, RARITIES, STAR_POOL } from './collection.js';
import { awardFocusRewards, focusRewardStatus } from './focusRewards.js';

test('45 minutes grants ten draws and carries excess time', () => {
  const start = { nodes: [], events: [], collection: { focusSeconds: 0, keys: 0, cards: [] } };
  const almost = completeFocus(start, 'a', () => 'id', 2699);
  assert.equal(almost.collection.keys, 0);
  const earned = completeFocus(almost, 'b', () => 'id', 2);
  assert.equal(earned.collection.keys, 10);
  assert.equal(earned.collection.focusSeconds, 2701);
});

test('ten draws spend ten keys within selected pack and preserve tasks', () => {
  const start = { nodes: [{ id: 'goal' }], events: [], collection: { focusSeconds: 2700, keys: 10, cards: [] } };
  const { state, cards } = drawCards(start, 'now', () => crypto.randomUUID(), 10, '碧蓝航线');
  assert.equal(cards.length, 10);
  assert.equal(state.collection.keys, 0);
  assert.ok(cards.every(card => card.pack === '碧蓝航线' && ['3781567628', '3783759206'].includes(card.wallpaperId)));
  assert.strictEqual(state.nodes, start.nodes);
  assert.equal(drawCards(state, 'later', () => 'id', 10, '碧蓝航线').cards.length, 0);
  const empty = drawCards({ ...start, characters: [] }, 'later', () => 'id', 1, '碧蓝航线');
  assert.equal(empty.cards.length, 0);
  assert.equal(empty.state.collection.keys, 10);
});

test('starred pool requires three people, uses original packs and separate pity', () => {
  const characters = ['a', 'b', 'c'].map((id, index) => ({ id, name: id, favorite: true, pack: index ? '乙' : '甲' }));
  const base = { characters, events: [], collection: { keys: 3, cards: [], migrationVersion: 1, pity: { UR: 24, SSR: 24, SR: 0 }, starPity: { UR: 24, SSR: 24, SR: 0 }, starredPoolIds: ['a', 'b'] } };
  assert.equal(drawCard(base, 'now', () => crypto.randomUUID(), () => 0, STAR_POOL).card, null);
  const ready = { ...base, collection: { ...base.collection, starredPoolIds: ['a', 'b', 'c'], cards: [{ id: 'old', pack: '甲', wallpaperId: 'a', rarity: 'UR', effect: 'prism' }] } };
  const result = drawCard(ready, 'now', () => crypto.randomUUID(), () => 0, STAR_POOL);
  assert.deepEqual(result.cards.map(card => [card.pack, card.rarity, card.effect]), [['甲', 'UR', 'sunburst'], ['甲', 'SSR', 'rainbow']]);
  assert.equal(result.state.collection.keys, 2);
  assert.deepEqual(result.state.collection.pity, ready.collection.pity);
  assert.equal(result.state.collection.starPity.UR, 0);
  assert.equal(result.state.collection.starPity.SSR, 0);
  assert.ok(result.state.events.every(event => event.pool === 'starred' && event.pack === '甲'));
  const ordinary = drawCard(result.state, 'later', () => crypto.randomUUID(), () => 0.9, '乙');
  assert.equal(ordinary.state.collection.starPity.UR, 0);
  assert.equal(ordinary.state.collection.pity.UR, 25);
  assert.equal(removeCharacters(ready, { ids: ['a'], packs: [] }).state.collection.starredPoolIds.includes('a'), false);
});

test('rarity effects remain complete', () => {
  assert.equal(RARITIES.reduce((sum, tier) => sum + tier.chance, 0), 100);
  assert.deepEqual(new Set(RARITIES.flatMap(tier => tier.effects.map(([effect]) => effect))), new Set(HOLO_EFFECTS));
  assert.equal(effectOfCard({ rarity: 'SSR' }), 'rainbow');
});

test('focus statistics split new sessions at local midnight and retain old events', () => {
  const midnight = new Date(2026, 10, 15).getTime();
  const events = [
    { source: 'focus-completed', occurredAt: new Date(midnight + 60000).toISOString(), seconds: 120, segments: [{ startedAt: new Date(midnight - 60000).toISOString(), endedAt: new Date(midnight + 60000).toISOString(), seconds: 120 }] },
    { source: 'focus-completed', occurredAt: new Date(midnight + 120000).toISOString(), seconds: 30 },
  ];
  const stats = focusStats(events, new Date(midnight + 180000));
  assert.equal(stats.day, 90);
  assert.equal(stats.recent.at(-2).seconds, 60);
  assert.equal(stats.recent.at(-1).seconds, 90);
});

test('weekend reward tiers follow local midnight and each tier pays once per day', () => {
  const id = () => crypto.randomUUID();
  const start = { events: [], collection: { focusSeconds: 0, keys: 0, cards: [] } };
  const midnight = new Date(2026, 10, 15);
  const offset = hours => new Date(midnight.getTime() + hours * 3_600_000).toISOString();
  const session = { startedAt: offset(-1), endedAt: offset(2), seconds: 10_800 };
  const both = awardFocusRewards(start, completeFocus(start, offset(2), id, 10_800, [session]), '交错战线', id);
  assert.deepEqual(both.rewards.map(item => item.draws), [50, 50, 50]);
  assert.equal(both.state.collection.keys, 190);
  const sunday = both.state;
  const third = awardFocusRewards(sunday, completeFocus(sunday, offset(3), id, 3600), '交错战线', id);
  assert.deepEqual(third.rewards.map(item => item.draws), [100]);
  const extra = awardFocusRewards(third.state, completeFocus(third.state, offset(4), id, 3600), '交错战线', id);
  assert.deepEqual(extra.rewards, []);
});

test('day seven grants a new SSR and keeps the regular pity counters', () => {
  const id = () => crypto.randomUUID();
  const date = day => new Date(2026, 10, day, 12).toISOString();
  const events = Array.from({ length: 6 }, (_, i) => ({ source: 'focus-completed', occurredAt: date(i + 10), seconds: 3600 }));
  const start = { events, collection: { focusSeconds: 21_600, keys: 0, cards: [], pity: { SSR: 12 } } };
  const result = awardFocusRewards(start, completeFocus(start, date(16), id, 3600), '碧蓝航线', id, () => 0);
  assert.equal(result.rewards.length, 1);
  assert.equal(result.rewards[0].card.rarity, 'SSR');
  assert.equal(result.state.collection.cards[0].pack, '碧蓝航线');
  assert.equal(result.state.collection.pity.SSR, 12);
  const secondSession = completeFocus(result.state, date(16), id, 3600);
  assert.equal(awardFocusRewards(result.state, secondSession, '碧蓝航线', id).rewards.length, 0);
  const days = focusDayTotals(secondSession.events);
  assert.equal(focusRewardStatus(days, new Date(2026, 10, 17, 12)).streak, 7);
  assert.equal(focusRewardStatus(days, new Date(2026, 10, 18, 12)).streak, 0);
});

test('deleting a character or pack removes owned cards without changing focus and tasks', () => {
  const original = { nodes: [{ id: 'goal' }], characters: [{ id: 'a', pack: '甲' }, { id: 'b', pack: '甲' }, { id: 'c', pack: '乙' }], collection: { keys: 7, focusSeconds: 33, cards: [{ id: '1', wallpaperId: 'a' }, { id: '2', wallpaperId: 'b' }, { id: '3', wallpaperId: 'c' }] }, events: [{ targetId: '1' }, { targetId: '3' }, { source: 'focus-completed' }] };
  const one = removeCharacters(original, { ids: ['a'], packs: [] });
  assert.equal(one.removedCards, 1);
  assert.deepEqual(one.state.collection.cards.map(card => card.id), ['2', '3']);
  assert.equal(one.state.collection.keys, 7);
  assert.strictEqual(one.state.nodes, original.nodes);
  const pack = removeCharacters(one.state, { ids: [], packs: ['甲'] });
  assert.deepEqual(pack.state.characters.map(item => item.id), ['c']);
  assert.deepEqual(pack.state.events.map(event => event.targetId), ['3', undefined]);
  const mixed = removeCharacters(original, { ids: ['a', 'c'], packs: ['甲'] });
  assert.equal(mixed.removedCharacters, 3);
  assert.equal(mixed.removedCards, 3);
});
