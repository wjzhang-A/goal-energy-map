import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Coins, Heart, Sparkles, X } from 'lucide-react';
import { EnergyCount } from './EnergyCount.jsx';
import { PET_SHOP, petStatus, settlePet } from './pet.js';

const atlases = new Map();
function atlas(name) {
  if (!atlases.has(name)) atlases.set(name, Promise.all([
    fetch(`/pets/qq/${name}.json`).then(r => { if (!r.ok) throw Error('动画图集不可用'); return r.json(); }),
    new Promise((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = reject; image.src = `/pets/qq/${name}.png`; }),
  ]).catch(error => { atlases.delete(name); throw error; }));
  return atlases.get(name);
}
export function PetSprite({ action = 'zayan', studying = false, grumpy = false, decorations = [], onClick }) {
  const canvas = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true, raf = 0;
    setFailed(false);
    atlas(action).then(([data, image]) => {
      if (!alive) return;
      const context = canvas.current.getContext('2d');
      const frames = Object.entries(data.frames).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([, item]) => item);
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let started = performance.now();
      const paint = now => {
        if (!alive) return;
        const item = frames[reduce ? 0 : Math.floor(Math.max(0, now - started) / 85) % frames.length];
        const f = item.frame, src = item.spriteSourceSize;
        context.clearRect(0, 0, 280, 280);
        context.drawImage(image, f.x, f.y, f.w, f.h, (src?.x ?? 0) * 2, (src?.y ?? 0) * 2, f.w * 2, f.h * 2);
        if (!reduce && !document.hidden) raf = requestAnimationFrame(paint);
      };
      const visible = () => { cancelAnimationFrame(raf); if (!document.hidden) { started = performance.now(); paint(started); } };
      document.addEventListener('visibilitychange', visible);
      canvas.current._cleanup = () => document.removeEventListener('visibilitychange', visible);
      paint(started);
    }).catch(() => { if (alive) setFailed(true); });
    const element = canvas.current;
    return () => { alive = false; cancelAnimationFrame(raf); element?._cleanup?.(); };
  }, [action]);
  return <button type="button" className={`pet-sprite ${studying ? 'studying' : ''} ${grumpy ? 'grumpy' : ''}`} onClick={onClick} aria-label="陪企鹅玩一会儿">
    <canvas ref={canvas} width="280" height="280" aria-label="经典 QQ 企鹅动画"/>
    {decorations.includes('ribbon') && <span className="pet-ribbon" aria-label="星星胸针">⭐</span>}
    {decorations.includes('crown') && <span className="pet-crown" aria-label="小皇冠">👑</span>}
    {studying && <span className="pet-study-bubble">一起学习中 ✎</span>}
    {failed && <span className="pet-load-error">动画加载失败，请刷新重试</span>}
  </button>;
}
export function PetCompanion({ pet, now, studying, onBuy, celebration }) {
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [action, setAction] = useState(null);
  const [message, setMessage] = useState('一起赚元宝，给我买点好吃的吧。');
  useEffect(() => { if (celebration?.startsWith('task:') || celebration?.startsWith('focus:')) { setMessage('做得好！又向目标前进了一步！'); setAction('xiuxian'); } }, [celebration]);
  useEffect(() => { if (!action) return; const timer = setTimeout(() => setAction(null), 5500); return () => clearTimeout(timer); }, [action, celebration]);
  if (!pet) return null;
  const current = settlePet(pet, new Date(now).toISOString());
  const level = 1 + Math.floor(current.growth / 60);
  function buy(id) {
    if (onBuy(id)) { setAction(PET_SHOP[id].action); setMessage(`谢谢你！${PET_SHOP[id].name}收到啦。`); }
    else setMessage('元宝不足，或者这次护理已经完成啦。');
  }
  return <aside className={`pet-dock ${minimized ? 'minimized' : ''}`} aria-label="企鹅伙伴">
    {minimized ? <button className="pet-restore" onClick={() => setMinimized(false)}>🐧 企鹅伙伴 · {current.coins} 元宝</button> : <>
      {open && <section className="pet-care" aria-label="企鹅照顾面板">
        <header><strong>企鹅的生活</strong><button aria-label="关闭照顾面板" onClick={() => setOpen(false)}><X size={16}/></button></header>
        <div className="pet-level"><span>Lv.{level} · 成长 {current.growth}</span><span><Heart size={12}/> {current.bond}</span></div>
        {[[current.hunger, '饱食'], [current.clean, '清洁'], [current.mood, '心情']].map(([value, label]) => <div className="pet-stat" key={label}><span>{label}</span><meter aria-label={label} min="0" max="100" value={value}/><b>{Math.round(value)}</b></div>)}
        {current.neglect > 0 && <p className="pet-penalty">{petStatus(current)} · 恢复专注 {Math.floor(current.recoverySeconds / 60)}/{current.neglect === 1 ? 15 : 30} 分钟{current.neglect >= 2 && !current.played ? '，还需陪玩' : ''}{current.neglect >= 3 && !current.cared ? '，还需护理包' : ''}。基础收入和已有成长保留。</p>}
        <div className="pet-shop">{Object.entries(PET_SHOP).map(([id, item]) => <button key={id} disabled={current.coins < item.price || level < (item.level ?? 1) || (item.permanent && current.decorations?.includes(id)) || (id === 'care' && (current.neglect < 3 || current.cared))} onClick={() => buy(id)}><strong>{item.name}<span>{item.permanent && current.decorations?.includes(id) ? '已拥有' : `${item.price} 元宝`}</span></strong><small>{item.description}</small></button>)}</div>
        <details className="pet-rules"><summary>收入与照顾规则</summary><p>初次领养赠 30 元宝。专注每分钟 +1 元宝，零头结转；末级任务首次完成 +10 元宝、+5 成长，任务元宝每日最多 30。历史记录不补发。</p><p>饱食每小时 −2，清洁、心情每小时 −1；单次离线最多扣 24 小时，最低为 5。累计专注每分钟 +1 成长；状态良好时每 5 分钟额外 +1。</p><p>有效专注累计 10 分钟刷新陪伴时间。离开 36 小时会想你；72 小时闹别扭，需专注和陪玩；7 天需护理包。同次疏于照顾只需一份护理，不死亡、不扣等级。</p></details>
        <details className="pet-ledger"><summary>最近元宝记录</summary>{current.transactions.slice(-8).reverse().map(entry => <div key={entry.id}><span>{entry.label}</span><b>{entry.coins > 0 ? '+' : ''}{entry.coins}</b></div>)}</details>
        <a className="pet-source" href="https://github.com/ice-cream-headache/ice-cream-headache.github.io" target="_blank" rel="noreferrer">QQ 宠物动画来源 · 社区复刻</a>
      </section>}
      <div className="pet-caption" role="status">{studying ? '你认真学习，我乖乖陪你。' : current.neglect ? petStatus(current) : message}</div>
      <PetSprite action={action ?? 'zayan'} studying={studying} grumpy={current.neglect >= 2} decorations={current.decorations} onClick={() => { setAction('xiuxian'); setMessage('嘿嘿，再陪我玩一会儿吧！'); }}/>
      <div className="pet-toolbar"><button onClick={() => setOpen(!open)} aria-expanded={open}><Coins size={15}/><EnergyCount value={current.coins}/> 元宝 · 照顾</button><button onClick={() => setMinimized(true)} aria-label="收起企鹅伙伴"><ChevronDown size={17}/></button></div>
    </>}
  </aside>;
}
