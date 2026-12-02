import React, { useEffect, useRef } from 'react';
import { gsap } from 'gsap';

// Count Up feedback uses the animation engine already installed in this project.
export function EnergyCount({ value }) {
  const element = useRef(null);
  const number = useRef({ value });
  useEffect(() => {
    const target = element.current;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      number.current.value = value;
      target.textContent = String(value);
      return;
    }
    const animation = gsap.to(number.current, { value, duration: 0.65, ease: 'power2.out', onUpdate: () => { target.textContent = String(Math.round(number.current.value)); } });
    return () => animation.kill();
  }, [value]);
  return <span ref={element} className="energy-count" aria-label={String(value)}>{value}</span>;
}
