import http from 'node:http';
import { readFile, writeFile, rename, readdir, stat, mkdir, realpath } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { removeCharacters } from './src/collection.js';
import { albumPacks, AUTO_PACK, suggestPack } from './src/albumModel.js';

const base = path.dirname(fileURLToPath(import.meta.url));
const dataPath = process.env.GOAL_MAP_STATE_PATH ?? path.join(base, 'data', 'state.json');
const appPort = Number(process.env.GOAL_MAP_PORT ?? 4319);
const wallpaperPort = Number(process.env.GOAL_MAP_WALLPAPER_PORT ?? 4321);
const videoPath = process.env.GOAL_MAP_VIDEO_PATH ?? 'C:\\Program Files (x86)\\Steam\\steamapps\\workshop\\content\\431960';
const wallpaperPaths = Object.fromEntries(['3834462128', '3781567628'].map(id => [id, `C:\\Program Files (x86)\\Steam\\steamapps\\workshop\\content\\431960\\${id}`]));
wallpaperPaths['3783759206'] = 'C:\\Program Files (x86)\\Steam\\steamapps\\workshop\\content\\431960\\3783759206';
const defaults = [
  { id: '3834462128', name: '旋律 · 花浴佳人', short: '旋律', pack: '交错战线' },
  { id: '3781567628', name: '信浓 · 相融一梦', short: '信浓', pack: '碧蓝航线' },
  { id: '3783759206', name: '约克城II · 交错的温柔时光', short: '约克城II', pack: '碧蓝航线' },
];
const entryOf = character => character.entry ?? (wallpaperPaths[character.id] && path.join(wallpaperPaths[character.id], 'index.html'));
const entryKey = entry => entry ? path.normalize(entry).toLowerCase() : '';
async function savedState() { try { return JSON.parse(await readFile(dataPath, 'utf8')); } catch { return null; } }
async function describe(candidate) {
  try {
    const source = await realpath(candidate);
    const folder = (await stat(source)).isDirectory() ? source : path.dirname(source);
    const meta = await readFile(path.join(folder, 'project.json'), 'utf8').then(JSON.parse).catch(() => ({}));
    const entry = (await stat(source)).isFile() ? source : path.resolve(folder, typeof meta?.file === 'string' && /\.html?$/i.test(meta.file) ? meta.file : 'index.html');
    if (!/\.html?$/i.test(entry) || !(await stat(entry)).isFile() || !entry.startsWith(folder + path.sep)) throw Error('缺少有效网页入口');
    const resolved = await realpath(entry);
    if (!resolved.toLowerCase().startsWith(folder.toLowerCase() + path.sep)) throw Error('无效网页入口');
    const name = typeof meta?.title === 'string' && meta.title.trim() ? meta.title.trim() : path.basename(folder);
    return { name, short: name, source: folder, entry: resolved };
  } catch { return { source: candidate, error: '缺少有效网页入口' }; }
}
async function requestBody(req) {
  let body = '';
  for await (const chunk of req) { body += chunk; if (body.length > 5_000_000) throw Error('Data too large'); }
  return JSON.parse(body);
}
async function scan(root) {
  const entries = await readdir(root, { withFileTypes: true });
  const folders = entries.filter(item => item.isDirectory() && /^\d+$/.test(item.name)).map(item => path.join(root, item.name));
  const candidates = [];
  for (const folder of folders) {
    candidates.push(await describe(folder));
    for (const item of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
      if (item.isDirectory() && /^\d+$/.test(item.name)) candidates.push(await describe(path.join(folder, item.name)));
    }
  }
  return candidates;
}
async function saveCharactersMd(characters) {
  const lines = ['# 壁纸人物原地址', '', '| 卡包 | 人物 | 原始目录 | 网页入口 |', '| --- | --- | --- | --- |'];
  for (const character of characters) lines.push(`| ${character.pack} | ${character.name.replaceAll('|', ' ')} | ${character.source ?? wallpaperPaths[character.id]} | ${character.entry ?? path.join(wallpaperPaths[character.id], 'index.html')} |`);
  const mdPath = process.env.GOAL_MAP_STATE_PATH ? path.join(path.dirname(dataPath), '人物壁纸来源.md') : path.join(base, '人物壁纸来源.md');
  await writeFile(mdPath, lines.join('\n') + '\n');
}
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.lua': 'text/plain; charset=utf-8', '.atlas': 'text/plain; charset=utf-8', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.webm': 'video/webm', '.gif': 'image/gif', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
let saveQueue = Promise.resolve();
let videoIndex = new Map();

