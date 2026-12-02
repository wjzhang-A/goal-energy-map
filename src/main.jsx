import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ReactFlow, Controls, Handle, Position, ReactFlowProvider, useReactFlow, useNodesInitialized } from '@xyflow/react';
import { flextree } from 'd3-flextree';
import { Plus, Check, CalendarDays, ChevronRight, ChevronDown, Target, Sparkles, X, Focus, RotateCcw, Timer, Gift, BookOpen, Sun, Moon, Sprout, Minus, Star } from 'lucide-react';
import { addChild, childrenOf, deleteTask, finishTask, progressOf, revealTask } from './model.js';
import { collectionOf, completeFocus, drawCards, exchangeCard, focusDayTotals, focusStats, migrateCollection, PITY, STAR_PITY, STAR_POOL, starredPoolPeople, CHARACTERS, PACKS } from './collection.js';
import { awardFocusRewards, DAILY_MINUTES, focusRewardStatus, STREAK_TIERS, WEEKEND_TIERS } from './focusRewards.js';
import { Album, CardPreview } from './cards.jsx';
import { AlbumManager } from './AlbumManager.jsx';
import { albumPacks, savePack, savePerson } from './albumModel.js';
import { DrawReveal } from './DrawReveal.jsx';
import { TaskCelebration } from './TaskCelebration.jsx';
import { PetCompanion } from './PetCompanion.jsx';
import { buyPetItem, newPet, rewardPetFocus, rewardPetTask, settlePet } from './pet.js';
import { useAnimatedMap } from './useAnimatedMap.js';
import { StarredTasks } from './StarredTasks.jsx';
import { FocusControls, FocusView } from './FocusView.jsx';
import { celebrationQuote } from './celebrationQuotes.js';
import { createCanvas, migrateCanvases, switchCanvas, syncCanvas } from './canvases.js';
import '@xyflow/react/dist/style.css';
import '@kongyo2/cards-css/styles.css';
import '@react-cards-opening/ui/styles.css';
import './style.css';
import './themes.css';
import './refresh.css';
import './pet.css';
import SpotlightCard from './reactbits/SpotlightCard.jsx';
import ShinyText from './reactbits/ShinyText.jsx';
import AnimatedContent from './reactbits/AnimatedContent.jsx';
import DotGrid from './reactbits/DotGrid.jsx';
import ClickSpark from './reactbits/ClickSpark.jsx';
import { EnergyCount } from './EnergyCount.jsx';

const uid = () => crypto.randomUUID();
const themeStorageKey = 'goal-energy-map:theme';
const drawModeStorageKey = 'goal-energy-map:draw-mode';
function restoreTheme() {
  try { return localStorage.getItem(themeStorageKey) === 'night' ? 'night' : 'morning'; }
  catch { return 'morning'; }
}
function restoreDrawMode() {
  try {
    const mode = localStorage.getItem(drawModeStorageKey);
    return mode === 'starred' || mode === 'pack' ? mode : null;
  }
  catch { return null; }
}
const viewportStorageKey = 'goal-energy-map:canvas-viewport';
function restoreViewport(id = 'original') {
  try {
    const viewport = JSON.parse(localStorage.getItem(`${viewportStorageKey}:${id}`) ?? (id === 'original' ? localStorage.getItem(viewportStorageKey) : null));
    return viewport && [viewport.x, viewport.y, viewport.zoom].every(Number.isFinite) && viewport.zoom >= 0.3 && viewport.zoom <= 1.6
      ? viewport : null;
  } catch { return null; }
}
function saveViewport(id, _event, viewport) {
  try { localStorage.setItem(`${viewportStorageKey}:${id}`, JSON.stringify(viewport)); }
  catch { /* The canvas remains usable when browser storage is unavailable. */ }
}
const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const initial = () => ({ nodes: [{ id: uid(), parentId: null, title: '我的终极目标', kind: 'goal', due: '', done: false, completedAt: null, rewardedAt: null, collapsed: false }], events: [], celebrationIndex: 0, collection: { focusSeconds: 0, keys: 0, cards: [] } });

function GoalNode({ data }) {
  const { item, progress, selected, onSelect, onToggle, onCollapse, hasChildren, pulse, awaitingImpact, editingId, onEditStart, onEditSave, onEditCancel } = data;
  const titleInput = useRef(null);
  const sparks = useRef(null);
  useEffect(() => { if (pulse) sparks.current?.spark(); }, [pulse]);
  const cancelled = useRef(false);
  useEffect(() => {
    if (editingId !== item.id) return;
    cancelled.current = false;
    const focus = () => {
      const input = titleInput.current;
      const active = document.activeElement;
      if (!input || active === input || (active !== document.body && !active?.classList.contains('react-flow__node'))) return;
      input.focus({ preventScroll: true });
      input.select();
    };
    const frame = requestAnimationFrame(focus);
    const soon = setTimeout(focus, 0);
    const timer = setTimeout(focus, 180);
    return () => { cancelAnimationFrame(frame); clearTimeout(soon); clearTimeout(timer); };
  }, [editingId, item.id]);
  const complete = progress.done === progress.total && progress.total > 0 && !awaitingImpact;
  const size = Math.min(320, 188 + Math.log2(progress.total + 1) * 24);
  return <SpotlightCard theme={data.theme === 'night' ? 'dark' : 'light'} spotlightColor={data.theme === 'night' ? '#c4a5ff' : '#8660bc'} intensity={0.48} proximity={0} borderGlow={0.8} className={`goal-node ${item.kind} ${complete ? 'complete' : ''} ${selected ? 'selected' : ''} ${pulse ? 'pulsing' : ''}`} data-branch={data.tone} style={{ width: size }} onClick={() => onSelect(item.id)} onDoubleClick={event => { event.stopPropagation(); if (!event.target.closest('button,input')) onEditStart(item.id); }}>
    <Handle type="target" position={Position.Left} className="invisible-handle" />
    <div className="node-count" aria-label={`完成 ${progress.done} 项，共 ${progress.total} 项`}><EnergyCount value={progress.done}/><span>/{progress.total}</span></div>
    <AnimatedContent trigger="mount" distance={12} direction="horizontal" duration={0.3} className="node-content">
      <div className="node-top"><span className="node-kind">{item.starred && <Star className="node-star" size={13} fill="currentColor" aria-label="星标任务"/>}{complete && <Check size={13}/>} {item.kind === 'goal' ? '终极目标' : item.kind === 'stage' ? '阶段目标' : ''}</span></div>
      {editingId === item.id ? <input ref={titleInput} className="node-title-input nodrag" aria-label="编辑任务名称" defaultValue={item.title} onClick={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()} onKeyDown={event => { if (event.isComposing || event.nativeEvent.isComposing) return; if (event.key === 'Enter') event.currentTarget.blur(); if (event.key === 'Escape') { cancelled.current = true; onEditCancel(); } }} onBlur={event => { if (!cancelled.current) onEditSave(item.id, event.currentTarget.value); }}/> : <div className="node-title">{item.title}</div>}
      {item.due && <div className="node-due"><CalendarDays size={12}/>{item.due}</div>}
    </AnimatedContent>
    {hasChildren && <button className="collapse nodrag" onClick={event => { event.stopPropagation(); onCollapse(item.id); }} aria-label={item.collapsed ? '展开' : '折叠'} title={item.collapsed ? '展开' : '折叠'}>{item.collapsed ? <ChevronRight size={22}/> : <ChevronDown size={22}/>}</button>}
    {!hasChildren && item.kind !== 'goal' && <button className={`node-check nodrag ${item.done ? 'checked' : ''}`} onClick={event => { event.stopPropagation(); onToggle(item.id); }} title={item.done ? '撤销完成' : '完成任务'}><Check size={16}/></button>}
    {pulse && item.done && <ClickSpark ref={sparks} className="node-completion-sparks" sparkColor={['#b395e5', '#7abbac']} sparkRadius={75} sparkSize={12} sparkCount={14} shape="star" duration={750}/>}
    <Handle type="source" position={Position.Right} className="invisible-handle" />
  </SpotlightCard>;
}

