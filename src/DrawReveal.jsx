import { wallpaperUrl } from './runtime.js';
import React, { useEffect, useRef, useState } from 'react';
import { CardPack, DEFAULT_THEME, SIGNATURE_EFFECTS } from '@react-cards-opening/ui';
import { effectOfCard } from './collection.js';
import { CardPreview } from './cards.jsx';

const rarities = [
  { id: 'N', label: 'N', weight: 50, effect: 'quiet' },
  { id: 'R', label: 'R', weight: 30, effect: 'quiet' },
  { id: 'SR', label: 'SR', weight: 15, effect: 'loud' },
  { id: 'SSR', label: 'SSR', weight: 4, effect: 'legendary' },
  { id: 'UR', label: 'UR', weight: 1, effect: 'mythic' },
];
const theme = { ...DEFAULT_THEME, rarity: {
  ...DEFAULT_THEME.rarity,
  N: DEFAULT_THEME.rarity.common,
  R: DEFAULT_THEME.rarity.rare,
  SR: DEFAULT_THEME.rarity.epic,
  SSR: DEFAULT_THEME.rarity.legendary,
  UR: DEFAULT_THEME.rarity.mythic,
} };
const effects = { N: SIGNATURE_EFFECTS.common, R: SIGNATURE_EFFECTS.rare, SR: SIGNATURE_EFFECTS.epic, SSR: SIGNATURE_EFFECTS.legendary, UR: SIGNATURE_EFFECTS.mythic };
const sounds = {
  N: '/sounds/UIClick_CasualOpen_OS_01.ogg',
  R: '/sounds/UIClick_CasualMusicalConfirm_OS_01.ogg',
  SR: '/sounds/UIClick_MagicalOpen_OS_01.ogg',
  SSR: '/sounds/SSR-weight-preview.wav',
  UR: '/sounds/UR-weight-preview.wav',
};

export function DrawReveal({ cards, characters, onClose, onDrawAgain, canDrawAgain }) {
  const [opened, setOpened] = useState([]);
  const [sound, setSound] = useState(true);
  const [previewCard, setPreviewCard] = useState(null);
  const [page, setPage] = useState(0);
  const audio = useRef(null);
  const visible = cards.slice(page * 10, page * 10 + 10);
  const hasNext = (page + 1) * 10 < cards.length;
  const shown = visible.map(card => ({ ...card, name: `${card.rarity} · ${effectOfCard(card)}`, line: card.duplicate ? `${card.rarity} 碎片 +1` : effectOfCard(card) }));

  useEffect(() => () => audio.current?.pause(), []);

  function reveal(id) {
    if (opened.includes(id)) return;
    setOpened(current => [...current, id]);
    if (!sound) return;
    const rarity = visible.find(card => card.id === id)?.rarity ?? 'N';
    audio.current?.pause();
    audio.current = new Audio(sounds[rarity]);
    audio.current.volume = rarity === 'UR' ? 0.85 : rarity === 'SSR' ? 0.75 : 0.55;
    audio.current.play().catch(() => {});
  }

  function previewOpenedCard(event) {
    const seat = event.target.closest?.('.rco-pack-seat[data-up]');
    const id = seat?.querySelector('.draw-face')?.dataset.cardId;
    const card = visible.find(item => item.id === id);
    if (!card) return;
    event.preventDefault();
    event.stopPropagation();
    setPreviewCard(card);
  }

  function nextPage() {
    setPage(current => current + 1);
    setOpened([]);
  }

  return <div className="card-backdrop draw-backdrop" role="dialog" aria-modal="true" aria-label="抽卡揭晓">
    <div className="draw-dialog">
      <div className="draw-header"><h2>{cards.length === 1 ? '单抽' : '开包'} {cards.length > 10 && `${page + 1} / ${Math.ceil(cards.length / 10)}`}</h2><div><button onClick={onDrawAgain} disabled={!canDrawAgain} title={canDrawAgain ? '再消耗 10 次抽卡机会' : '抽卡次数不足或卡包为空'}>再抽十连</button><button onClick={() => { if (sound) audio.current?.pause(); setSound(value => !value); }} aria-pressed={sound}>{sound ? '声音开' : '声音关'}</button><button onClick={onClose}>关闭</button></div></div>
      <div onClickCapture={previewOpenedCard}>
        <CardPack key={page} cards={shown} opened={opened} onOpen={reveal} onDone={hasNext ? nextPage : undefined}
          rarities={rarities} theme={theme} effects={effects}
          labels={{ tear: '打开卡包', flip: '翻开卡牌', done: hasNext ? '查看下一组' : '完成开包', replay: '重看开包', hint: state => `已翻开 ${state.total - state.left} / ${state.total} 张` }}
          renderFace={card => <div className="draw-face" data-card-id={card.id}>
            <img src={`/cards/effects/${card.wallpaperId}/${effectOfCard(card)}.png`} onError={event => { if (!event.currentTarget.dataset.fallback) { event.currentTarget.dataset.fallback = '1'; event.currentTarget.src = wallpaperUrl(card.wallpaperId, 'preview.gif'); } }} alt=""/>
            <strong>{card.rarity}</strong><span>{card.line}</span>
          </div>}/>
      </div>
    </div>
    {previewCard && <CardPreview key={previewCard.id} rarity={previewCard.rarity} card={previewCard} drawn={!previewCard.duplicate} fragment={previewCard.duplicate} characters={characters} onClose={() => setPreviewCard(null)} onBack={() => setPreviewCard(null)}/>}
  </div>;
}
