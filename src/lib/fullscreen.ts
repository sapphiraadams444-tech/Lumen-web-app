import { useEffect, useState } from 'react';

/**
 * Full-screen mode for a panel (the Studio board, the Arduino bench). The page shows the panel as a fixed
 * overlay in every browser; where the browser allows it (not iPhone Safari) the whole page also goes full screen,
 * hiding the browser's own bars. Esc, the browser's own exit, or `set(false)` all leave both.
 */
export function useFullscreen(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(false);
  const set = (next: boolean) => {
    setOn(next);
    const el = document.documentElement;
    if (next && !document.fullscreenElement) void el.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => undefined);
    if (!next && document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
  };
  useEffect(() => {
    if (!on) return;
    let native = false;
    const sync = () => {
      if (document.fullscreenElement) native = true;
      else if (native) setOn(false); // left the browser's full screen (Esc, swipe, its own button)
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOn(false);
      if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
    };
    document.addEventListener('fullscreenchange', sync);
    window.addEventListener('keydown', key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      window.removeEventListener('keydown', key);
      document.body.style.overflow = overflow;
    };
  }, [on]);
  // Leaving the page while full screen: let the browser go back too.
  useEffect(
    () => () => {
      if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
    },
    [],
  );
  return [on, set];
}