const nodeTypes = { goal: GoalNode };

function FocusStats({ stats, canvases, canvasId, onCanvasChange }) {
  const format = seconds => `${Math.floor(seconds / 3600)} 小时 ${Math.floor(seconds % 3600 / 60)} 分 ${Math.floor(seconds % 60)} 秒`;
  const maximum = Math.max(1, ...stats.recent.map(item => item.seconds));
  return <div className="focus-stats"><h3>专注时间统计</h3><label className="stats-canvas-select">画布 <select aria-label="统计画布" value={canvasId} onChange={event => onCanvasChange(event.target.value)}>{canvases.map(canvas => <option key={canvas.id} value={canvas.id}>{canvas.name}</option>)}</select></label><div className="focus-stat-grid">{[['今日', stats.day], ['本周', stats.week], ['本月', stats.month], ['本年', stats.year]].map(([label, seconds]) => <div key={label}><small>{label}</small><strong>{format(seconds)}</strong></div>)}</div><div className="focus-bars" aria-label="最近七天专注时间">{stats.recent.map(item => <div key={item.date} title={`${item.date} · ${format(item.seconds)}`}><i style={{ height: `${Math.max(item.seconds ? 6 : 2, item.seconds / maximum * 70)}px` }}/><small>{item.date.slice(5)}</small></div>)}</div></div>;
}

function mapElements(state, selectedId, actions, pulseId, pendingStages, measurements) {
  const root = state.nodes.find(node => !node.parentId);
  if (!root) return { nodes: [], edges: [] };
  function branch(item, tone = 0) {
    const progress = progressOf(state, item.id);
    return { item, progress, tone, size: [Math.max(104, measurements[item.id]?.height ?? (item.due ? 132 : 112)), Math.min(320, 188 + Math.log2(progress.total + 1) * 24) + 112],
      children: item.collapsed ? [] : childrenOf(state, item.id).map((child, index) => branch(child, item === root ? index % 5 : tone)) };
  }
  const layout = flextree({ nodeSize: node => node.data.size, spacing: 40 });
  const tree = layout.hierarchy(branch(root));
  layout(tree);
  const descendants = tree.descendants();
  const trail = new Set(descendants.find(node => node.data.item.id === selectedId)?.ancestors().map(node => node.data.item.id));
  const nodes = descendants.map(node => {
    const { item, progress, tone } = node.data;
    return { id: item.id, type: 'goal', position: { x: node.y, y: node.x }, measured: measurements[item.id], draggable: false, data: { item, progress, tone, selected: item.id === selectedId, hasChildren: childrenOf(state, item.id).length > 0, pulse: pulseId === item.id, awaitingImpact: pendingStages.has(item.id), ...actions } };
  });
  const edges = tree.links().map(({ source, target }) => {
    const from = source.data.item.id;
    const to = target.data.item.id;
    const highlighted = trail.has(from) && trail.has(to);
    return { id: `${from}-${to}`, source: from, target: to, type: 'smoothstep', animated: pulseId === to,
      className: highlighted ? 'goal-edge highlighted' : 'goal-edge',
      style: { stroke: highlighted ? `var(--branch-${target.data.tone})` : 'var(--map-line)', strokeWidth: highlighted ? 3 : 1.5 } };
  });
  return { nodes, edges };
}

function FocusRewardPanel({ status }) {
  const next = STREAK_TIERS.find(tier => tier.days > status.streak);
  const nextWeekend = WEEKEND_TIERS.find(tier => tier.minutes > status.minutes);
  const prize = tier => [tier.draws ? `${tier.draws} 抽` : '', tier.rarity ? `1 张 ${tier.rarity}` : ''].filter(Boolean).join(' + ');
  return <details className="focus-reward-rules">
    <summary>学习奖励 · 连续 {status.streak} 天</summary>
    <p>今日已结算 {status.minutes} 分钟 · {status.qualified ? '今日已达标' : `距达标还有 ${DAILY_MINUTES - status.minutes} 分钟`}</p>
    {next && <p>下一档：连续 {next.days} 天 · {prize(next)}</p>}
    {status.weekend && <p>{nextWeekend ? `距周末下一档还有 ${nextWeekend.minutes - status.minutes} 分钟` : '今日周末奖励已达满档'}</p>}
    <strong>周六、周日各自累计</strong>
    <ul>{WEEKEND_TIERS.map(tier => <li key={tier.minutes}>{tier.minutes / 60} 小时 · 额外 +{tier.draws} 抽</li>)}</ul>
    <strong>连续每天专注至少 {DAILY_MINUTES} 分钟</strong>
    <ul>{STREAK_TIERS.map(tier => <li key={tier.days}>{tier.days} 天 · {prize(tier)}</li>)}</ul>
  </details>;
}

