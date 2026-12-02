import { Check } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { CATEGORIES } from '../../data/categories';
import { Chip } from '../../components/ui/Chip';
import { cn } from '../../lib/cn';
import type { StepProps } from './steps.config';

export function InterestsStep({ draft, setDraft, headingId }: StepProps) {
  const { t } = useTranslation();
  return (
    <fieldset className="flex flex-col gap-6">
      <legend className="sr-only">{t('onboarding.interests.title')}</legend>
      <div className="flex flex-col gap-2">
        <h1 id={headingId} className="text-2xl">
          {t('onboarding.interests.title')}
        </h1>
        <p className="text-ink-muted">{t('onboarding.interests.body')}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        {CATEGORIES.map((c) => {
          const selected = draft.interests.includes(c.id);
          return (
            <Chip
              key={c.id}
              icon={c.icon}
              selected={selected}
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  interests: selected ? d.interests.filter((x) => x !== c.id) : [...d.interests, c.id],
                }))
              }
              className="min-h-12 px-4 text-base"
            >
              {t(`categories.${c.id}`)}
            </Chip>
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
        <h1 id={headingId} className="text-2xl">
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
                'relative flex cursor-pointer flex-col gap-1 rounded-lg border-2 bg-surface p-4 transition-colors duration-fast',
                'has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
                checked ? 'border-accent bg-accent-soft' : 'border-line-strong hover:bg-surface-sunken',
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
                <span className="text-lg font-bold">{t('onboarding.goal.hours', { count: hours })}</span>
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
