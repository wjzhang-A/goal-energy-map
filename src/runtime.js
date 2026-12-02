export const wallpaperUrl = (id, file = '') => `${window.__GOAL_MAP_CONFIG__?.wallpaperOrigin ?? 'http://127.0.0.1:4321'}/${encodeURIComponent(id)}/${file}`;
