import React, { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { Check, Gift, Play, X } from 'lucide-react';

export function TaskCelebration({ reward, video, loading, playBlocked, onPlay, onBlocked, onVideoError, onClose }) {
  const canvas = useRef(null);
  const player = useRef(null);
  const [readyReward, setReadyReward] = useState(null);
  const { title, before, after, earned, petEarned = 0, milestone, label, quote, videoDelay, bonuses = [] } = reward;
  const canPlayVideo = !videoDelay || readyReward === reward;

  useEffect(() => {
    if (!videoDelay) return;
    const timer = setTimeout(() => setReadyReward(reward), videoDelay);
    return () => clearTimeout(timer);
  }, [reward, videoDelay]);

  useEffect(() => {
    const celebrate = confetti.create(canvas.current, { resize: true, disableForReducedMotion: true });
    const colors = ['#a98cff', '#78f2cd', '#ffd288', '#f9a9d5', '#f6f2ff'];
    for (const side of [-1, 1]) {
      celebrate({
        particleCount: milestone ? 64 : 36,
        angle: 90 - side * 42,
        spread: 58,
        startVelocity: milestone ? 42 : 33,
        gravity: 0.85,
        scalar: 0.85,
        ticks: 145,
        colors,
        origin: { x: side < 0 ? 0.16 : 0.84, y: 0.55 },
      });
    }
    return () => celebrate.reset();
  }, [reward, milestone]);

  const percent = progress => progress.total ? 100 * progress.done / progress.total : 0;

  return <div className="reward-backdrop">
    <section className="reward-dialog" role="dialog" aria-modal="true" aria-labelledby="reward-title"
      onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
      <header className="reward-hero">
        <button className="icon-button reward-close" autoFocus onClick={onClose} aria-label="关闭庆祝"><X size={19}/></button>
        <div className="reward-medal"><Check size={34} strokeWidth={2.6}/></div>
        <div className="reward-copy">
          <span className="reward-kicker">{milestone || label || '任务完成'}</span>
          <h2 id="reward-title">{title || '未命名任务'}</h2>
          {earned > 0 && <span className="reward-earned"><Gift size={15}/> 获得 {earned} 次抽卡机会</span>}
          {petEarned > 0 && <span className="reward-earned">🐧 元宝 +{petEarned}</span>}
        </div>
        {after && <div className="reward-progress">
          <div>总目标进度</div>
          <div className="reward-meter" role="progressbar" aria-label="总目标进度" aria-valuenow={Math.round(percent(after))}>
            <i style={{ '--reward-from': `${percent(before)}%`, '--reward-to': `${percent(after)}%` }}/>
          </div>
        </div>}
        {bonuses.length > 0 && <ul className="reward-bonuses" aria-label="额外学习奖励">
          {bonuses.map(bonus => <li key={bonus.id}>
            <strong>{bonus.label}</strong>
            {bonus.draws > 0 && <span> +{bonus.draws} 抽</span>}
            {bonus.card && <span> · {bonus.card.rarity} {bonus.characterName || '卡牌'}（{bonus.card.effect}）</span>}
            {bonus.fragment && <span> · {bonus.fragment} 碎片 +1</span>}
          </li>)}
        </ul>}
        {quote && <p className="reward-quote"><span>{quote.text}</span><cite>—— {quote.author}</cite></p>}
      </header>
      <div className="reward-media">
        {video && canPlayVideo ? <video ref={player} key={video} src={video} controls autoPlay onEnded={onClose} onError={onVideoError}
          onPlay={onPlay} onLoadedData={event => event.currentTarget.play().catch(onBlocked)}/>
          : <p role="status">{loading ? '正在寻找随机奖励视频…' : video ? '提醒铃响完后播放奖励视频' : '暂无可播放的奖励视频'}</p>}
        <div className="reward-actions">
          {video && canPlayVideo && playBlocked && <button onClick={() => player.current?.play().catch(onBlocked)}><Play size={16}/> 播放奖励视频</button>}
          <button className="reward-continue" onClick={onClose}>{video || loading ? '跳过视频，继续' : '继续'}</button>
        </div>
      </div>
    </section>
    <canvas ref={canvas} className="reward-confetti" aria-hidden="true"/>
  </div>;
}