function json(res, code, value) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

async function videos() {
  const found = new Map();
  async function visit(folder) {
    for (const item of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
      const file = path.join(folder, item.name);
      if (item.isDirectory()) await visit(file);
      else if (item.isFile() && /\.(webm|mp4)$/i.test(item.name)) found.set(path.relative(videoPath, file).replaceAll('\\', '/'), file);
    }
  }
  await visit(videoPath);
  videoIndex = found;
  return [...found.keys()];
}

async function serveVideo(req, res, name) {
  if (!videoIndex.has(name)) await videos();
  const file = videoIndex.get(name);
  if (!file) return json(res, 404, { error: 'Video missing' });
  const { size } = await stat(file);
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  let start = range ? Number(range[1] || 0) : 0;
  let end = range && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start >= size || end < start) {
    res.writeHead(416, { 'Content-Range': `bytes */${size}` });
    return res.end();
  }
  res.writeHead(range ? 206 : 200, { 'Content-Type': file.toLowerCase().endsWith('.mp4') ? 'video/mp4' : 'video/webm', 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, ...(range ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}) });
  createReadStream(file, { start, end }).pipe(res);
}

async function handler(req, res) {
  const url = new URL(req.url, 'http://127.0.0.1:4319');
  if (url.pathname === '/api/config') return json(res, 200, { demo: process.env.GOAL_MAP_DEMO === '1', wallpaperOrigin: `http://127.0.0.1:${wallpaperPort}` });
  if (url.pathname === '/api/album/version' && req.method === 'GET') return json(res, 200, { version: 1 });
  if (url.pathname === '/api/characters' && req.method === 'GET') return json(res, 200, (await savedState())?.characters ?? defaults);
  if (url.pathname === '/api/characters/scan' && req.method === 'POST') {
    try {
      const { path: folder, single, replaceId } = await requestBody(req);
      const state = await savedState();
      const people = (state?.characters ?? defaults).filter(item => item.id !== replaceId);
      const known = new Set(people.map(item => entryKey(entryOf(item))).filter(Boolean));
      const packs = albumPacks(state);
      const candidates = single ? [await describe(folder)] : await scan(folder);
      const preview = candidates.map(item => {
        if (item.error) return item;
        if (known.has(entryKey(item.entry))) return { ...item, error: '已经导入' };
        return { ...item, suggestedPack: suggestPack(item.name, packs) };
      });
      return json(res, 200, preview);
    }
    catch { return json(res, 400, { error: '无法扫描这个目录' }); }
  }
  if (url.pathname === '/api/characters/import' && req.method === 'POST') {
    try {
      const { paths, pack, assignments } = await requestBody(req);
      if (!Array.isArray(paths) || !paths.every(item => typeof item === 'string')) return json(res, 400, { error: '导入参数无效' });
      await saveQueue.catch(() => {});
      const state = (await savedState()) ?? { nodes: [], events: [], celebrationIndex: 0, collection: { focusSeconds: 0, keys: 0, cards: [] } };
      const packs = albumPacks(state);
      const allowed = new Set(packs.filter(item => !item.archived).map(item => item.name));
      if (pack !== AUTO_PACK && !allowed.has(pack)) return json(res, 400, { error: '请选择有效卡包' });
      const characters = [...(state.characters ?? defaults)];
      const known = new Set(characters.map(item => entryKey(entryOf(item))).filter(Boolean));
      const added = [], skipped = [];
      for (const input of paths) {
        const item = await describe(input);
        const destination = assignments?.[input] ?? (pack === AUTO_PACK ? suggestPack(item.name ?? '', packs) : pack);
        if (item.error || known.has(entryKey(item.entry)) || !allowed.has(destination)) { skipped.push(input); continue; }
        const character = { ...item, id: crypto.randomUUID(), pack: destination };
        characters.push(character); added.push(character); known.add(entryKey(item.entry));
      }
      saveQueue = saveQueue.catch(() => {}).then(async () => {
        const current = await savedState() ?? state;
        const merged = [...(current.characters ?? defaults)];
        const existing = new Set(merged.map(item => entryKey(entryOf(item))).filter(Boolean));
        for (const item of added) {
          if (existing.has(entryKey(item.entry))) { skipped.push(item.source); continue; }
          existing.add(entryKey(item.entry));
          merged.push(item);
        }
        const savedIds = new Set(merged.map(item => item.id));
        const temp = `${dataPath}.${crypto.randomUUID()}.tmp`;
        await writeFile(temp, JSON.stringify({ ...current, characters: merged }, null, 2));
        await rename(temp, dataPath);
        await saveCharactersMd(merged);
        return { added: added.filter(item => savedIds.has(item.id)), skipped, characters: merged };
      });
      return json(res, 200, await saveQueue);
    } catch { return json(res, 400, { error: '导入失败' }); }
  }
  if (url.pathname === '/api/characters/delete' && req.method === 'POST') {
    try {
      const body = await requestBody(req);
      if (!body || typeof body !== 'object') return json(res, 400, { error: '删除参数无效' });
      const ids = body.ids ?? (body.id ? [body.id] : []);
      const selectedPacks = body.packs ?? (body.pack ? [body.pack] : []);
      if (!Array.isArray(ids) || !Array.isArray(selectedPacks) || !ids.every(id => typeof id === 'string') || !selectedPacks.every(pack => typeof pack === 'string') || !ids.length && !selectedPacks.length) return json(res, 400, { error: '删除参数无效' });
      await saveQueue.catch(() => {});
      const state = await savedState();
      if (!state) return json(res, 404, { error: '没有保存数据' });
      const result = removeCharacters({ ...state, characters: state.characters ?? defaults }, { ids, packs: selectedPacks });
      if (!result) return json(res, 404, { error: '人物不存在' });
      const next = result.state;
      saveQueue = saveQueue.catch(() => {}).then(async () => {
        const temp = `${dataPath}.${crypto.randomUUID()}.tmp`;
        await writeFile(temp, JSON.stringify(next, null, 2));
        await rename(temp, dataPath);
        await saveCharactersMd(next.characters);
      });
      await saveQueue;
      return json(res, 200, result);
    } catch { return json(res, 500, { error: '删除失败' }); }
  }
  if (url.pathname === '/api/state' && req.method === 'GET') {
    try { return json(res, 200, JSON.parse(await readFile(dataPath, 'utf8'))); }
    catch (error) { return error.code === 'ENOENT' ? json(res, 200, null) : json(res, 500, { error: 'Cannot read saved data' }); }
  }
  if (url.pathname === '/api/state' && req.method === 'PUT') {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 5_000_000) return json(res, 413, { error: 'Data too large' });
    }
    let state;
    try { state = JSON.parse(body); }
    catch { return json(res, 400, { error: 'Invalid JSON' }); }
    if (!state || !Array.isArray(state.nodes) || !Array.isArray(state.events) || !Number.isInteger(state.celebrationIndex)) return json(res, 400, { error: 'Invalid state' });
    if (state.canvases !== undefined && (!Array.isArray(state.canvases) || !state.canvases.length || !state.canvases.every(canvas => canvas && typeof canvas.id === 'string' && typeof canvas.name === 'string' && Array.isArray(canvas.nodes) && Array.isArray(canvas.events) && Number.isInteger(canvas.celebrationIndex)) || !state.canvases.some(canvas => canvas.id === state.activeCanvasId))) return json(res, 400, { error: 'Invalid canvases' });
    if (state.collection !== undefined && (!state.collection || !Number.isInteger(state.collection.focusSeconds) || state.collection.focusSeconds < 0 || !Number.isInteger(state.collection.keys) || state.collection.keys < 0 || !Array.isArray(state.collection.cards) || !state.collection.cards.every(card => card && typeof card.id === 'string' && typeof card.pack === 'string' && typeof card.rarity === 'string' && typeof card.obtainedAt === 'string'))) return json(res, 400, { error: 'Invalid collection' });
    saveQueue = saveQueue.catch(() => {}).then(async () => {
      await mkdir(path.dirname(dataPath), { recursive: true });
      const previous = await savedState();
      const temp = `${dataPath}.${crypto.randomUUID()}.tmp`;
      await writeFile(temp, JSON.stringify(state, null, 2));
      await rename(temp, dataPath);
      if (Array.isArray(state.characters) && JSON.stringify(previous?.characters) !== JSON.stringify(state.characters)) await saveCharactersMd(state.characters);
    });
    try { await saveQueue; return json(res, 200, { ok: true }); }
    catch { return json(res, 500, { error: 'Cannot save data' }); }
  }
  if (url.pathname === '/api/videos' && req.method === 'GET') return json(res, 200, await videos());
  if (url.pathname.startsWith('/api/video/') && req.method === 'GET') return serveVideo(req, res, decodeURIComponent(url.pathname.slice(11)));
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  const file = path.resolve(base, 'dist', '.' + decodeURIComponent(url.pathname));
  const dist = path.resolve(base, 'dist');
  if (!file.startsWith(dist + path.sep) && file !== dist) return json(res, 403, { error: 'Forbidden' });
  let target = file;
  try { if (!(await stat(target)).isFile()) target = path.join(dist, 'index.html'); }
  catch { target = path.join(dist, 'index.html'); }
  try {
    const data = await readFile(target);
    res.writeHead(200, { 'Content-Type': types[path.extname(target)] ?? 'application/octet-stream' });
    res.end(data);
  } catch { json(res, 404, { error: 'Build the app first' }); }
}

