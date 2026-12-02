import { useTranslation } from 'react-i18next';
import { useFormat } from '../../i18n/format';
import { LANGUAGE_NAMES, type ContentLanguage } from '../../i18n/languages';
import { cn } from '../../lib/cn';

/**
 * Which languages a course's lessons come in: a small neutral tag ("EN · HA"), never a category
 * colour or the accent. Shown only when there's more than English. Screen readers hear
 * "Available in English and Hausa".
 */
export function LanguageBadge({ languages, className }: { languages: readonly ContentLanguage[]; className?: string }) {
  const { t } = useTranslation();
  const f = useFormat();
  if (languages.length < 2) return null;
  const codes = languages.map((l) => LANGUAGE_NAMES[l].code).join(' · ');
  const label = t('language.available', { languages: f.list(languages.map((l) => LANGUAGE_NAMES[l].name)) });
  return (
    <span className={cn('inline-flex w-fit shrink-0 items-center rounded-full bg-surface-sunken px-2 py-0.5 text-xs font-bold text-ink-secondary', className)}>
      <span aria-hidden>{codes}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
