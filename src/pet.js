const hour = 3_600_000;
export const PET_SHOP = {
  food: { name: '香香饭', price: 10, action: 'chifan', description: '饱食 +30' },
  bath: { name: '泡泡浴', price: 5, action: 'xizao', description: '清洁 +40' },
  play: { name: '开心玩具', price: 20, action: 'xiuxian', description: '心情 +30 · 亲密 +5' },
  care: { name: '护理包', price: 20, action: 'xiuxian', description: '恢复状态 · 解除长期疏于照顾需再专注 30 分钟' },
  feast: { name: '美味大餐', price: 25, level: 2, action: 'chifan', description: 'Lv.2 解锁 · 饱食 +60 · 心情 +15' },
  ribbon: { name: '星星胸针', price: 100, level: 3, permanent: true, action: 'xiuxian', description: 'Lv.3 解锁 · 永久装饰' },
  crown: { name: '小皇冠', price: 200, level: 5, permanent: true, action: 'xiuxian', description: 'Lv.5 解锁 · 永久装饰' },
};
export function newPet(now) {
  return { coins: 30, hunger: 80, clean: 80, mood: 80, growth: 0, bond: 0, updatedAt: now, lastStudyAt: now,
    focusSeconds: 0, qualifySeconds: 0, neglect: 0, recoverySeconds: 0, played: false, cared: false,
    taskDays: {}, claimedTasks: [], settledSessions: [], transactions: [] };
}
export function settlePet(pet, now) {
  const elapsed = Math.min(24, Math.max(0, (Date.parse(now) - Date.parse(pet.updatedAt)) / hour));
  const absent = Math.max(0, (Date.parse(now) - Date.parse(pet.lastStudyAt)) / hour);
  const severity = absent >= 168 ? 3 : absent >= 72 ? 2 : absent >= 36 ? 1 : 0;
  const raised = severity > pet.neglect;
  const next = { ...pet, updatedAt: now, hunger: Math.max(5, pet.hunger - elapsed * 2), clean: Math.max(5, pet.clean - elapsed),
    mood: Math.max(5, pet.mood - elapsed - (raised ? severity === 1 ? 10 : severity === 2 ? 25 : 30 : 0)),
    neglect: Math.max(pet.neglect, severity), ...(raised ? { recoverySeconds: 0, played: false, cared: false } : {}) };
  return next;
}
function recovered(pet) {
  const enough = pet.neglect === 1 ? pet.recoverySeconds >= 900 : pet.recoverySeconds >= 1800;
  if (pet.neglect && enough && (pet.neglect < 2 || pet.played) && (pet.neglect < 3 || pet.cared)) {
    return { ...pet, neglect: 0, mood: Math.max(60, pet.mood), played: false, cared: false, recoverySeconds: 0 };
  }
  return pet;
}
function log(pet, entry) { return { ...pet, transactions: [...pet.transactions, entry].slice(-200) }; }
export function rewardPetTask(state, taskId, now) {
  const pet = settlePet(state.pet ?? newPet(now), now);
  if (pet.claimedTasks.includes(taskId)) return state;
  const date = new Date(now).toLocaleDateString('en-CA');
  const used = pet.taskDays[date] ?? 0;
  const coins = Math.min(10, Math.max(0, 30 - used));
  return { ...state, pet: log({ ...pet, coins: pet.coins + coins, growth: pet.growth + 5,
    taskDays: { ...pet.taskDays, [date]: used + coins }, claimedTasks: [...pet.claimedTasks, taskId] },
    { id: `task:${taskId}`, at: now, label: '首次完成任务', coins, growth: 5 }) };
}
export function rewardPetFocus(state, sessionId, seconds, now) {
  const pet = settlePet(state.pet ?? newPet(now), now);
  if (!(seconds > 0) || pet.settledSessions.includes(sessionId)) return state;
  const total = pet.focusSeconds + seconds;
  const coins = Math.floor(total / 60) - Math.floor(pet.focusSeconds / 60);
  const qualifies = pet.qualifySeconds + seconds >= 600;
  const bonus = !pet.neglect && pet.hunger >= 20 && pet.clean >= 20 && pet.mood >= 40;
  const growth = coins + (bonus ? Math.floor(total / 300) - Math.floor(pet.focusSeconds / 300) : 0);
  const next = recovered({ ...pet, coins: pet.coins + coins, growth: pet.growth + growth, focusSeconds: total,
    qualifySeconds: (pet.qualifySeconds + seconds) % 600, lastStudyAt: qualifies ? now : pet.lastStudyAt,
    recoverySeconds: pet.recoverySeconds + seconds, settledSessions: [...pet.settledSessions, sessionId] });
  return { ...state, pet: log(next, { id: `focus:${sessionId}`, at: now, label: '专注结算', coins, growth }) };
}
export function buyPetItem(state, itemId, now) {
  const item = PET_SHOP[itemId];
  if (!item || !state.pet) return null;
  const pet = settlePet(state.pet, now);
  if (pet.coins < item.price || 1 + Math.floor(pet.growth / 60) < (item.level ?? 1) || (item.permanent && pet.decorations?.includes(itemId)) || (itemId === 'care' && (pet.neglect < 3 || pet.cared))) return null;
  const gains = itemId === 'food' ? { hunger: Math.min(100, pet.hunger + 30) }
    : itemId === 'bath' ? { clean: Math.min(100, pet.clean + 40) }
    : itemId === 'play' ? { mood: Math.min(100, pet.mood + 30), bond: pet.bond + 5, played: true }
    : itemId === 'feast' ? { hunger: Math.min(100, pet.hunger + 60), mood: Math.min(100, pet.mood + 15) }
    : item.permanent ? { decorations: [...(pet.decorations ?? []), itemId] }
    : { hunger: Math.max(60, pet.hunger), clean: Math.max(60, pet.clean), mood: Math.max(40, pet.mood), cared: true };
  return { ...state, pet: log(recovered({ ...pet, ...gains, coins: pet.coins - item.price }),
    { id: `shop:${now}`, at: now, label: item.name, coins: -item.price }) };
}
export function petStatus(pet) {
  if (pet.neglect === 3) return pet.cared ? '护理中 · 再陪我学习一会儿' : '需要护理';
  if (pet.neglect === 2) return '闹别扭';
  if (pet.neglect === 1) return '有点想你';
  if (pet.hunger < 20) return '肚子饿啦';
  if (pet.clean < 20) return '想洗澡';
  return pet.mood < 40 ? '想陪你玩' : '精神满满';
}
