import path from 'node:path';
import { RARITIES } from '../src/collection.js';
import { newPet } from '../src/pet.js';

export function createDemoState(base, people, now = new Date()) {
  const at = now.toISOString();
  const date = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const task = (id, parentId, title, kind = 'task', extra = {}) => ({id,parentId,title,kind,due:'',done:false,collapsed:false,...extra});
  const nodes = [
    task('demo-root',null,'把大目标，变成今天的一小步','goal'),
    task('demo-plan','demo-root','拆分计划','stage'),
    task('demo-write','demo-plan','写下你想完成的目标','task',{done:true,completedAt:at,firstRewardedAt:at}),
    task('demo-small','demo-plan','把目标拆成一个今天能完成的动作','task',{due:date,starred:true}),
    task('demo-learn','demo-root','开始专注','stage'),
    task('demo-read','demo-learn','阅读 10 分钟，记下一条收获','task',{due:date}),
    task('demo-note','demo-learn','整理笔记，给自己一点正反馈'),
    task('demo-reward','demo-root','奖励与陪伴','stage'),
    task('demo-card','demo-reward','去图册看看闪卡和互动神秘卡'),
    task('demo-pet','demo-reward','用元宝照顾企鹅伙伴')
  ];
  const characters = people.map(person => ({...person,favorite:true,source:path.join(base,'demo','runtime','characters',person.id),entry:path.join(base,'demo','runtime','characters',person.id,'index.html')}));
  const cards = characters.flatMap((person,index) => RARITIES.flatMap(tier => tier.effects.filter((_,i) => index===0 || i===0).map(([effect]) => ({id:`demo:${person.id}:${effect}`,wallpaperId:person.id,pack:person.pack,rarity:tier.code,effect,obtainedAt:at}))));
  return {nodes,events:[],celebrationIndex:0,characters,collection:{focusSeconds:0,keys:200,cards,fragments:{UR:5,SSR:10,SR:50,R:0,N:0},pity:{UR:0,SSR:0,SR:0},migrationVersion:1,starredPoolIds:characters.slice(0,3).map(p=>p.id)},pet:{...newPet(at),coins:150,growth:120}};
}
