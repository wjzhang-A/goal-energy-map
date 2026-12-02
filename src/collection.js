export const PACK = '交错战线';
export const PACKS = ['交错战线', '碧蓝航线', '胜利女神：NIKKE', '其他'];
export const CHARACTERS = [
  { id: '3834462128', name: '旋律 · 花浴佳人', short: '旋律', pack: PACK },
  { id: '3781567628', name: '信浓 · 相融一梦', short: '信浓', pack: '碧蓝航线' },
  { id: '3783759206', name: '约克城II · 交错的温柔时光', short: '约克城II', pack: '碧蓝航线' },
];

export const RARITIES = [
  { code: 'UR', chance: 1, glow: '#f8b4ff', effects: [['prism', '棱镜'], ['sunburst', '彩光放射'], ['mosaic', '幻彩拼片'], ['oilslick', '油膜幻色']] },
  { code: 'SSR', chance: 4, glow: '#ffd27a', effects: [['rainbow', '虹彩'], ['aurora', '极光'], ['glitter', '闪粉'], ['gold', '金箔']] },
  { code: 'SR', chance: 15, glow: '#c5a2ff', effects: [['crystal', '晶体'], ['radiant', '交错光线'], ['cosmos', '星云']] },
  { code: 'R', chance: 30, glow: '#8ccfff', effects: [['holo', '镭射'], ['reverse', '反向纹路'], ['metal', '金属拉丝']] },
  { code: 'N', chance: 50, glow: '#b9bdcb', effects: [['none', '原画']] },
];

const legacyEffects = { UR: 'prism', SSR: 'rainbow', SR: 'crystal', R: 'holo', N: 'none' };
export const effectOfCard = card => card.effect ?? legacyEffects[card.rarity] ?? 'none';
export const PITY = { UR: 100, SSR: 50, SR: 10 };
export const STAR_POOL = '__starred_characters__';
export const STAR_PITY = { UR: 25, SSR: 25, SR: 10 };
export const EXCHANGE = { UR: 5, SSR: 10, SR: 50 };
export const cardKey = card => `${card.wallpaperId}:${card.rarity}:${effectOfCard(card)}`;
export function starredPoolPeople(state) {
  const selected = new Set(state.collection?.starredPoolIds ?? []);
  const archived = new Set(state.album?.packs?.filter(pack => pack.archived).map(pack => pack.name) ?? []);
  return (state.characters ?? CHARACTERS).filter(person => person.favorite && selected.has(person.id) && !archived.has(person.pack));
}

export function migrateCollection(collection) {
  if (collection.migrationVersion >= 1) return collection;
  const cards = [...(collection.cards ?? [])].sort((a, b) => Date.parse(a.obtainedAt) - Date.parse(b.obtainedAt));
  const seen = new Set();
  const fragments = { UR: 0, SSR: 0, SR: 0, R: 0, N: 0, ...collection.fragments };
  const unique = [];
  for (const card of cards) {
    const key = cardKey(card);
    if (seen.has(key)) fragments[card.rarity] = (fragments[card.rarity] ?? 0) + 1;
    else { seen.add(key); unique.push(card); }
  }
  return { ...collection, cards: unique, fragments, pity: { UR: 0, SSR: 0, SR: 0 }, migrationVersion: 1 };
}

export function exchangeCard(state, wallpaperId, rarity, effect, now, id) {
  const tier = RARITIES.find(item => item.code === rarity);
  const character = (state.characters ?? CHARACTERS).find(item => item.id === wallpaperId);
  const collection = migrateCollection(collectionOf(state));
  const cost = EXCHANGE[rarity];
  if (!character || !tier?.effects.some(([name]) => name === effect) || !cost || collection.fragments[rarity] < cost) return null;
  const card = { id: id(), pack: character.pack, wallpaperId, rarity, effect, obtainedAt: now };
  if (collection.cards.some(item => cardKey(item) === cardKey(card))) return null;
  return { ...state, collection: { ...collection, cards: [...collection.cards, card], fragments: { ...collection.fragments, [rarity]: collection.fragments[rarity] - cost } }, events: [...state.events, { id: id(), source: 'card-exchanged', targetId: card.id, occurredAt: now, rarity, effect }] };
}

export const collectionOf = state => state.collection ?? { focusSeconds: 0, keys: 0, cards: [] };

export function completeFocus(state, now, id, seconds, segments = []) {
  const collection = collectionOf(state);
  const previous = collection.focusSeconds ?? 0;
  const focusSeconds = previous + seconds;
  const earned = (Math.floor(focusSeconds / 2700) - Math.floor(previous / 2700)) * 10;
  return {
    ...state,
    collection: { ...collection, focusSeconds, keys: collection.keys + earned },
    events: [...state.events, { id: id(), source: 'focus-completed', occurredAt: now, seconds, segments }],
  };
}

