import { useTranslation } from 'react-i18next';

/** "45 min" or "2 hr 10 min", through the locale files (word order differs by language). */
export function useDuration() {
  const { t } = useTranslation();
  return (minutes: number) => {
    if (minutes < 60) return t('duration.minutes', { count: minutes });
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m === 0 ? t('duration.hours', { count: h }) : t('duration.hoursMinutes', { hours: h, minutes: m });
  };
}
