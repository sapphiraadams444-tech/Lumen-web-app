import { Sparkles } from '../ui/icons';
import { useTranslation } from 'react-i18next';
import { useAssistant } from '../../state/assistant';
import { Button } from '../ui/Button';
import { cn } from '../../lib/cn';

/**
 * "Not sure which one? Ask Lumen…" (reference: Explore). Opens the assistant panel; the
 * button stays outlined, so the screen keeps a single primary action.
 */
export function AskLumenPrompt({ text, className }: { text: string; className?: string }) {
  const { t } = useTranslation();
  const { setOpen } = useAssistant();
  return (
    <div className={cn('flex flex-wrap items-center gap-3 rounded-xl bg-surface p-4 md:px-6', className)}>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
        <Sparkles aria-hidden className="h-5 w-5" />
      </span>
      <p className="min-w-0 flex-1 basis-56 text-ink-secondary">{text}</p>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        {t('assistant.fabLabel')}
      </Button>
    </div>
  );
}
