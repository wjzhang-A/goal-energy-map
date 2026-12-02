import { cardKey, CHARACTERS, collectionOf, dayKey, focusDayTotals, RARITIES } from './collection.js';
import { albumPacks } from './albumModel.js';

export const DAILY_MINUTES = 60;
export const WEEKEND_TIERS = [
  { minutes: 60, draws: 50 },
  { minutes: 120, draws: 50 },
  { minutes: 180, draws: 100 },
];
export const STREAK_TIERS = [
  { days: 3, draws: 100 },
  { days: 7, rarity: 'SSR' },
  { days: 14, draws: 100, rarity: 'SSR' },
  { days: 30, rarity: 'UR' },
];
const reached = (seconds, minutes) => (seconds ?? 0) + 1e-6 >= minutes * 60;
const localDate = date => new Date(`${date}T12:00:00`);
const isWeekend = date => date.getDay() === 0 || date.getDay() === 6;

function streakEndingAt(days, date) {
  const cursor = new Date(date);
  let streak = 0;
  while (reached(days.get(dayKey(cursor)), DAILY_MINUTES)) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function focusRewardStatus(days, now = new Date()) {
  const seconds = days.get(dayKey(now)) ?? 0;
  const ending = new Date(now);
  const qualified = reached(seconds, DAILY_MINUTES);
  if (!qualified) ending.setDate(ending.getDate() - 1);
  return { minutes: Math.floor((seconds + 1e-6) / 60), qualified, weekend: isWeekend(now), streak: streakEndingAt(days, ending) };
}

function pickRewardCard(people, collection, preferredPack, rarity, now, id, random) {
  const preferred = people.filter(person => person.pack === preferredPack);
  const tier = RARITIES.find(item => item.code === rarity);
  const owned = new Set(collection.cards.map(cardKey));
  const choices = (preferred.length ? preferred : people).flatMap(person => tier.effects.map(([effect]) => ({
    pack: person.pack, wallpaperId: person.id, rarity, effect,
  }))).filter(card => !owned.has(cardKey(card)));
  const choice = choices[Math.floor(random() * choices.length)];
  return choice ? { ...choice, id: id(), obtainedAt: now } : null;
}

export function awardFocusRewards(previous, next, preferredPack, id, random = Math.random) {
  const session = next.events.at(-1);
  if (next === previous || session?.source !== 'focus-completed') return { state: next, rewards: [] };
  const before = focusDayTotals(previous.events);
  const after = focusDayTotals(next.events);
  const settledDates = [...focusDayTotals([session]).keys()].sort();
  const claimed = new Set(previous.events.filter(event => event.source === 'focus-milestone').map(event => event.rewardKey));
  const collection = collectionOf(next);
  const result = { ...collection, cards: [...collection.cards], fragments: { ...collection.fragments } };
  const rewards = [];
  const activePacks = new Set(albumPacks(next).filter(pack => !pack.archived).map(pack => pack.name));
  const people = (next.characters ?? CHARACTERS).filter(person => activePacks.has(person.pack));

  function award(rewardKey, label, tier) {
    if (claimed.has(rewardKey)) return;
    claimed.add(rewardKey);
    const card = tier.rarity ? pickRewardCard(people, result, preferredPack, tier.rarity, session.occurredAt, id, random) : null;
    if (card) result.cards.push(card);
    let draws = tier.draws ?? 0;
    let fragment = null;
    if (tier.rarity && !card) {
      if (people.length) {
        fragment = tier.rarity;
        result.fragments[fragment] = (result.fragments[fragment] ?? 0) + 1;
      } else {
        draws += tier.rarity === 'UR' ? 500 : 200;
      }
    }
    result.keys += draws;
    rewards.push({ id: id(), source: 'focus-milestone', occurredAt: session.occurredAt, rewardKey, label, draws, card, fragment });
  }

  for (const date of settledDates) {
    const timestamp = localDate(date);
    if (isWeekend(timestamp)) {
      for (const tier of WEEKEND_TIERS) if (!reached(before.get(date), tier.minutes) && reached(after.get(date), tier.minutes)) {
        award(`weekend:${date}:${tier.minutes}`, `周末专注满 ${tier.minutes / 60} 小时`, tier);
      }
    }
    if (!reached(before.get(date), DAILY_MINUTES) && reached(after.get(date), DAILY_MINUTES)) {
      const streak = streakEndingAt(after, timestamp);
      const tier = STREAK_TIERS.find(item => item.days === streak);
      if (tier) award(`streak:${date}:${tier.days}`, `连续专注 ${tier.days} 天`, tier);
    }
  }
  return rewards.length
    ? { state: { ...next, collection: result, events: [...next.events, ...rewards] }, rewards }
    : { state: next, rewards };
}
