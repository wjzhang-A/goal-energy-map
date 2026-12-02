import React, { useLayoutEffect, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import { PetSprite } from './PetCompanion.jsx';

export function FocusControls({ focus, onBegin, onPause, onEnd, children }) {
  return <div className="focus-controls">
    {focus?.startedAt
      ? <button type="button" onClick={onPause}>暂停</button>
      : <button type="button" onClick={onBegin}>{focus ? '继续' : '开始'}</button>}
    {focus && <button type="button" onClick={onEnd}>结束</button>}
    {children}
  </div>;
}

export function FocusView({ focus, taskTitle, countdown, pet, onBegin, onPause, onEnd, onExit }) {
  const dialogRef = useRef(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return <dialog ref={dialogRef} className="focus-view" aria-labelledby="focus-view-title"
    onCancel={event => { event.preventDefault(); onExit(); }}>
    <div className="focus-view-layout">
      <button type="button" className="focus-view-back" onClick={onExit}><ArrowLeft size={17}/> 返回导图</button>
      <div className="focus-view-content">
        <p className="focus-view-status">{focus.startedAt ? '专注中' : '已暂停'}</p>
        <h1 id="focus-view-title">{taskTitle || '自由专注'}</h1>
        <div className="focus-view-clock" role="timer" aria-label="番茄钟剩余时间">{countdown}</div>
        <FocusControls focus={focus} onBegin={onBegin} onPause={onPause} onEnd={onEnd}/>
        <div className="focus-view-pet"><PetSprite studying={!!focus.startedAt} decorations={pet?.decorations}/><p>企鹅陪你一起专注 · 元宝 {pet?.coins ?? 0}</p></div>
      </div>
    </div>
  </dialog>;
}
