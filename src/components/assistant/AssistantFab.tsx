import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { Sparkles } from '../ui/icons';
import { useTranslation } from 'react-i18next';
import { useAssistant } from '../../state/assistant';

/**
 * Floating "Ask Lumen" button on every signed-in screen, stacked above the bottom nav and
 * any sticky action bar. Deliberately secondary: white, not the filled accent of primary CTAs.
 */
export function AssistantFab() {
  const { t } = useTranslation();
  const { open, setOpen } = useAssistant();
  const [params, setParams] = useSearchParams();

  // Deep link for screenshots and demos: ?assistant=open
  useEffect(() => {
    if (params.get('assistant') === 'open') {
      setOpen(true);
      const next = new URLSearchParams(params);
      next.delete('assistant');
      setParams(next, { replace: true });
    }
  }, [params, setOpen, setParams]);

  if (open) return null;
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label={t('assistant.fabAria')}
      className="fixed right-4 z-fab flex h-14 min-w-14 items-center justify-center gap-2 rounded-full border-1.5 border-ink bg-surface px-4 font-bold text-ink shadow-raised transition-transform duration-fast active:scale-95 md:right-6"
      style={{ bottom: 'calc(var(--bottom-nav-h, 0px) + var(--action-bar-h, 0px) + 16px)' }}
    >
      <Sparkles aria-hidden className="h-6 w-6 shrink-0 text-accent" />
      <span className="hidden md:inline">{t('assistant.fabLabel')}</span>
    </button>
  );
}
