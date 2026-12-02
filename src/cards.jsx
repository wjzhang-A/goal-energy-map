import { wallpaperUrl } from './runtime.js';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Bookmark, ChevronDown, ChevronLeft, ChevronRight, Maximize, Star, Trash2, X } from 'lucide-react';
import { createHoloCard } from '@kongyo2/cards-css';
import { CHARACTERS, effectOfCard, EXCHANGE, RARITIES } from './collection.js';
import { missingEffects } from './albumModel.js';

function Overlay({ children, onClose, label, className = '', dialogRef, onScroll }) {
  useEffect(() => {
    const onKeyDown = event => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);
  return <div className="card-backdrop" onClick={onClose}><div ref={dialogRef} onScroll={onScroll} className={`card-dialog ${className}`} role="dialog" aria-modal="true" aria-label={label} onClick={event => event.stopPropagation()}><button className="icon-button card-close" onClick={onClose} aria-label="关闭"><X size={19}/></button>{children}</div></div>;
}

export function LiveCard({ rarity, effect, wallpaperId, characters = CHARACTERS }) {
  const host = useRef(null);
  const tier = RARITIES.find(item => item.code === rarity) ?? RARITIES.at(-1);
  const foil = effect ?? tier.effects[0][0];
  useEffect(() => {
    const card = createHoloCard({
      content: doc => {
        const frame = doc.createElement('iframe');
        frame.src = wallpaperUrl(wallpaperId);
        frame.title = `${characters.find(item => item.id === wallpaperId)?.name ?? '动态'}壁纸`;
        frame.setAttribute('allow', "autoplay 'none'");
        return frame;
      },
      effect: foil,
      textureSeed: 42,
      className: `rarity-${tier.code.toLowerCase()}`,
      aspectRatio: 16 / 9,
      glow: tier.glow,
      visual: { shineOpacity: 0.65, glareOpacity: 0.45 },
    });
    host.current.append(card.element);
    const observer = new ResizeObserver(() => host.current?.style.setProperty('--wallpaper-scale', String(host.current.clientWidth / 1024)));
    observer.observe(host.current);
    return () => { observer.disconnect(); card.destroy(); card.element.remove(); };
  }, [rarity, foil, wallpaperId]);
  return <div className="card-stage live-card-stage expanded" data-rarity={rarity} data-effect={foil} ref={host}/>;
}

export function CardPreview({ rarity, effect, wallpaperId, card, drawn, fragment = false, onClose, onBack, characters = CHARACTERS, mystery = false }) {
  const [fullscreen, setFullscreen] = useState(false);
  const fullscreenRef = useRef(null);
  useEffect(() => {
    if (!fullscreen) return;
    fullscreenRef.current?.requestFullscreen?.().catch(() => {});
    const changed = () => { if (!document.fullscreenElement) setFullscreen(false); };
    document.addEventListener('fullscreenchange', changed);
    return () => { document.removeEventListener('fullscreenchange', changed); if (document.fullscreenElement === fullscreenRef.current) document.exitFullscreen().catch(() => {}); };
  }, [fullscreen]);
  const tier = RARITIES.find(item => item.code === rarity) ?? RARITIES.at(-1);
  const foil = card ? effectOfCard(card) : effect ?? tier.effects[0][0];
  const effectName = tier.effects.find(([name]) => name === foil)?.[1] ?? foil;
  const character = characters.find(item => item.id === (card?.wallpaperId ?? wallpaperId)) ?? characters[0];
  return <Overlay onClose={fullscreen ? () => setFullscreen(false) : onClose} label="动态闪卡预览" className={`live-card-dialog rarity-${tier.code.toLowerCase()}`}>
    {mystery && <button className="card-size-button card-fullscreen" onClick={() => setFullscreen(true)} aria-label="全屏播放"><Maximize size={15}/> 全屏</button>}
    {onBack && <button className="card-back" onClick={onBack}><ChevronLeft size={15}/> 返回</button>}
    <span className="eyebrow">{mystery ? '神秘卡 · 互动壁纸' : fragment ? `重复卡 · ${tier.code} 碎片 +1` : drawn ? '宝箱开启 · 获得卡牌' : '动态闪卡'}</span>
    <h2><span className="rarity-label">{tier.code}</span> {character.name}</h2>
    <p>{mystery ? '已集齐全部闪面，点击画面与壁纸互动' : `${foil === 'none' ? '原画无闪面' : `${effectName}闪面`} · ${fragment ? '已转换为碎片' : drawn ? `已收入${character.pack}图册` : '移动鼠标查看转动与反光'}`}</p>
    {drawn && <div className="draw-burst" aria-hidden="true">✦</div>}
    {mystery ? <iframe className="mystery-frame" src={wallpaperUrl(character.id)} title={`${character.name}互动壁纸`} allow="autoplay"/> : <LiveCard rarity={tier.code} effect={foil} wallpaperId={character.id} characters={characters}/>}
    <small>1024 × 576 实时渲染</small>
    {mystery && fullscreen && <div className="fullscreen-card" ref={fullscreenRef}><button onClick={() => setFullscreen(false)} aria-label="退出全屏"><X/></button><iframe src={wallpaperUrl(character.id)} title={`${character.name}全屏互动壁纸`} allow="autoplay"/></div>}
    {card?.obtainedAt && <small>获得时间：{new Date(card.obtainedAt).toLocaleString('zh-CN')}</small>}
  </Overlay>;
}

export function Album({ cards, fragments = {}, characters = CHARACTERS, packs, onManage, onClose, onSelect, onDelete, onExchange, onStar, onBookmark, view, setView, scrollRef }) {
  const { expanded, redeemableExpanded = {}, query = '', filter = 'all', showArchived = false } = view;
  const visiblePacks = packs.filter(item => showArchived || !item.archived);
  const pack = visiblePacks.some(item => item.name === view.pack) ? view.pack : visiblePacks[0]?.name;
  const [deleting, setDeleting] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [selectedPacks, setSelectedPacks] = useState([]);
  const dialogRef = useRef(null);
  useLayoutEffect(() => { if (dialogRef.current) dialogRef.current.scrollTop = scrollRef.current; }, []);
  const term = query.trim().toLowerCase();
  const byPerson = Map.groupBy(cards, card => card.wallpaperId);
  const scopedPacks = new Set(term || filter === 'starred' || filter === 'bookmarked' ? visiblePacks.map(item => item.name) : [pack]);
  const people = characters.filter(item => scopedPacks.has(item.pack) && item.name.toLowerCase().includes(term))
    .map(character => {
      const owned = byPerson.get(character.id) ?? [];
      return { character, owned, count: new Set(owned.map(effectOfCard)).size, ...missingEffects(owned, fragments) };
    })
    .filter(item => filter === 'starred' ? item.character.favorite : filter === 'bookmarked' ? item.character.bookmarked : filter === 'redeemable' ? item.redeemable.size > 0 : filter === 'almost' ? item.missing > 0 && item.missing <= 2 : true);
  const expandedField = filter === 'redeemable' ? 'redeemableExpanded' : 'expanded';
  const isExpanded = id => filter === 'redeemable' ? redeemableExpanded[id] !== false : !!expanded[id];
  const setExpanded = change => setView(current => ({ ...current, [expandedField]: change(current[expandedField] ?? {}) }));
  const selectedCount = characters.filter(item => selectedIds.includes(item.id) || selectedPacks.includes(item.pack)).length;
  const toggle = (setItems, value) => setItems(current => current.includes(value) ? current.filter(item => item !== value) : [...current, value]);
  function resetDelete() { setDeleting(false); setSelectedIds([]); setSelectedPacks([]); }
  async function confirmDelete() {
    if (selectedCount && await onDelete({ ids: selectedIds, packs: selectedPacks })) resetDelete();
  }
  function offerExchange(character, tier, effect, name) {
    const cost = EXCHANGE[tier];
    const balance = fragments[tier] ?? 0;
    if (balance < cost) return window.alert(`${tier} 碎片 ${balance}/${cost}，还差 ${cost - balance} 个`);
    if (window.confirm(`使用 ${cost} 个 ${tier} 碎片兑换「${character.name} · ${name}」？`)) onExchange(character.id, tier, effect);
  }

  return <Overlay onClose={onClose} label="卡牌图册" className="album-dialog" dialogRef={dialogRef} onScroll={event => { scrollRef.current = event.currentTarget.scrollTop; }}>
    <button className={`icon-button album-trash ${deleting ? 'active' : ''}`} aria-label={deleting ? '退出删除选择' : '选择要删除的人物或卡包'}
      title="删除人物或卡包" onClick={() => deleting ? resetDelete() : setDeleting(true)}><Trash2 size={18}/></button>
    <div className="album-banner">
      <span className="album-banner-icon"><BookOpen size={25}/></span>
      <div><h2>卡牌图册</h2><p>{cards.length} 张收藏 · {characters.length} 位人物</p></div>
    </div>
    <div className="album-filter">
      <input aria-label="搜索收藏人物" value={query} placeholder="搜索人物" onChange={event => setView(current => ({ ...current, query: event.target.value }))}/>
      <select aria-label="收藏筛选" value={filter} onChange={event => setView(current => ({ ...current, filter: event.target.value }))}>
        <option value="all">全部收藏</option><option value="starred">只看星标人物</option><option value="bookmarked">只看收藏标记人物</option><option value="redeemable">只看可兑换</option><option value="almost">只差 1–2 张神秘卡闪面</option>
      </select>
      <button onClick={onManage}>管理图册</button>
    </div>
    <div className="album-packs">{visiblePacks.map(item => <div className="album-pack-option" key={item.id}>
      {deleting && <input type="checkbox" aria-label={`选择${item.name}卡包`} checked={selectedPacks.includes(item.name)}
        disabled={!characters.some(person => person.pack === item.name)} onChange={() => toggle(setSelectedPacks, item.name)}/>}
      <button className={item.name === pack ? 'active' : ''} onClick={() => {
        scrollRef.current = 0;
        setView(current => ({ ...current, pack: item.name, query: '', filter: 'all' }));
        if (dialogRef.current) dialogRef.current.scrollTop = 0;
      }}>{item.name}{item.archived && '（归档）'}<span>{characters.filter(person => person.pack === item.name).length} 人物</span></button>
    </div>)}</div>
    <div className="album-tools">
      <button onClick={() => setExpanded(current => ({ ...current, ...Object.fromEntries(people.map(({ character }) => [character.id, false])) }))}>全部折叠</button>
      <button onClick={() => setExpanded(current => ({ ...current, ...Object.fromEntries(people.map(({ character }) => [character.id, true])) }))}>全部展开</button>
      {packs.some(item => item.archived) && <button aria-pressed={showArchived} onClick={() => setView(current => ({ ...current, showArchived: !showArchived }))}>{showArchived ? '隐藏归档卡包' : '显示归档卡包'}</button>}
      {deleting && <><span>已选 {selectedCount} 位人物</span><button className="danger" disabled={!selectedCount} onClick={confirmDelete}>确定删除</button><button onClick={resetDelete}>取消</button></>}
    </div>
    {!people.length && <p role="status">没有符合条件的人物。</p>}
    {people.map(({ character, owned, count, missing, redeemable }) => <section key={character.id} className="album-character">
      <div className="album-character-row">
        {deleting && <input type="checkbox" aria-label={`选择${character.name}`} checked={selectedPacks.includes(character.pack) || selectedIds.includes(character.id)}
          disabled={selectedPacks.includes(character.pack)} onChange={() => toggle(setSelectedIds, character.id)}/>}
        <button type="button" className={`album-star ${character.favorite ? 'active' : ''}`} aria-label={`${character.favorite ? '取消星标' : '星标'} ${character.name}`} aria-pressed={!!character.favorite} onClick={() => onStar(character.id)}><Star size={18} fill={character.favorite ? 'currentColor' : 'none'}/></button>
        <button type="button" className={`album-bookmark ${character.bookmarked ? 'active' : ''}`} aria-label={`${character.bookmarked ? '取消收藏标记' : '收藏标记'} ${character.name}`} aria-pressed={!!character.bookmarked} onClick={() => onBookmark(character.id)}><Bookmark size={18} fill={character.bookmarked ? 'currentColor' : 'none'}/></button>
        <button className="album-character-head" aria-expanded={isExpanded(character.id)} onClick={() => setExpanded(current => ({ ...current, [character.id]: !isExpanded(character.id) }))}>
          {isExpanded(character.id) ? <ChevronDown size={17}/> : <ChevronRight size={17}/>}
          {character.cover && <img className="album-character-cover" src={character.cover} alt=""/>}
          <strong>{character.name}</strong>{term && <small>{character.pack}</small>}
          <span className="album-person-progress">
            {count} / 15 已解锁
            <i aria-hidden="true" style={{ '--card-progress': `${count / 15 * 100}%` }}/>
          </span>
        </button>
      </div>
      {isExpanded(character.id) && <>
        {RARITIES.map(tier => {
          const effects = filter === 'redeemable' ? tier.effects.filter(([effect]) => redeemable.has(effect)) : tier.effects;
          if (!effects.length) return null;
          return <div key={tier.code} className={`tier-group rarity-${tier.code.toLowerCase()}`}>
            <h3>{tier.code}</h3>
            <div className="tier-grid">{effects.map(([effect, name]) => {
              const copies = owned.filter(card => card.rarity === tier.code && effectOfCard(card) === effect);
              const image = `/cards/effects/${character.id}/${effect}.png`;
              if (copies.length) return <button key={effect} className="tier-choice album-owned" onClick={() => onSelect(copies.at(-1))}>
                <img loading="lazy" src={image} onError={event => {
                  const img = event.currentTarget;
                  if (img.dataset.fallback) img.style.visibility = 'hidden';
                  else { img.dataset.fallback = '1'; img.src = character.cover || wallpaperUrl(character.id, 'preview.gif'); }
                }} alt={`${name}卡面`}/>
                <span><strong>{name}</strong><small>已拥有 {copies.length} 张</small></span>
              </button>;
              const caption = <><div className="locked-placeholder"/><span><strong>{name}</strong>
                <small>{EXCHANGE[tier.code] ? `未获得 · 碎片 ${fragments[tier.code] ?? 0}/${EXCHANGE[tier.code]}` : '未获得'}</small></span></>;
              return EXCHANGE[tier.code]
                ? <button key={effect} className="tier-choice album-locked" aria-label={`${character.short} ${tier.code} ${name} 未获得，可用碎片兑换`}
                    onClick={() => offerExchange(character, tier.code, effect, name)}>{caption}</button>
                : <div key={effect} className="tier-choice album-locked">{caption}</div>;
            })}</div>
          </div>;
        })}
        {filter !== 'redeemable' && <button className="mystery-button" disabled={missing > 0}
          onClick={() => onSelect({ wallpaperId: character.id, rarity: 'UR', effect: 'none', mystery: true })}>
          神秘卡 · {missing === 0 ? '已解锁' : `还差 ${missing} 种闪面`}
        </button>}
      </>}
    </section>)}
  </Overlay>;
}
