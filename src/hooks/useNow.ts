import { useState } from 'react';

/** "Now" captured once per mount, so render stays pure (no Date.now() during render). */
export function useNow(): number {
  const [now] = useState(() => Date.now());
  return now;
}