function App() {
  const [state, setState] = useState(null);
  const [theme, setTheme] = useState(restoreTheme);

  function changeTheme(next) {
    setTheme(next);
    try { localStorage.setItem(themeStorageKey, next); } catch { /* Browser storage may be unavailable. */ }
  }
  const [selectedId, setSelectedId] = useState(null);
  const [pendingJump, setPendingJump] = useState(null);
  const [measurements, setMeasurements] = useState({});
  function onNodesChange(changes) {
    const dimensions = changes.filter(change => change.type === 'dimensions' && change.dimensions);
    if (!dimensions.length) return;
    setMeasurements(previous => {
      const changed = dimensions.filter(change => previous[change.id]?.width !== change.dimensions.width || previous[change.id]?.height !== change.dimensions.height);
      return changed.length ? { ...previous, ...Object.fromEntries(changed.map(change => [change.id, change.dimensions])) } : previous;
    });
  }
  const [rewardQueue, setRewardQueue] = useState([]);
  const [reward, setReward] = useState(null);
  const [video, setVideo] = useState(null);
  const [videoLoading, setVideoLoading] = useState(false);
  const videoRemaining = useRef([]);
  const videoRequest = useRef(0);
  const [playBlocked, setPlayBlocked] = useState(false);
  const [pulseId, setPulseId] = useState(null);
  const [saveStatus, setSaveStatus] = useState('');
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [error, setError] = useState('');
  const [cardPanel, setCardPanel] = useState(new URLSearchParams(location.search).get('view') === 'album' ? { kind: 'album' } : null);
  const [statsOpen, setStatsOpen] = useState(false);
  const [statsCanvasId, setStatsCanvasId] = useState(null);
  const [albumView, setAlbumView] = useState({ pack: window.__GOAL_MAP_CONFIG__?.demo ? '胜利女神：NIKKE' : PACKS[0], expanded: {} });
  const albumScroll = useRef(0);
  const [editingId, setEditingId] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);
  const [focus, setFocus] = useState(null);
  const [focusViewOpen, setFocusViewOpen] = useState(false);
  const focusChime = useRef(null);
  const [chimeBlocked, setChimeBlocked] = useState(false);
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [tick, setTick] = useState(Date.now());
  const [pack, setPack] = useState(window.__GOAL_MAP_CONFIG__?.demo ? '胜利女神：NIKKE' : PACKS[0]);
  const [drawMode, setDrawMode] = useState(restoreDrawMode);
  const [drawResults, setDrawResults] = useState([]);
  const [focusMessage, setFocusMessage] = useState('');
  useEffect(() => {
    if (!drawMode) return;
    try { localStorage.setItem(drawModeStorageKey, drawMode); }
    catch { /* Drawing still works when browser storage is unavailable. */ }
  }, [drawMode]);
  useEffect(() => {
    if (!statsOpen) return;
    const close = event => { if (event.key === 'Escape') setStatsOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [statsOpen]);
  const { fitView, fitBounds, getNodesBounds, setViewport } = useReactFlow();
  const nodesInitialized = useNodesInitialized();
  const saveChain = useRef(Promise.resolve());
  const latest = useRef(null);
  useEffect(() => { const timer = setInterval(() => setTick(Date.now()), 1000); return () => clearInterval(timer); }, []);

  useEffect(() => {
    fetch('/api/state').then(response => response.json()).then(saved => {
      const loaded = migrateCanvases(saved || initial());
      loaded.characters ??= CHARACTERS;
      loaded.collection ??= { focusSeconds: 0, keys: 0, cards: [] };
      const migrated = migrateCollection(loaded.collection);
      if (migrated !== loaded.collection) loaded.collection = migrated;
      loaded.nodes = loaded.nodes.map(node => node.done && node.completedAt && !node.firstRewardedAt ? { ...node, firstRewardedAt: node.completedAt } : node);
      const packByPerson = new Map(loaded.characters.map(item => [item.id, item.pack]));
      loaded.collection.cards = loaded.collection.cards.map(card => {
        const actualPack = packByPerson.get(card.wallpaperId);
        return actualPack && actualPack !== card.pack ? { ...card, pack: actualPack } : card;
      });
      loaded.pet = settlePet(loaded.pet ?? newPet(new Date().toISOString()), new Date().toISOString());
      setDrawMode(previous => previous ?? (loaded.collection.starredPoolIds?.length ? 'starred' : 'pack'));
      setFocus(loaded.focus ?? null);
      latest.current = loaded;
      setState(syncCanvas(loaded));
      setSelectedId(loaded.nodes[0]?.id);
      if (migrated !== saved?.collection || !saved?.pet) commit(loaded);
    }).catch(() => setError('无法连接本机服务，请重新运行启动脚本。'));
  }, []);

  function commit(next) {
    next = syncCanvas(next);
    latest.current = next;
    setState(next);
    setSaveStatus('保存中…');
    saveChain.current = saveChain.current.catch(() => {}).then(() => fetch('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) }).then(response => { if (!response.ok) throw new Error('Save failed'); setSaveStatus('已保存'); return true; }).catch(() => { setSaveStatus('保存失败'); setError('保存失败。请保持页面打开，检查本地服务。'); return false; }));
    return saveChain.current;
  }
  function pauseCurrentCanvas(current) {
    if (!current.focus?.startedAt) return current;
    const startedAt = current.focus.startedAt;
    const spent = Math.max(0, Math.min(current.focus.remaining, Math.floor((Date.now() - startedAt) / 1000)));
    return { ...current, focus: { ...current.focus, remaining: current.focus.remaining - spent, elapsed: current.focus.elapsed + spent, startedAt: null,
      segments: [...(current.focus.segments ?? []), ...(spent ? [{ startedAt: new Date(startedAt).toISOString(), endedAt: new Date(startedAt + spent * 1000).toISOString(), seconds: spent }] : [])] } };
  }
  function selectCanvas(id) {
    if (id === latest.current.activeCanvasId) return;
    const next = switchCanvas(pauseCurrentCanvas(latest.current), id);
    commit(next);
    setFocus(next.focus ?? null);
    setSelectedId(next.nodes.find(node => !node.parentId)?.id ?? null);
    setEditingId(null); setContextMenu(null); setPendingJump(null);
    setReward(null); setRewardQueue([]);
    const viewport = restoreViewport(id);
    if (viewport) setViewport(viewport); else requestAnimationFrame(() => fitView({ padding: 0.25 }));
  }
  function addCanvas() {
    const next = createCanvas(pauseCurrentCanvas(latest.current), uid(), uid());
    commit(next);
    setFocus(null);
    setSelectedId(next.nodes[0].id);
    setEditingId(null); setContextMenu(null); setPendingJump(null);
    setReward(null); setRewardQueue([]);
    requestAnimationFrame(() => fitView({ padding: 0.25 }));
  }

  function update(id, changes) {
    commit({ ...latest.current, nodes: latest.current.nodes.map(node => node.id === id ? { ...node, ...changes } : node) });
  }
  function toggleStar(id) {
    const task = latest.current.nodes.find(node => node.id === id);
    if (!task) return;
    update(id, { starred: !task.starred });
    setContextMenu(null);
  }
  function openStarredTask(id) {
    const current = latest.current;
    if (!current.nodes.some(node => node.id === id)) return;
    const next = revealTask(current, id);
    if (next !== current) commit(next);
    setSelectedId(id);
    setContextMenu(null);
    setPendingJump({ id });
  }

  function startEditing(id) {
    setSelectedId(id);
    setEditingId(id);
    setContextMenu(null);
  }
  function saveTitle(id, title) {
    const item = latest.current.nodes.find(node => node.id === id);
    if (item && item.title !== title) update(id, { title });
    setEditingId(null);
  }
  function addBlankChild(id) {
    const next = addChild(latest.current, id, '', uid);
    commit(next);
    startEditing(next.nodes.at(-1).id);
  }

  function createChild(event) {
    event.preventDefault();
    if (!newTitle.trim() || !selectedId) return;
    commit(addChild(latest.current, selectedId, newTitle.trim(), uid));
    setNewTitle('');
    setAdding(false);
  }

  function toggle(id) {
    const previous = latest.current;
    const task = previous.nodes.find(node => node.id === id);
    const result = finishTask(previous, id, new Date().toISOString(), uid);
    if (result.state === previous) return;
    const firstCompletion = collectionOf(result.state).keys > collectionOf(previous).keys;
    if (firstCompletion) result.state = rewardPetTask(result.state, id, new Date().toISOString());
    commit(result.state);
    setPulseId(id);
    setTimeout(() => setPulseId(null), 1400);
    if (!task.done) {
      const goalId = previous.nodes.find(node => !node.parentId)?.id;
      const before = progressOf(previous, goalId);
      const after = progressOf(result.state, goalId);
      const earned = collectionOf(result.state).keys - collectionOf(previous).keys;
      const milestone = after.total > 0 && after.done === after.total
        ? '终极目标达成'
        : result.celebrations.length ? '阶段目标达成' : '';
      const quote = celebrationQuote('task');
      setRewardQueue(queue => [...queue, { targetId: id, title: task.title, before, after, earned, milestone, quote, petEarned: (result.state.pet?.coins ?? 0) - (previous.pet?.coins ?? 0) }]);
    }
  }
  function removeTask(id) {
    const target = latest.current.nodes.find(node => node.id === id);
    const result = deleteTask(latest.current, id);
    if (!result.count) return;
    if (result.count > 1 && !window.confirm(`删除「${target.title || '未命名任务'}」及其 ${result.count - 1} 个子任务？`)) return;
    commit(result.state);
    setSelectedId(result.parentId);
    setContextMenu(null);
  }
  function removeSelected() { removeTask(selectedId); }
  function playFocusChime() {
    const audio = focusChime.current;
    if (!audio) return;
    audio.currentTime = 0;
    audio.play().then(() => setChimeBlocked(false)).catch(() => setChimeBlocked(true));
  }
  function settleFocus(current, now = Date.now(), completed = false) {
    const previous = latest.current;
    if (previous.focus !== current) return;
    const elapsed = current.startedAt ? Math.max(0, Math.min(current.remaining, Math.floor((now - current.startedAt) / 1000))) : 0;
    const seconds = current.elapsed + elapsed;
    const segments = [...(current.segments ?? []), ...(elapsed ? [{ startedAt: new Date(current.startedAt).toISOString(), endedAt: new Date(current.startedAt + elapsed * 1000).toISOString(), seconds: elapsed }] : [])];
    const settled = seconds ? completeFocus(previous, new Date(now).toISOString(), uid, seconds, segments) : previous;
    const withPet = seconds ? rewardPetFocus(settled, settled.events.at(-1).id, seconds, new Date(now).toISOString()) : settled;
    const { state: next, rewards } = awardFocusRewards(previous, withPet, drawPack, uid);
    commit({ ...next, focus: null });
    setFocus(null);
    setFocusViewOpen(false);
    setFocusMessage(`本次专注 ${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`);
    setChimeBlocked(false);
    if (completed) playFocusChime();
    const quote = celebrationQuote('focus');
    const earned = collectionOf(next).keys - collectionOf(previous).keys;
    setRewardQueue(queue => [...queue, {
      title: `本次专注 ${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`,
      label: completed ? '番茄钟完成' : '番茄钟结束',
      earned, quote, petEarned: (next.pet?.coins ?? 0) - (previous.pet?.coins ?? 0), videoDelay: completed ? 5300 : 0,
      bonuses: rewards.map(bonus => ({
        ...bonus,
        characterName: next.characters?.find(item => item.id === bonus.card?.wallpaperId)?.name,
      })),
    }]);
  }
  function beginFocus() {
    focusChime.current?.load();
    const startedAt = Date.now();
    const next = focus ? { ...focus, startedAt } : {
      remaining: focusMinutes * 60, elapsed: 0, startedAt, segments: [], taskId: selectedId,
    };
    setFocus(next); commit({ ...latest.current, focus: next });
  }
  function pauseFocus() {
    const now = Date.now();
    const spent = Math.max(0, Math.min(focus.remaining, Math.floor((now - focus.startedAt) / 1000)));
    const next = { ...focus, remaining: focus.remaining - spent, elapsed: focus.elapsed + spent, startedAt: null, segments: [...(focus.segments ?? []), ...(spent ? [{ startedAt: new Date(focus.startedAt).toISOString(), endedAt: new Date(focus.startedAt + spent * 1000).toISOString(), seconds: spent }] : [])] };
    setFocus(next); commit({ ...latest.current, focus: next });
  }
  useEffect(() => { if (focus?.startedAt && tick - focus.startedAt >= focus.remaining * 1000) settleFocus(focus, focus.startedAt + focus.remaining * 1000, true); }, [tick, focus]);
  function openChest(count) {
    const result = drawCards(latest.current, new Date().toISOString(), uid, count, drawMode === 'starred' ? STAR_POOL : drawPack);
    if (!result.cards.length) return;
    commit(result.state);
    setDrawResults(result.cards);
    setCardPanel({ kind: 'reveal' });
  }
  function redeemCard(wallpaperId, rarity, effect) {
    const next = exchangeCard(latest.current, wallpaperId, rarity, effect, new Date().toISOString(), uid);
    if (!next) return false;
    commit(next);
    return true;
  }
  async function saveAlbum(next) {
    if (!await commit(next)) throw Error('图册保存失败，请重试。');
  }
  async function updatePack(draft) {
    const current = latest.current;
    const old = albumPacks(current).find(item => item.id === draft.id);
    const next = savePack(current, draft);
    await saveAlbum({ ...next, collection: { ...next.collection, starredPoolIds: starredPoolPeople(next).map(person => person.id) } });
    if (old && old.name !== draft.name.trim()) {
      const name = draft.name.trim();
      setPack(value => value === old.name ? name : value);
      setAlbumView(value => value.pack === old.name ? { ...value, pack: name } : value);
    }
  }
  function reorderPacks(index, direction) {
    const current = latest.current;
    const packs = albumPacks(current);
    const other = index + direction;
    if (!packs[index] || !packs[other]) return;
    [packs[index], packs[other]] = [packs[other], packs[index]];
    return saveAlbum({ ...current, album: { ...current.album, packs } });
  }
  function toggleCharacterStar(id) {
    const current = latest.current;
    const person = current.characters.find(item => item.id === id);
    if (!person) return;
    commit({ ...current, characters: current.characters.map(item => item.id === id ? { ...item, favorite: !item.favorite } : item),
      collection: { ...current.collection, starredPoolIds: person.favorite ? (current.collection.starredPoolIds ?? []).filter(value => value !== id) : current.collection.starredPoolIds ?? [] } });
  }
  function toggleCharacterBookmark(id) {
    const current = latest.current;
    if (!current.characters.some(item => item.id === id)) return;
    commit({ ...current, characters: current.characters.map(item => item.id === id ? { ...item, bookmarked: !item.bookmarked } : item) });
  }
  function togglePoolPerson(id) {
    const current = latest.current;
    const selected = starredPoolPeople(current).map(person => person.id);
    const next = selected.includes(id) ? selected.filter(value => value !== id) : selected.length < 4 ? [...selected, id] : selected;
    if (next === selected) return;
    commit({ ...current, collection: { ...current.collection, starredPoolIds: next } });
  }
  async function importCharacters(paths, destination, assignments) {
    if (await saveChain.current === false) throw Error('请先处理保存失败，再导入人物。');
    const response = await fetch('/api/characters/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paths, pack: destination, assignments }) });
    const result = await response.json();
    if (!response.ok) throw Error(result.error);
    await saveAlbum({ ...latest.current, characters: result.characters });
    return result;
  }

  async function deleteCharacters(selector) {
    const removed = latest.current.characters.filter(item => selector.ids.includes(item.id) || selector.packs.includes(item.pack));
    const cardCount = latest.current.collection.cards.filter(card => removed.some(item => item.id === card.wallpaperId)).length;
    if (!removed.length || !window.confirm(`永久删除 ${removed.length} 位人物和 ${cardCount} 张已获得卡牌？Steam 原文件不会删除。`)) return;
    try {
      await saveChain.current;
      const saved = await fetch('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(latest.current) });
      if (!saved.ok) throw Error('保存当前数据失败，已取消删除');
      const response = await fetch('/api/characters/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(selector) });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      latest.current = result.state;
      setState(result.state);
      setSaveStatus('已保存');
      setAlbumView(current => ({ ...current, expanded: Object.fromEntries(Object.entries(current.expanded).filter(([id]) => result.state.characters.some(item => item.id === id))) }));
      return true;
    } catch (error) { setError(error.message || '删除失败'); }
  }

  useEffect(() => {
    if (!reward && rewardQueue.length) {
      const requestId = ++videoRequest.current;
      const next = rewardQueue[0];
      setRewardQueue(queue => queue.slice(1));
      setReward(next);
      setVideo(null);
      setVideoLoading(true);
      setPlayBlocked(false);
      fetch('/api/videos').then(response => response.json()).then(names => {
        if (requestId !== videoRequest.current) return;
        videoRemaining.current = names.sort(() => Math.random() - 0.5);
        playNextVideo();
      }).catch(() => { if (requestId === videoRequest.current) setVideoLoading(false); });
    }
  }, [rewardQueue, reward]);

  function playNextVideo() {
    const name = videoRemaining.current.shift();
    setVideo(name ? `/api/video/${encodeURIComponent(name)}` : null);
    setVideoLoading(false);
    setPlayBlocked(false);
  }

  function finishVideo() {
    if (!reward) return;
    videoRequest.current += 1;
    videoRemaining.current = [];
    setReward(null);
  }

  const selected = state?.nodes.find(node => node.id === selectedId);
  const starredTasks = state?.nodes.filter(node => node.starred) ?? [];
  const contextTask = state?.nodes.find(node => node.id === contextMenu?.id);
  const root = state?.nodes.find(node => !node.parentId);
  const todayTasks = state?.nodes.filter(node => node.due === today() && !childrenOf(state, node.id).length && node.kind !== 'goal') ?? [];
  const actions = useMemo(() => ({ theme, onSelect: setSelectedId, onToggle: toggle, onCollapse: id => update(id, { collapsed: !latest.current.nodes.find(node => node.id === id).collapsed }), editingId, onEditStart: startEditing, onEditSave: saveTitle, onEditCancel: () => setEditingId(null) }), [state, editingId, theme]);
  const pendingStages = new Set([...rewardQueue.map(event => event.targetId), reward?.targetId]);
  const runningSeconds = focus?.startedAt ? Math.max(0, Math.min(focus.remaining, Math.floor((tick - focus.startedAt) / 1000))) : 0;
  const secondsLeft = focus ? focus.remaining - runningSeconds : focusMinutes * 60;
  const countdown = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')}`;
  const focusTask = state?.nodes.find(node => node.id === focus?.taskId);
  const targetElements = useMemo(() => state ? mapElements(state, selectedId, actions, pulseId, pendingStages, measurements) : { nodes: [], edges: [] }, [state, selectedId, actions, pulseId, rewardQueue, reward, measurements]);
  const elements = useAnimatedMap(targetElements, state?.activeCanvasId);
  const visibleShape = state?.nodes.map(node => `${node.id}:${node.collapsed}`).join('|');
  useEffect(() => {
    if (!pendingJump || !visibleShape || !nodesInitialized) return;
    const frame = requestAnimationFrame(() => {
      fitBounds(getNodesBounds([pendingJump.id]), { padding: 0.3, duration: 450 });
      setPendingJump(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [visibleShape, nodesInitialized, fitBounds, getNodesBounds, pendingJump]);
  const total = root && state ? progressOf(state, root.id) : { done: 0, total: 0 };
  const goalComplete = total.total > 0 && total.done === total.total;
  const collection = state ? collectionOf(state) : { focusSeconds: 0, keys: 0, cards: [] };
  const focusDays = useMemo(() => focusDayTotals(state?.events ?? []), [state?.events]);
  const canvasFocusSeconds = (state?.events ?? []).reduce((total, event) => total + (event.source === 'focus-completed' ? event.seconds ?? 0 : 0), 0);
  const statsEvents = statsCanvasId && statsCanvasId !== state?.activeCanvasId
    ? state?.canvases.find(canvas => canvas.id === statsCanvasId)?.events ?? [] : state?.events ?? [];
  const stats = focusStats(statsEvents, new Date(tick));
  const learningRewards = focusRewardStatus(focusDays, new Date(tick));
  const packs = useMemo(() => albumPacks(state), [state]);
  const drawOptions = packs.filter(item => !item.archived);
  const drawPack = drawOptions.some(item => item.name === pack) ? pack : drawOptions[0]?.name ?? '';
  const favorites = state?.characters.filter(person => person.favorite && drawOptions.some(item => item.name === person.pack)) ?? [];
  const selectedPool = state ? starredPoolPeople(state) : [];
  const limitedDraw = drawMode === 'starred';
  const pityRules = limitedDraw ? STAR_PITY : PITY;
  const pityCounts = limitedDraw ? collection.starPity : collection.pity;
  const savedViewport = restoreViewport(state?.activeCanvasId);
  const canDraw = limitedDraw ? selectedPool.length >= 3 && selectedPool.length <= 4 : state?.characters.some(item => item.pack === drawPack);

  if (!state) return <div className="loading">{error || '正在打开目标能量地图…'}</div>;
  return <div className={`app ${goalComplete ? 'goal-complete' : ''}`} data-theme={theme}>
    <audio ref={focusChime} src="/sounds/focus-chime-01-soft-bells.wav" preload="auto" />
    <header className="topbar"><div className="brand"><span className="brand-mark"><Sparkles size={21}/></span><div><strong>目标能量地图</strong></div></div><div className="top-progress"><span>总目标能量</span><div className="mini-track"><i style={{ width: `${Math.round(total.done / total.total * 100) || 0}%` }}/></div><b>{total.done} / {total.total}</b></div><span className="save-status">{saveStatus}</span><div className="theme-switch" role="group" aria-label="外观主题">
      <button type="button" aria-pressed={theme === 'morning'} aria-label="清晨花园" title="清晨花园" onClick={() => changeTheme('morning')}><Sun size={16}/><span>清晨花园</span></button>
      <button type="button" aria-pressed={theme === 'night'} aria-label="夜间星图" title="夜间星图" onClick={() => changeTheme('night')}><Moon size={16}/><span>夜间星图</span></button>
    </div></header>
    <main className="workspace"><section className="canvas-panel"><div className="map-atmosphere" aria-hidden="true"><DotGrid dotSize={1.6} gap={26} baseColor={theme === 'night' ? '#485166' : '#b8b5c3'} activeColor={theme === 'night' ? '#9290ad' : '#8d819f'} opacity={0.45} proximity={100} strength={0.12} shockStrength={0.35} shockRadius={130} swell={0.1} stretch={0.05} glow={0} intro={false} dpr={1}/></div><div className="canvas-heading"><div><span className="eyebrow">你的路线图</span><h1><ShinyText color={theme === 'night' ? '#d1bfe9' : '#473358'} shineColor={theme === 'night' ? '#ffffff' : '#b78dd6'} speed={2.2} delay={1} shineWidth={55} softness={0.55} glow={0.25}>{root.title}</ShinyText></h1></div><button className="plain-button" onClick={() => fitView({ padding: 0.2, duration: 400 })}><Focus size={17}/> 适应画布</button></div>
      <div className="canvas-switcher"><label>当前画布 <select aria-label="切换画布" value={state.activeCanvasId} onChange={event => selectCanvas(event.target.value)}>{state.canvases.map(canvas => <option key={canvas.id} value={canvas.id}>{canvas.id === state.activeCanvasId ? root.title : canvas.name}</option>)}</select></label><button type="button" onClick={addCanvas}><Plus size={15}/> 新建画布</button></div><StarredTasks tasks={starredTasks} selectedId={selectedId} onLocate={openStarredTask} onUnstar={toggleStar}/>
      <div className="flow-wrap"><ReactFlow onNodesChange={onNodesChange} nodes={elements.nodes} edges={elements.edges} nodeTypes={nodeTypes} fitView={!savedViewport} defaultViewport={savedViewport ?? undefined} onMoveEnd={(event, viewport) => saveViewport(state.activeCanvasId, event, viewport)} fitViewOptions={{ padding: 0.25 }} minZoom={0.3} maxZoom={1.6} nodesConnectable={false} elementsSelectable={true} zoomOnDoubleClick={false} onNodeDoubleClick={(event, node) => { if (!event.target.closest('button,input')) startEditing(node.id); }} onNodeClick={(event, node) => { setSelectedId(node.id); setContextMenu(null); }} onNodeContextMenu={(event, node) => { event.preventDefault(); setSelectedId(node.id); setContextMenu({ id: node.id, x: Math.min(event.clientX, window.innerWidth - 180), y: Math.min(event.clientY, window.innerHeight - 155) }); }} onPaneClick={() => setContextMenu(null)} panOnScroll><Controls showInteractive={false}/></ReactFlow><PetCompanion pet={state.pet} now={tick} studying={!!focus?.startedAt} celebration={state.pet?.transactions.at(-1)?.id} onBuy={id => { const next = buyPetItem(latest.current, id, new Date().toISOString()); if (!next) return false; commit(next); return true; }}/></div>
      <div className="canvas-hint">拖动画布探索任务 · 双击改名 · 右键添加或删除</div>
    </section><aside className="sidebar"><div className="sidebar-scroll"><SpotlightCard className="today-panel" theme={theme === 'night' ? 'dark' : 'light'} spotlightColor="#a889df" intensity={0.4} borderGlow={0.75} proximity={0}><div className="section-title"><h2>今天</h2><span>{new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })}</span></div><div className="today-count">{todayTasks.filter(task => task.done).length} / {todayTasks.length} 项已完成</div><div className="today-list">{todayTasks.length ? todayTasks.map(task => <button key={task.id} className={`today-task ${task.done ? 'done' : ''}`} onClick={() => toggle(task.id)}><span className="task-check">{task.done && <Check size={15}/>}</span><span>{task.title}</span></button>) : <div className="empty-today"><CalendarDays size={25}/><p>今天还没有安排任务</p><small>点击导图中的末级任务，设置今天的日期</small></div>}</div></SpotlightCard>
      <SpotlightCard className="editor-panel" theme={theme === 'night' ? 'dark' : 'light'} spotlightColor="#a889df" intensity={0.4} borderGlow={0.75} proximity={0}>{selected ? <><div className="editor-head"><div className="editor-icon"><Target size={19}/></div><h2>编辑任务</h2></div><label>名称<input key={`${selected.id}:${selected.title}`} defaultValue={selected.title} onBlur={event => { if (event.currentTarget.value !== selected.title) update(selected.id, { title: event.currentTarget.value }); }} onKeyDown={event => { if (event.key === 'Enter' && !event.isComposing && !event.nativeEvent.isComposing) event.currentTarget.blur(); }} placeholder="写下目标" /></label><label>类型<select value={selected.kind} disabled={!selected.parentId} onChange={event => update(selected.id, { kind: event.target.value })}><option value="goal">终极目标</option><option value="stage">阶段目标</option><option value="task">任务</option></select></label><label>计划日期<input type="date" value={selected.due || ''} onChange={event => update(selected.id, { due: event.target.value })}/></label>{adding ? <form className="new-task-form" onSubmit={createChild}><input autoFocus aria-label="新任务名称" placeholder="写下子任务" value={newTitle} onChange={event => setNewTitle(event.target.value)}/><div><button type="submit">添加</button><button type="button" onClick={() => { setAdding(false); setNewTitle(""); }}>取消</button></div></form> : <button className="add-button" onClick={() => setAdding(true)}><Plus size={18}/> 添加子任务</button>}{!childrenOf(state, selected.id).length && selected.kind !== 'goal' && <button className="complete-button" onClick={() => toggle(selected.id)}>{selected.done ? <RotateCcw size={17}/> : <Check size={17}/>} {selected.done ? '撤销完成' : '完成这项任务'}</button>}{selected.parentId && <button className="complete-button" onClick={removeSelected}>删除任务</button>}</> : <p>点击一个方块查看详情</p>}</SpotlightCard>
      <FocusRewardPanel status={learningRewards}/><button className="focus-stats-entry" onClick={() => setStatsOpen(true)}>专注时间统计 <ChevronRight size={16}/></button>
      <details className="collect-panel chest-panel">
        <summary><Gift size={17}/> 宝箱 <span>可抽 {collection.keys} 次</span></summary>
        <div className="pity-counts">SSR 保底还差 {pityRules.SSR - (pityCounts?.SSR ?? 0)} 抽 · UR 保底还差 {pityRules.UR - (pityCounts?.UR ?? 0)} 抽</div><select aria-label="抽卡范围" value={limitedDraw ? STAR_POOL : drawPack} onChange={event => { if (event.target.value === STAR_POOL) setDrawMode('starred'); else { setDrawMode('pack'); setPack(event.target.value); } }}><option value={STAR_POOL}>星标限定池</option>{!drawOptions.length && <option value="">没有可抽取的卡包</option>}{drawOptions.map(item => <option key={item.id} value={item.name}>{item.name}</option>)}</select>
        {limitedDraw && <><div className="starred-pool-list">{favorites.map(person => <label key={person.id}><input type="checkbox" checked={selectedPool.some(item => item.id === person.id)} disabled={selectedPool.length >= 4 && !selectedPool.some(item => item.id === person.id)} onChange={() => togglePoolPerson(person.id)}/><span title={person.name}>{person.name}</span></label>)}</div><p className="starred-pool-note">已选 {selectedPool.length}/3–4 位 · {favorites.length ? '先在图册星标喜欢的人物，再在此勾选' : '请先在图册星标至少 3 位人物'} · 限定池 UR/SSR 各 25 抽保底</p></>}
        <div className="focus-controls"><button onClick={() => openChest(1)} disabled={collection.keys < 1 || !canDraw}>单抽</button><button onClick={() => openChest(10)} disabled={collection.keys < 10 || !canDraw}>十连抽</button></div>
        <div className="collect-links"><button onClick={() => setCardPanel({ kind: 'album-manager', tab: 'import' })}>导入人物</button></div>
      </details>
    </div>
    <SpotlightCard className="focus-dock" aria-label="番茄钟" theme={theme === 'night' ? 'dark' : 'light'} spotlightColor="#b99be8" intensity={0.4} borderGlow={0.75} proximity={0}>
      <div className="focus-dock-top"><h2><Timer size={18}/> 番茄钟</h2><button className="plain-button dock-album" onClick={() => setCardPanel({ kind: 'album' })}><BookOpen size={15}/> 图册 {collection.cards.length}</button></div>
      <div className="focus-dock-meter">
        <div className="focus-meter"><span>{countdown}</span><i style={{ width: `${(collection.focusSeconds % 2700) / 27}%` }}/></div>
        <label>设定分钟 <input type="number" min="1" step="1" value={focusMinutes} disabled={!!focus} onChange={event => setFocusMinutes(Math.max(1, Math.floor(Number(event.target.value) || 1)))}/></label>
      </div>
      <FocusControls focus={focus} onBegin={beginFocus} onPause={pauseFocus} onEnd={() => settleFocus(focus)}>
        {focus && <button type="button" className="focus-view-entry" onClick={() => setFocusViewOpen(true)}><Focus size={15}/> 专注视图</button>}
      </FocusControls>
      <small>本画布累计 {Math.floor(canvasFocusSeconds / 60)} 分钟 · 共享抽卡距下次 10 抽还有 {Math.ceil((2700 - collection.focusSeconds % 2700) / 60)} 分钟</small>
      {focusMessage && <p className="focus-message" role="status">{focusMessage}</p>}
    </SpotlightCard>
    </aside></main>
    {focusViewOpen && focus && <FocusView focus={focus} taskTitle={focusTask?.title} countdown={countdown}
      pet={state.pet} onBegin={beginFocus} onPause={pauseFocus}
      onEnd={() => settleFocus(focus)} onExit={() => setFocusViewOpen(false)}/>}
    {chimeBlocked && <button className="focus-chime-button" onClick={playFocusChime}>番茄钟结束 · 点击播放提醒音</button>}
    {contextMenu && contextTask && <div className="task-context-menu" role="menu" style={{ left: contextMenu.x, top: contextMenu.y }}>
      <button role="menuitem" onClick={() => toggleStar(contextTask.id)}><Star size={15} fill={contextTask.starred ? 'currentColor' : 'none'}/>{contextTask.starred ? '取消星标' : '添加为星标任务'}</button>
      <button role="menuitem" onClick={() => { addBlankChild(contextTask.id); setContextMenu(null); }}><Plus size={15}/>增加子任务</button>
      {contextTask.parentId && <button role="menuitem" onClick={() => removeTask(contextTask.id)}><X size={15}/>删除任务</button>}
    </div>}
    {statsOpen && <div className="stats-backdrop" onClick={() => setStatsOpen(false)}><div className="stats-dialog" role="dialog" aria-modal="true" aria-label="专注时间统计" onClick={event => event.stopPropagation()}><button className="icon-button stats-close" onClick={() => setStatsOpen(false)} aria-label="关闭统计"><X size={18}/></button><FocusStats stats={stats} canvases={state.canvases} canvasId={statsCanvasId ?? state.activeCanvasId} onCanvasChange={setStatsCanvasId}/></div></div>}
    {error && <div className="error-toast" onClick={() => setError('')}>{error} <X size={16}/></div>}
    {reward && <TaskCelebration reward={reward} video={video} loading={videoLoading} playBlocked={playBlocked}
      onPlay={() => setPlayBlocked(false)} onBlocked={() => setPlayBlocked(true)} onVideoError={playNextVideo} onClose={finishVideo}/>}
    {cardPanel?.kind === 'album' && <Album packs={packs} onManage={() => setCardPanel({ kind: 'album-manager' })} cards={collection.cards} fragments={collection.fragments} characters={state.characters} view={albumView} setView={setAlbumView} scrollRef={albumScroll} onDelete={deleteCharacters} onExchange={redeemCard} onStar={toggleCharacterStar} onBookmark={toggleCharacterBookmark} onClose={() => setCardPanel(null)} onSelect={card => setCardPanel({ kind: 'preview', rarity: card.rarity, card, mystery: card.mystery, from: 'album' })}/>}
    {cardPanel?.kind === 'album-manager' && <AlbumManager state={state} packs={packs} initialTab={cardPanel.tab}
      onSavePack={updatePack} onReorder={reorderPacks} onSavePerson={person => {
        const next = savePerson(latest.current, person);
        return saveAlbum({ ...next, collection: { ...next.collection, starredPoolIds: starredPoolPeople(next).map(item => item.id) } });
      }}
      onSavePath={workshopPath => saveAlbum({ ...latest.current, album: { ...latest.current.album, workshopPath } })}
      onImport={importCharacters} onBack={() => setCardPanel({ kind: 'album' })} onClose={() => setCardPanel(null)}/>}
    {cardPanel?.kind === 'reveal' && <DrawReveal key={drawResults[0]?.id} cards={drawResults} characters={state.characters} onClose={() => setCardPanel(null)} onDrawAgain={() => openChest(10)} canDrawAgain={collection.keys >= 10 && canDraw}/>}
    {cardPanel?.kind === 'preview' && <CardPreview key={cardPanel.card?.id} rarity={cardPanel.rarity} card={cardPanel.card} mystery={cardPanel.mystery} characters={state.characters} drawn={cardPanel.drawn} onClose={() => setCardPanel(null)} onBack={() => setCardPanel({ kind: cardPanel.from })}/>}
  </div>;
}

fetch('/api/config').then(r => r.ok ? r.json() : {}).catch(() => ({})).then(config => { window.__GOAL_MAP_CONFIG__ = config; createRoot(document.getElementById('root')).render(<ReactFlowProvider><App/></ReactFlowProvider>); });
