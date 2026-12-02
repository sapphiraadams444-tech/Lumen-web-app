import { lazy, Suspense } from 'react';
import { useAssistant } from '../../state/assistant';
import { AssistantFab } from './AssistantFab';

// The panel (cards, chat UI) is its own chunk: it only downloads the first time someone opens it.
const Panel = lazy(() => import('./AssistantPanel').then((m) => ({ default: m.AssistantPanel })));

/** Floating button + chat panel, mounted by every signed-in layout. */
export function AssistantGate() {
  const { open } = useAssistant();
  return (
    <>
      <AssistantFab />
      <Suspense fallback={null}>
      {open && <Panel />}
      </Suspense>
    </>
  );
}
