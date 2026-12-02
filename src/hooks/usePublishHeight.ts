import { useEffect, useRef } from 'react';

/**
 * Publishes an element's live height as a CSS variable on <html> (e.g. --bottom-nav-h),
 * so other fixed elements (sticky bars, the AI button) can stack above it, even when
 * labels wrap in longer languages. Hidden elements report 0.
 *
 * Performance: uses the size ResizeObserver already measured (no forced layout from
 * reading offsetHeight) and only touches the root variable when the value changes,
 * because every write restyles the whole document.
 */
export function usePublishHeight<T extends HTMLElement>(cssVar: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    let last = -1;
    const ro = new ResizeObserver(([entry]) => {
      const box = entry.borderBoxSize?.[0];
      const height = Math.round(box ? box.blockSize : entry.contentRect.height);
      if (height !== last) {
        last = height;
        root.style.setProperty(cssVar, `${height}px`);
      }
    });
    ro.observe(el, { box: 'border-box' });
    return () => {
      ro.disconnect();
      root.style.removeProperty(cssVar);
    };
  }, [cssVar]);
  return ref;
}
