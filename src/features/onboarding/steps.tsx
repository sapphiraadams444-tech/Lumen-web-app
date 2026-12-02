import { Check } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { CATEGORIES } from '../../data/categories';
import { cn } from '../../lib/cn';
import type { StepProps } from './steps.config';
import { useLanguage } from '../../components/layout/LanguageSwitcher';
import { LANGUAGE_NAMES, SUPPORTED_LANGUAGES } from '../../i18n/languages';

export function InterestsStep({ draft, setDraft, headingId }: StepProps) {
  const { t } = useTranslation();
  return (
    <fieldset className="flex flex-col gap-6">
      <legend className="sr-only">{t('onboarding.interests.title')}</legend>
      <div className="flex flex-col gap-2">
        <h1 id={headingId} className="text-3xl">
          {t('onboarding.interests.title')}
        </h1>
        <p className="text-ink-muted">{t('onboarding.interests.body')}</p>
      </div>
      {/* Each topic in its own category tint; picked = ink check + ink edge (never colour alone). */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {CATEGORIES.map((c) => {
          const selected = draft.interests.includes(c.id);
          const Icon = c.icon;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={selected}
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  interests: selected ? d.interests.filter((x) => x !== c.id) : [...d.interests, c.id],
                }))
              }
              className={cn(
                'relative flex min-h-28 flex-col justify-between gap-4 rounded-lg border-2 p-4 text-left transition-transform duration-fast ease-lumen active:scale-[0.98]',
                selected ? 'border-ink' : 'border-transparent hover:-translate-y-0.5',
              )}
              style={{ background: c.color.bg, color: c.color.ink }}
            >
              <span className="flex items-start justify-between gap-2">
                <Icon aria-hidden className="h-8 w-8" />
                <span
                  aria-hidden
                  className={cn('flex h-8 w-8 items-center justify-center rounded-full', selected ? 'bg-ink text-ink-inverse' : 'border-2 border-current opacity-40')}
                >
                  {selected && <Check className="h-4 w-4" strokeWidth={3} />}
                </span>
              </span>
              <span className="font-bold leading-5 [overflow-wrap:normal]">{t(`categories.${c.id}`)}</span>
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="text-sm font-medium text-ink-secondary">
        {draft.interests.length > 0
          ? t('onboarding.interests.selected', { count: draft.interests.length })
          : t('onboarding.interests.none')}
      </p>
    </fieldset>
  );
}

const GOALS = [
  { hours: 1, id: 'light' },
  { hours: 3, id: 'steady' },
  { hours: 5, id: 'focused' },
] as const;

export function GoalStep({ draft, setDraft, headingId }: StepProps) {
  const { t } = useTranslation();
  return (
    <fieldset className="flex flex-col gap-6">
      <legend className="sr-only">{t('onboarding.goal.title')}</legend>
      <div className="flex flex-col gap-2">
        <h1 id={headingId} className="text-3xl">
          {t('onboarding.goal.title')}
        </h1>
        <p className="text-ink-muted">{t('onboarding.goal.body')}</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {GOALS.map(({ hours, id }) => {
          const checked = draft.weeklyGoalHours === hours;
          return (
            <label
              key={id}
              className={cn(
                'relative flex cursor-pointer flex-col gap-1 rounded-xl border-2 bg-surface p-5 transition-colors duration-fast',
                'has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
                checked ? 'border-accent bg-accent-soft' : 'border-transparent hover:border-line-strong',
              )}
            >
              <input
                type="radio"
                name="weekly-goal"
                value={hours}
                checked={checked}
                onChange={() => setDraft((d) => ({ ...d, weeklyGoalHours: hours }))}
                className="sr-only"
              />
              <span className="flex items-start justify-between gap-2">
                <span className="font-display text-2xl font-extrabold">{t('onboarding.goal.hours', { count: hours })}</span>
                <span
                  aria-hidden
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2',
                    checked ? 'border-accent bg-accent text-ink-inverse' : 'border-line-strong',
                  )}
                >
                  {checked && <Check className="h-4 w-4" strokeWidth={3} />}
                </span>
              </span>
              <span className="font-semibold text-ink-secondary">{t(`onboarding.goal.options.${id}.name`)}</span>
              <span className="text-sm text-ink-muted">{t(`onboarding.goal.options.${id}.detail`)}</span>
            </label>
          );
        })}
      </div>
      <p className="text-sm text-ink-muted">{t('onboarding.goal.note')}</p>
    </fieldset>
  );
}

/**
 * Step 1: interface language. The heading is repeated underneath in the other three languages
 * (from their own locale files) so someone who doesn't read English still knows what to do.
 * Picking a tile switches the whole app immediately; English is selected by default.
 */
export function LanguageStep({ headingId }: StepProps) {
  const { t, i18n } = useTranslation();
  const { language, setLanguage } = useLanguage();
  // The heading in each of the other languages, read from their own locale files.
  const others = SUPPORTED_LANGUAGES.filter((l) => l !== language).map((lng) => ({ lng, title: i18n.getFixedT(lng)('onboarding.language.title') }));
  return (
    <fieldset className="flex flex-col gap-6">
      <legend className="sr-only">{t('onboarding.language.title')}</legend>
      <div className="flex flex-col gap-2">
        <h1 id={headingId} className="text-3xl">
          {t('onboarding.language.title')}
        </h1>
        <ul aria-label={t('onboarding.language.othersLabel')} className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted">
          {others.map(({ lng, title }) => (
            <li key={lng} lang={lng}>
              {title}
            </li>
          ))}
        </ul>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {SUPPORTED_LANGUAGES.map((lng) => {
          const checked = language === lng;
          const { name, code } = LANGUAGE_NAMES[lng];
          return (
            <label
              key={lng}
              className={cn(
                'flex min-h-20 cursor-pointer items-center gap-4 rounded-lg border-2 bg-surface p-4 transition-colors duration-fast',
                'has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
                checked ? 'border-accent bg-accent-soft' : 'border-line-outline hover:border-ink',
              )}
            >
              <input type="radio" name="language" value={lng} checked={checked} onChange={() => setLanguage(lng)} className="sr-only" />
              <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-sunken text-sm font-extrabold text-ink">
                {code}
              </span>
              <span lang={lng} className="min-w-0 flex-1 font-display text-xl font-extrabold">
                {name}
              </span>
              <span
                aria-hidden
                className={cn(
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2',
                  checked ? 'border-accent bg-accent text-ink-inverse' : 'border-line-strong',
                )}
              >
                {checked && <Check className="h-4 w-4" strokeWidth={3} />}
              </span>
            </label>
          );
        })}
      </div>
      <p className="text-sm text-ink-muted">{t('onboarding.language.body')}</p>
    </fieldset>
  );
}
