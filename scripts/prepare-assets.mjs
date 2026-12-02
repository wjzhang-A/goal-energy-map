import { access, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exists = file => access(file).then(()=>true,()=>false);
const people = JSON.parse(await readFile(path.join(base,'demo/characters.json'),'utf8'));
const archives = [{name:'interface.zip',to:'public',check:'public/pets/qq/zayan.png'},
  {name:'videos.zip',to:'demo/runtime/videos',check:'demo/runtime/videos/reward-01.mp4'},
  ...people.map(p=>({name:`character-${p.id}.zip`,to:`demo/runtime/characters/${p.id}`,check:`demo/runtime/characters/${p.id}/index.html`}))];
for (const item of archives) {
  if (await exists(path.join(base,item.check))) continue;
  const zip = path.join(base,'demo/assets',item.name), destination = path.join(base,item.to);
  if (!await exists(zip)) throw Error(`缺少素材包：${item.name}。请下载完整仓库。`);
  await mkdir(destination,{recursive:true});
  const result = process.platform === 'win32'
    ? spawnSync(path.join(process.env.SystemRoot ?? 'C:/Windows','System32/tar.exe'),['-xf',zip,'-C',destination],{stdio:'inherit',windowsHide:true})
    : spawnSync('unzip',['-oq',zip,'-d',destination],{stdio:'inherit'});
  if (result.status!==0 || !await exists(path.join(base,item.check))) throw Error(`无法解压 ${item.name}，请手动解压到 ${item.to}。`);
  console.log(`素材就绪：${item.name}`);
}
