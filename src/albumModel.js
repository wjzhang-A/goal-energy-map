import { CHARACTERS, EXCHANGE, PACKS, RARITIES, collectionOf, effectOfCard } from './collection.js';

export const AUTO_PACK = '自动分类';
const seeds = [
  ['交错战线', 'CrossCore'],
  ['碧蓝航线', 'Azur', '信浓', '阿拉巴马', '阿罗芒什', '阿奇拉'],
  ['NIKKE', '胜利女神'],
  [],
];

export function albumPacks(state) {
  const saved = state?.album?.packs ?? PACKS.map((name, i) => ({
    id: `default-${i}`, name, keywords: seeds[i], archived: false,
  }));
  const known = new Set(saved.map(item => item.name));
  const extra = [...new Set((state?.characters ?? []).map(item => item.pack))].filter(name => !known.has(name));
  return [...saved, ...extra.map(name => ({ id: `legacy:${name}`, name, keywords: [], archived: false }))];
}

export function suggestPack(name, packs) {
  const title = name.toLowerCase();
  const active = packs.filter(item => !item.archived);
  return active.find(item => item.keywords.some(word => title.includes(word.toLowerCase())))?.name
    ?? (active.find(item => item.id === 'default-3' || item.name === '其他') ?? active[0])?.name ?? '';
}

export function savePack(state, draft) {
  const name = draft.name.trim();
  const packs = albumPacks(state);
  if (!name || name === AUTO_PACK || packs.some(item => item.id !== draft.id && item.name.toLowerCase() === name.toLowerCase())) {
    throw Error('请输入未使用的卡包名称。');
  }
  const old = packs.find(item => item.id === draft.id);
  const item = { ...draft, name };
  const next = { ...state, album: { ...state.album, packs: old ? packs.map(pack => pack.id === item.id ? item : pack) : [...packs, item] } };
  if (!old || old.name === name) return next;
  const rename = value => value.pack === old.name ? { ...value, pack: name } : value;
  const collection = collectionOf(state);
  return { ...next, characters: (state.characters ?? CHARACTERS).map(rename), collection: { ...collection, cards: collection.cards.map(rename) } };
}

export function savePerson(state, person) {
  const name = person.name.trim();
  const characters = state.characters ?? CHARACTERS;
  if (!name || !characters.some(item => item.id === person.id) || !albumPacks(state).some(item => item.name === person.pack)) {
    throw Error('请填写人物名称并选择有效卡包。');
  }
  const collection = collectionOf(state);
  return {
    ...state,
    characters: characters.map(item => item.id === person.id ? { ...person, name, short: name } : item),
    collection: {
      ...collection,
      cards: collection.cards.map(card => card.wallpaperId === person.id ? { ...card, pack: person.pack } : card),
    },
  };
}

export function missingEffects(cards, fragments) {
  const known = new Set(cards.map(effectOfCard));
  const missing = RARITIES.filter(tier => tier.code !== 'N').flatMap(tier =>
    tier.effects.filter(([effect]) => !known.has(effect)).map(([effect]) => ({ tier: tier.code, effect })));
  return {
    missing: missing.length,
    redeemable: new Set(missing.filter(({ tier }) => EXCHANGE[tier] && (fragments[tier] ?? 0) >= EXCHANGE[tier]).map(({ effect }) => effect)),
  };
}

export function albumBackup(state) {
  const { cards, fragments, pity, starPity, starredPoolIds } = collectionOf(state);
  return {
    format: 'goal-energy-map-album', version: 1, exportedAt: new Date().toISOString(),
    album: { ...state.album, packs: albumPacks(state) }, characters: state.characters ?? CHARACTERS,
    collection: { cards, fragments, pity, starPity, starredPoolIds },
  };
}