http.createServer((req, res) => handler(req, res).catch(error => {
  console.error(error);
  if (!res.headersSent) json(res, 500, { error: 'Server error' });
})).listen(appPort, '127.0.0.1', () => console.log(`目标能量地图已启动 http://127.0.0.1:${appPort}`));

http.createServer(async (req, res) => {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  let file, wallpaperPath;
  try {
    const parts = decodeURIComponent(new URL(req.url, 'http://127.0.0.1:4321').pathname).split('/').filter(Boolean);
    const character = ((await savedState())?.characters ?? defaults).find(item => item.id === parts[0]);
    wallpaperPath = character?.source ?? wallpaperPaths[parts[0]];
    if (!wallpaperPath) return json(res, 404, { error: 'Wallpaper missing' });
    file = path.resolve(wallpaperPath, parts.slice(1).join(path.sep) || (character?.entry ? path.relative(wallpaperPath, character.entry) : 'index.html'));
  }
  catch { return json(res, 400, { error: 'Invalid path' }); }
  if (!file.startsWith(wallpaperPath + path.sep)) return json(res, 403, { error: 'Forbidden' });
  try {
    if (!(await stat(file)).isFile()) return json(res, 404, { error: 'File missing' });
    res.writeHead(200, { 'Content-Type': types[path.extname(file).toLowerCase()] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  } catch { json(res, 404, { error: 'File missing' }); }
}).listen(wallpaperPort, '127.0.0.1', () => console.log(`动态壁纸已启动 http://127.0.0.1:${wallpaperPort}`));
