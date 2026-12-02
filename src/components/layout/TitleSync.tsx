import { useEffect } from 'react';
import { useMatches } from 'react-router';
import { useTranslation } from 'react-i18next';

export type TitleKey =
  | 'landing'
  | 'login'
  | 'signup'
  | 'onboarding'
  | 'home'
  | 'explore'
  | 'course'
  | 'enrol'
  | 'lesson'
  | 'progress'
  | 'complete'
  | 'learning'
  | 'achievements'
  | 'certificate'
  | 'profile'
  | 'help'
  | 'styleguide'
  | 'notFound';

/** Routes declare `handle: { title: 'home' }`; this keeps <title> descriptive on every screen (WCAG 2.4.2). */
export function TitleSync() {
  const { t } = useTranslation();
  const matches = useMatches();
  const key = [...matches].reverse().find((m) => (m.handle as { title?: TitleKey } | undefined)?.title)?.handle as { title: TitleKey } | undefined;
  useEffect(() => {
    document.title = key ? t('titles.pattern', { page: t(`titles.${key.title}`) }) : t('app.documentTitle');
  }, [key, t]);
  return null;
}
