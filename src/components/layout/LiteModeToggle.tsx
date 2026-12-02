import { Feather } from '../ui/icons';
import { useTranslation } from 'react-i18next';
import { useSettings } from '../../state/settings';
import { useToast } from '../ui/Toast';
import { Switch } from '../ui/Switch';
import { cn } from '../../lib/cn';
import { useFormat } from '../../i18n/format';
import { useLearner } from '../../state/learner';

/** Confirms the change in words (not just a colour change). */
function useLiteToggle() {
  const { t } = useTranslation();
  const { settings, toggleLiteMode } = useSettings();
  const toast = useToast();
  return {
    on: settings.liteMode,
    toggle: () => {
      toast.show({ message: settings.liteMode ? t('lite.toastOff') : t('lite.toastOn'), tone: 'info' });
      toggleLiteMode();
    },
  };
}

/** Header pill (tablet, desktop, focus pages): "Lite mode", and when on, the data it saved plus an "On" tag. */
export function LiteModePill({ className }: { className?: string }) {
  const { t } = useTranslation();
  const f = useFormat();
  const { state } = useLearner();
  const { on, toggle } = useLiteToggle();
  const saved = on && state.dataSavedMb > 0 ? t('lite.pillSaved', { mb: f.decimal(state.dataSavedMb) }) : null;
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={toggle}
      className={cn(
        'inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full border-1.5 px-4 text-sm font-semibold transition-colors duration-fast',
        on ? 'border-accent bg-accent-soft text-accent-strong' : 'border-line-outline bg-surface text-ink hover:border-ink',
        className,
      )}
    >
      <Feather aria-hidden className="h-5 w-5 shrink-0" filled={on} />
      <span>
        {t('lite.label')}
        {saved && <span className="font-normal max-lg:sr-only">{saved}</span>}
      </span>
      {on && (
        <span aria-hidden className="rounded-full bg-accent px-2 text-xs font-bold text-ink-inverse">
          {t('common.on')}
        </span>
      )}
    </button>
  );
}

/** Mobile top bar: icon-only 44px toggle. State shows as fill + pale indigo, and aria-pressed. */
export function LiteModeIconButton() {
  const { t } = useTranslation();
  const { on, toggle } = useLiteToggle();
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={t('lite.label')}
      title={t('lite.label')}
      onClick={toggle}
      className={cn(
        'inline-flex h-11 w-11 items-center justify-center rounded-full border-1.5 transition-colors duration-fast',
        on ? 'border-accent bg-accent-soft text-accent-strong' : 'border-line-outline bg-surface text-ink hover:border-ink',
      )}
    >
      <Feather aria-hidden className="h-5 w-5" filled={on} />
    </button>
  );
}

/** Full switch row for Settings. */
export function LiteModeSwitch({ className, compact }: { className?: string; compact?: boolean }) {
  const { t } = useTranslation();
  const { on, toggle } = useLiteToggle();
  return (
    <Switch
      icon={Feather}
      label={t('lite.label')}
      description={compact ? undefined : t('lite.description')}
      compact={compact}
      checked={on}
      onChange={toggle}
      className={className}
    />
  );
}
