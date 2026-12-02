import React, { useState } from 'react';
import { albumBackup, AUTO_PACK } from './albumModel.js';

export const WORKSHOP = 'C:\\Program Files (x86)\\Steam\\steamapps\\workshop\\content\\431960';

async function post(url, body) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw Error(result.error ?? '操作失败');
  return result;
}

async function readCover(file) {
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) throw Error('请选择 PNG、JPG、WebP 或 GIF 图片。');
  const image = await createImageBitmap(file).catch(() => { throw Error('无法读取这张图片，请换一张封面。'); });
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 360 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.68);
  } finally {
    image.close();
  }
}

const blankPack = { id: '', name: '', keywords: '', archived: false };

export function AlbumManager({ state, packs, initialTab, onSavePack, onReorder, onSavePerson, onSavePath, onImport, onBack, onClose }) {
  const [tab, setTab] = useState(initialTab ?? 'packs');
  const [draft, setDraft] = useState(blankPack);
  const [person, setPerson] = useState(null);
  const [personSearch, setPersonSearch] = useState('');
  const [replacePath, setReplacePath] = useState('');
  const [importPath, setImportPath] = useState(state.album?.workshopPath ?? WORKSHOP);
  const [destination, setDestination] = useState(AUTO_PACK);
  const [results, setResults] = useState([]);
  const [chosen, setChosen] = useState({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const active = packs.filter(pack => !pack.archived);
  const selected = results.filter(item => chosen[item.source] && !item.error);
  const packOptions = items => items.map(item => <option key={item.id} value={item.name}>{item.name}{item.archived ? '（已归档）' : ''}</option>);

  async function run(action) {
    setBusy(true); setError(''); setMessage('');
    try { await action(); }
    catch (problem) { setError(problem.message || '操作失败'); }
    finally { setBusy(false); }
  }

  function exportBackup() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(albumBackup(state), null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `图册备份-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage('已导出图册配置与收藏。');
  }

  function preview(single) {
    run(async () => {
      if (!importPath.trim()) throw Error('请填写本机目录或网页文件地址。');
      setResults([]); setChosen({});
      const entries = await post('/api/characters/scan', { path: importPath.trim(), single });
      setResults(entries);
      setChosen(single && entries[0] && !entries[0].error ? { [entries[0].source]: true } : {});
      if (!entries.length) setMessage('未找到可预览的壁纸子目录。');
    });
  }

  return <div className="card-backdrop" onClick={onClose}>
    <section className="card-dialog album-dialog album-manager" role="dialog" aria-label="管理图册" aria-modal="true"
      onClick={event => event.stopPropagation()} onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
      <button className="icon-button card-close" aria-label="关闭" onClick={onClose}>×</button>
      <button className="album-manager-back" onClick={onBack}>‹ 返回图册</button>
      <h2>管理图册</h2>
      <nav className="album-manager-tabs" aria-label="图册管理">
        {[['packs', '卡包'], ['people', '人物'], ['import', '导入与备份']].map(([id, label]) =>
          <button key={id} aria-pressed={tab === id} onClick={() => { setTab(id); setError(''); setMessage(''); }}>{label}</button>)}
      </nav>
      {tab === 'packs' && <>
        <ul className="album-manager-list">{packs.map((item, index) => <li key={item.id}>
          <span><strong>{item.name}</strong>{item.archived && ' · 已归档'}<small>{item.keywords.join('、')}</small></span>
          <button aria-label={`上移 ${item.name}`} disabled={busy || index === 0} onClick={() => run(() => onReorder(index, -1))}>↑</button>
          <button aria-label={`下移 ${item.name}`} disabled={busy || index === packs.length - 1} onClick={() => run(() => onReorder(index, 1))}>↓</button>
          <button onClick={() => setDraft({ ...item, keywords: item.keywords.join('、') })}>编辑</button>
        </li>)}</ul>
        <form className="album-manager-form" onSubmit={event => {
          event.preventDefault();
          run(async () => {
            await onSavePack({ ...draft, id: draft.id || crypto.randomUUID(), keywords: [...new Set(draft.keywords.split(/[,，、\n]+/).map(word => word.trim()).filter(Boolean))] });
            setMessage('卡包已保存。'); setDraft(blankPack);
          });
        }}>
          <h3>{draft.id ? '编辑卡包' : '新建卡包'}</h3>
          <label>卡包名称<input required maxLength={60} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })}/></label>
          <label>自动分类关键词<input maxLength={400} value={draft.keywords} onChange={event => setDraft({ ...draft, keywords: event.target.value })} placeholder="用顿号或逗号分隔"/></label>
          {draft.id && <label className="album-check"><input type="checkbox" checked={draft.archived} onChange={event => setDraft({ ...draft, archived: event.target.checked })}/> 归档此卡包</label>}
          <div><button disabled={busy} type="submit">{draft.id ? '保存卡包' : '新建卡包'}</button>{draft.id && <button type="button" onClick={() => setDraft(blankPack)}>取消编辑</button>}</div>
        </form>
      </>}
      {tab === 'people' && <>
        <label>搜索人物<input value={personSearch} onChange={event => setPersonSearch(event.target.value)} placeholder="输入人物名称"/></label>
        <label>选择人物<select value={person?.id ?? ''} onChange={event => {
          setPerson(state.characters.find(item => item.id === event.target.value) ?? null); setReplacePath('');
        }}>
          <option value="">请选择人物</option>
          {state.characters.filter(item => item.id === person?.id || item.name.toLowerCase().includes(personSearch.trim().toLowerCase()))
            .map(item => <option key={item.id} value={item.id}>{item.name} · {item.pack}</option>)}
        </select></label>
        {person && <form className="album-manager-form" onSubmit={event => {
          event.preventDefault();
          run(async () => {
            let next = person;
            if (replacePath.trim()) {
              const [match] = await post('/api/characters/scan', { path: replacePath.trim(), single: true, replaceId: person.id });
              if (match.error) throw Error(match.error);
              next = { ...next, source: match.source, entry: match.entry };
            }
            await onSavePerson(next);
            setPerson(next); setReplacePath(''); setMessage('人物已保存。');
          });
        }}>
          <label>显示名称<input required maxLength={120} value={person.name} onChange={event => setPerson({ ...person, name: event.target.value })}/></label>
          <label>所属卡包<select value={person.pack} onChange={event => setPerson({ ...person, pack: event.target.value })}>{packOptions(packs)}</select></label>
          <label>自定义封面<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) run(async () => {
              const cover = await readCover(file);
              setPerson(current => current?.id === person.id ? { ...current, cover } : current);
            });
          }}/></label>
          {person.cover && <div className="album-manager-cover"><img src={person.cover} alt="当前封面"/><button type="button" onClick={() => setPerson({ ...person, cover: '' })}>恢复默认封面</button></div>}
          {person.entry && <small className="album-source">{person.entry}</small>}
          <label>重新定位原文件<input placeholder="新的壁纸目录或网页文件地址" value={replacePath} onChange={event => setReplacePath(event.target.value)}/></label>
          <button disabled={busy} type="submit">保存人物</button>
        </form>}
      </>}
      {tab === 'import' && <>
        <div className="album-manager-form">
          <label>壁纸目录或网页文件<input value={importPath} onChange={event => setImportPath(event.target.value)}/></label>
          <div className="album-manager-actions">
            <button disabled={busy} onClick={() => preview(false)}>扫描目录</button>
            <button disabled={busy} onClick={() => preview(true)}>预览单个</button>
            <button disabled={busy || !importPath.trim()} onClick={() => run(async () => { await onSavePath(importPath.trim()); setMessage('常用目录已保存。'); })}>保存为常用目录</button>
          </div>
          <label>统一归入<select value={destination} onChange={event => { setDestination(event.target.value); setResults(items => items.map(item => ({ ...item, assignedPack: undefined }))); }}>
            <option>{AUTO_PACK}</option>{packOptions(active)}
          </select></label>
        </div>
        {results.length > 0 && <>
          <div className="album-manager-actions">
            <button onClick={() => setChosen(Object.fromEntries(results.filter(item => !item.error).map(item => [item.source, true])))}>全选可导入项</button>
            <button onClick={() => setChosen({})}>取消全选</button>
          </div>
          <ul className="album-manager-list">{results.map((item, index) => <li key={`${item.source}:${index}`}>
            <input type="checkbox" aria-label={`选择 ${item.name ?? item.source}`} disabled={!!item.error}
              checked={!!chosen[item.source]} onChange={event => setChosen({ ...chosen, [item.source]: event.target.checked })}/>
            <span><strong>{item.name ?? item.source}</strong><small>{item.error ?? `建议：${item.suggestedPack || '无可用卡包'}`}</small></span>
            {!item.error && <select aria-label={`导入 ${item.name} 到`} value={item.assignedPack ?? (destination === AUTO_PACK ? item.suggestedPack : destination)} onChange={event => {
              const assignedPack = event.target.value;
              setResults(items => items.map((value, i) => i === index ? { ...value, assignedPack } : value));
            }}><option value="" disabled>无可用卡包</option>{packOptions(active)}</select>}
          </li>)}</ul>
          <button disabled={busy || !active.length || !selected.length} onClick={() => run(async () => {
            const assignments = Object.fromEntries(selected.filter(item => item.assignedPack).map(item => [item.source, item.assignedPack]));
            const result = await onImport(selected.map(item => item.source), destination, assignments);
            setResults([]); setChosen({}); setMessage(`导入 ${result.added.length} 位，跳过 ${result.skipped.length} 位。`);
          })}>导入所选 {selected.length} 位</button>
        </>}
        <div className="album-manager-backup"><button onClick={exportBackup}>导出图册备份</button><small>包含配置、人物路径和收藏，不包含壁纸原文件。</small></div>
      </>}
      {error && <p className="album-manager-error" role="alert">{error}</p>}
      {message && <p className="album-manager-message" role="status">{message}</p>}
    </section>
  </div>;
}
