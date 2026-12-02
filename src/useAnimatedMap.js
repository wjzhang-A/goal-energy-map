import { useLayoutEffect, useRef, useState } from 'react';

// React Flow positions and edge paths must advance together during layout changes.
export function useAnimatedMap(target, canvasId) {
  const shown = useRef(target);
  const previousCanvas = useRef(canvasId);
  const [frame, setFrame] = useState(target);
  useLayoutEffect(() => {
    if (!shown.current.nodes.length || previousCanvas.current !== canvasId || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      previousCanvas.current = canvasId; shown.current = target; setFrame(target); return;
    }
    const before = new Map(shown.current.nodes.map(n => [n.id, n]));
    const after = new Map(target.nodes.map(n => [n.id, n]));
    if (before.size === after.size && target.nodes.every(n => {
      const old = before.get(n.id);
      return old && old.position.x === n.position.x && old.position.y === n.position.y;
    })) {
      shown.current = target; setFrame(target); return;
    }
    const start = performance.now();
    let raf;
    const parentPosition = (node, pool) => {
      let parent = node.data.item.parentId;
      while (parent) {
        if (pool.has(parent)) return pool.get(parent).position;
        parent = before.get(parent)?.data.item.parentId;
      }
      return node.position;
    };
    const exiting = [...before.values()].filter(n => !after.has(n.id));
    const edges = [...target.edges, ...shown.current.edges.filter(e => !target.edges.some(next => next.id === e.id))];
    const tick = now => {
      const p = Math.max(0, Math.min(1, (now - start) / 320));
      const t = 1 - (1 - p) ** 3;
      const nodes = [...target.nodes, ...exiting].map(n => {
        const old = before.get(n.id), next = after.get(n.id);
        const from = old?.position ?? parentPosition(n, before);
        const to = next?.position ?? parentPosition(n, after);
        const opacity = next ? old ? 1 : t : 1 - t;
        return { ...n, position: { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t },
          style: { ...n.style, opacity, pointerEvents: next ? undefined : 'none' } };
      });
      const current = p === 1 ? target : { nodes, edges: edges.map(e => ({ ...e, style: { ...e.style, opacity: target.edges.some(n => n.id === e.id) ? 1 : 1 - t } })) };
      shown.current = current; setFrame(current);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, canvasId]);
  return frame;
}
