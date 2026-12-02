import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, Globe } from '../ui/icons';
import { useTranslation } from 'react-i18next';
import { useSettings } from '../../state/settings';
import { LANGUAGE_NAMES, SUPPORTED_LANGUAGES, type Language } from '../../i18n/languages';
import { cn } from '../../lib/cn';

/** Current interface language and a setter that persists it (settings store → i18n → <html lang>). */
export function useLanguage() {
  const { settings, update } = useSettings();
  return { language: settings.language, setLanguage: (language: Language) => update({ language }) };
}

interface LanguageSwitcherProps {
  /**
   * pill: globe + code beside Lite mode (tablet/desktop headers).
   * icon: 44px globe button (Home top bar on phones).
   * row: a "Change" button for the Language row in Profile and settings.
   */
  variant?: 'pill' | 'icon' | 'row';
  className?: string;
}

/**
 * Language picker: a small menu of the four languages, each in its own name with a check on the
 * current one (menuitemradio). Escape or a click outside closes it; arrow keys move through it.
 */
export function LanguageSwitcher({ variant = 'pill', className }: LanguageSwitcherProps) {
  const { t } = useTranslation();
  const { language, setLanguage } = useLanguage();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const current = LANGUAGE_NAMES[language];

  // Close on a click outside.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  // Opening moves focus to the current language.
  useEffect(() => {
    if (open) itemRefs.current[SUPPORTED_LANGUAGES.indexOf(language)]?.focus();
  }, [open, language]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };
  const choose = (lng: Language) => {
    setLanguage(lng);
    close();
  };
  const onMenuKey = (e: KeyboardEvent) => {
    const i = itemRefs.current.findIndex((el) => el === document.activeElement);
    const n = SUPPORTED_LANGUAGES.length;
    let next = -1;
    if (e.key === 'ArrowDown') next = (i + 1) % n;
    if (e.key === 'ArrowUp') next = (i - 1 + n) % n;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = n - 1;
    if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') e.preventDefault();
      close();
      return;
    }
    if (next >= 0) {
      e.preventDefault();
      itemRefs.current[next]?.focus();
    }
  };

  const triggerLabel = t('language.current', { name: current.name });
  const triggerClass = {
    pill: 'inline-flex min-h-12 items-center gap-2 rounded-full border-1.5 border-line-outline bg-surface px-4 text-sm font-semibold text-ink hover:border-ink',
    icon: 'inline-flex h-11 w-11 items-center justify-center rounded-full border-1.5 border-line-outline bg-surface text-ink hover:border-ink',
    row: 'inline-flex min-h-11 items-center gap-2 rounded-full border-1.5 border-line-outline bg-surface px-4 text-sm font-bold text-ink hover:border-ink',
  }[variant];

  return (
    <div ref={rootRef} className={cn('relative shrink-0', className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={variant === 'row' ? undefined : triggerLabel}
        title={variant === 'icon' ? triggerLabel : undefined}
        onClick={() => setOpen((o) => !o)}
        className={triggerClass}
      >
        {variant !== 'row' && <Globe aria-hidden className="h-5 w-5 shrink-0" />}
        {variant === 'pill' && <span aria-hidden>{current.code}</span>}
        {variant === 'row' && t('language.change')}
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={t('language.menuLabel')}
          onKeyDown={onMenuKey}
          className="absolute right-0 top-full z-overlay mt-2 flex w-56 flex-col gap-1 rounded-lg border border-line bg-surface p-2 shadow-raised"
        >
          {SUPPORTED_LANGUAGES.map((lng, i) => {
            const selected = lng === language;
            const { name, code } = LANGUAGE_NAMES[lng];
            return (
              <button
                key={lng}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => choose(lng)}
                data-focus-inset
                className={cn(
                  'flex min-h-11 items-center gap-3 rounded-md px-3 text-left transition-colors duration-fast',
                  selected ? 'bg-accent-soft font-bold text-accent-strong' : 'font-semibold text-ink hover:bg-surface-sunken',
                )}
              >
                <span lang={lng} className="min-w-0 flex-1">
                  {name}
                </span>
                <span aria-hidden className="text-xs font-bold text-ink-muted">
                  {code}
                </span>
                <span className="flex h-5 w-5 shrink-0 items-center justify-center">{selected && <Check aria-hidden className="h-4 w-4" strokeWidth={3} />}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
