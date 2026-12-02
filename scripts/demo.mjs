import './prepare-assets.mjs';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync, spawn } from 'node:child_process';
import { createDemoState } from '../demo/state.mjs';
const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const statePath = path.join(base,'data/demo-state.json');
await mkdir(path.dirname(statePath),{recursive:true});
try { await access(statePath); }
catch { await writeFile(statePath,JSON.stringify(createDemoState(base,JSON.parse(await readFile(path.join(base,'demo/characters.json'),'utf8'))),null,2)); }
try { await access(path.join(base,'dist/index.html')); }
catch { const result=spawnSync(process.execPath,['node_modules/vite/bin/vite.js','build'],{cwd:base,stdio:'inherit'}); if(result.status!==0) process.exit(1); }
process.env.GOAL_MAP_STATE_PATH=statePath;
process.env.GOAL_MAP_PORT='4339';
process.env.GOAL_MAP_WALLPAPER_PORT='4341';
process.env.GOAL_MAP_VIDEO_PATH=path.join(base,'demo/runtime/videos');
process.env.GOAL_MAP_DEMO='1';
console.log('演示入口：http://127.0.0.1:4339/demo.html（独立数据，不影响正式任务）');
await import('../server.mjs');

if (process.env.GOAL_MAP_OPEN === '1' && process.platform === 'win32') {
  await fetch('http://127.0.0.1:4339/api/config');
  spawn('explorer.exe',['http://127.0.0.1:4339/demo.html'],{detached:true,stdio:'ignore',windowsHide:true}).unref();
}