export const dayKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function focusDayTotals(events) {
  const days = new Map();
  const add = (date, seconds) => days.set(dayKey(date), (days.get(dayKey(date)) ?? 0) + seconds);
  for (const event of events.filter(item => item.source === 'focus-completed')) {
    if (!event.segments?.length) { add(new Date(event.occurredAt), event.seconds || 0); continue; }
    const unsegmented = (event.seconds || 0) - event.segments.reduce((sum, segment) => sum + (segment.seconds || 0), 0);
    if (unsegmented > 0) add(new Date(event.occurredAt), unsegmented);
    for (const segment of event.segments) {
      const segmentStart = new Date(segment.startedAt).getTime();
      let start = segmentStart;
      const end = new Date(segment.endedAt).getTime();
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
      while (start < end) {
        const date = new Date(start);
        const boundary = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
        const stop = Math.min(end, boundary);
        add(date, (segment.seconds || 0) * (stop - start) / (end - segmentStart));
        start = stop;
      }
    }
  }
  return days;
}

export function focusStats(events, now = new Date(), days = focusDayTotals(events)) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const week = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (today.getDay() + 6) % 7);
  const total = from => [...days].reduce((sum, [key, seconds]) => sum + (key >= dayKey(from) && key <= dayKey(today) ? seconds : 0), 0);
  return {
    day: days.get(dayKey(today)) ?? 0,
    week: total(week),
    month: total(new Date(today.getFullYear(), today.getMonth(), 1)),
    year: total(new Date(today.getFullYear(), 0, 1)),
    recent: Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + index);
      return { date: dayKey(date), seconds: days.get(dayKey(date)) ?? 0 };
    }),
  };
}

export function drawCard(state, now, id, random = Math.random, pack = PACK) {
  const collection = migrateCollection(collectionOf(state));
  if (collection.keys < 1) return { state, card: null };
  const limited = pack === STAR_POOL;
  const available = limited ? starredPoolPeople(state) : (state.characters ?? CHARACTERS).filter(character => character.pack === pack);
  if (limited && (available.length < 3 || available.length > 4)) return { state, card: null };
  if (!available.length) return { state, card: null };
  let roll = random() * 100;
  const natural = RARITIES.find(tier => (roll -= tier.chance) < 0) ?? RARITIES.at(-1);
  const limits = limited ? STAR_PITY : PITY;
  const pityField = limited ? 'starPity' : 'pity';
  const pity = Object.fromEntries(Object.keys(limits).map(tier => [tier, (collection[pityField]?.[tier] ?? 0) + 1]));
  const guaranteed = Object.keys(limits).filter(tier => pity[tier] >= limits[tier]);
  const tiers = guaranteed.length ? guaranteed.map(code => RARITIES.find(tier => tier.code === code)) : [natural];
  const cards = tiers.map(rarity => {
    const character = available[Math.floor(random() * available.length)] ?? available[0];
    const missing = rarity.effects.filter(([effect]) => !collection.cards.some(card => card.wallpaperId === character.id && card.rarity === rarity.code && effectOfCard(card) === effect));
    const choices = limited && missing.length ? missing : rarity.effects;
    const effect = choices[Math.floor(random() * choices.length)]?.[0] ?? choices[0][0];
    return { id: id(), pack: character.pack, wallpaperId: character.id, rarity: rarity.code, effect, obtainedAt: now };
  });
  for (const tier of tiers) if (tier.code in pity) pity[tier.code] = 0;
  const owned = new Set(collection.cards.map(cardKey));
  const fragments = { ...collection.fragments };
  const unique = [];
  const results = cards.map(card => {
    const duplicate = owned.has(cardKey(card));
    if (duplicate) fragments[card.rarity] = (fragments[card.rarity] ?? 0) + 1;
    else { owned.add(cardKey(card)); unique.push(card); }
    return { ...card, duplicate };
  });
  return {
    state: {
      ...state,
      collection: { ...collection, keys: collection.keys - 1, cards: [...collection.cards, ...unique], fragments, [pityField]: pity },
      events: [...state.events, ...results.map(card => ({ id: id(), source: card.duplicate ? 'card-fragment' : 'card-drawn', targetId: card.id, occurredAt: now, pack: card.pack, ...(limited && { pool: 'starred' }), rarity: card.rarity, effect: card.effect }))],
    },
    card: results[0], cards: results,
  };
}

export function drawCards(state, now, id, count, pack) {
  if (collectionOf(state).keys < count) return { state, cards: [] };
  let next = state;
  const cards = [];
  for (let i = 0; i < count; i++) {
    const drawn = drawCard(next, now, id, Math.random, pack);
    if (!drawn.card) return { state, cards: [] };
    next = drawn.state;
    cards.push(...drawn.cards);
  }
  return { state: next, cards };
}

export function removeCharacters(state, { ids, packs }) {
  const selectedIds = new Set(ids);
  const selectedPacks = new Set(packs);
  const removed = (state.characters ?? CHARACTERS).filter(item => selectedIds.has(item.id) || selectedPacks.has(item.pack));
  if (!removed.length) return null;
  const removedIds = new Set(removed.map(item => item.id));
  const cardIds = new Set((state.collection?.cards ?? []).filter(card => removedIds.has(card.wallpaperId)).map(card => card.id));
  return {
    state: {
      ...state,
      characters: (state.characters ?? CHARACTERS).filter(item => !removedIds.has(item.id)),
      collection: { ...state.collection, cards: (state.collection?.cards ?? []).filter(card => !cardIds.has(card.id)), starredPoolIds: (state.collection?.starredPoolIds ?? []).filter(id => !removedIds.has(id)) },
      events: state.events.filter(event => !cardIds.has(event.targetId)),
    },
    removedCharacters: removed.length,
    removedCards: cardIds.size,
  };
}
