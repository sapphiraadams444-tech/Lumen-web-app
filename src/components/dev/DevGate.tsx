import { lazy, Suspense } from 'react';
import { useDev } from '../../state/dev';

const DevPanel = lazy(() => import('./DevPanel').then((m) => ({ default: m.DevPanel })));

/** Downloads the dev panel only when ?dev=1 has switched it on: zero cost for real learners. */
export function DevGate() {
  const { flags } = useDev();
  if (!flags.panel) return null;
  return (
    <Suspense fallback={null}>
      <DevPanel />
    </Suspense>
  );
}
