import { Star } from '../ui/icons';
import { useTranslation } from 'react-i18next';
import { useFormat } from '../../i18n/format';
import { cn } from '../../lib/cn';

export function Rating({ rating, count, className }: { rating: number; count: number; className?: string }) {
  const { t } = useTranslation();
  const f = useFormat();
  return (
    <span className={cn('inline-flex items-center gap-1 text-sm', className)}>
      <span className="sr-only">{t('course.ratingLabel', { rating: f.rating(rating), count, formattedCount: f.number(count) })}</span>
      <Star aria-hidden filled className="h-4 w-4 text-ink" />
      <span aria-hidden className="font-semibold text-ink">
        {f.rating(rating)}
      </span>
      <span aria-hidden className="text-ink-muted">
        {t('course.reviewCountShort', { value: f.number(count) })}
      </span>
    </span>
  );
}
