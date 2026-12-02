import React, { useState } from 'react';
import { CalendarDays, ChevronDown, ChevronRight, Star } from 'lucide-react';

export function StarredTasks({ tasks, selectedId, onLocate, onUnstar }) {
  const [collapsed, setCollapsed] = useState(false);
  if (!tasks.length) return null;

  function toggleCollapsed() {
    setCollapsed(value => !value);
  }

  return <section className="starred-rack" aria-label="星标任务">
    <button type="button" className="starred-rack-toggle" aria-expanded={!collapsed}
      aria-controls="starred-task-photos" onClick={toggleCollapsed}>
      {collapsed ? <ChevronRight size={14}/> : <ChevronDown size={14}/>}
      <Star size={14} fill="currentColor"/> 星标任务 <span>{tasks.length}</span>
    </button>
    {!collapsed && <div className="starred-photos" id="starred-task-photos" tabIndex={0} aria-label="横向浏览星标任务">
      {tasks.map(task => <article key={task.id} className={`starred-photo ${selectedId === task.id ? 'selected' : ''}`}>
        <span className="starred-photo-clip" aria-hidden="true"/>
        <button type="button" className="starred-photo-content" onClick={() => onLocate(task.id)}
          title="点击定位到画布中的任务"
          aria-label={`定位星标任务：${task.title || '未命名任务'}`}>
          <strong>{task.title || '未命名任务'}</strong>
          {task.due && <time dateTime={task.due}><CalendarDays size={12}/>{task.due}</time>}
        </button>
        <button type="button" className="starred-photo-remove" aria-label={`取消星标：${task.title || '未命名任务'}`}
          title="取消星标" onClick={() => onUnstar(task.id)}><Star size={13} fill="currentColor"/></button>
      </article>)}
    </div>}
  </section>;
}
