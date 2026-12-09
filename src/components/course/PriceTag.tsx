import { useTranslation } from 'react-i18next';
import { splitInstalments, useFormat } from '../../i18n/format';
import { cn } from '../../lib/cn';
import { isCourseComingSoon } from '../../shared/courseAvailability';

interface PriceTagProps {
  priceNaira: number;
  instalmentsAvailable?: boolean;
  size?: 'sm' | 'lg';
  className?: string;
}

/** Fees are always visible: an ink "Free" pill, or "₦15,000" with "or 3 × ₦5,000" beneath. */
export function PriceTag({ priceNaira, instalmentsAvailable, size = 'sm', className }: PriceTagProps) {
  const { t } = useTranslation();
  const f = useFormat();
  const big = size === 'lg';

  if (isCourseComingSoon({ priceNaira })) {
    return <span className={cn('inline-flex w-fit rounded-full bg-surface-sunken px-3 py-1 text-sm font-bold text-ink-secondary', className)}>{t('course.comingSoon')}</span>;
  }

  if (priceNaira === 0) {
    return (
      <span className={cn('inline-flex w-fit rounded-full bg-ink font-bold text-ink-inverse', big ? 'px-4 py-1 text-base' : 'px-3 py-0.5 text-sm', className)}>
        {t('course.free')}
      </span>
    );
  }
  const [first] = splitInstalments(priceNaira, 3);
  return (
    <span className={cn('inline-flex flex-col', className)}>
      <span className={cn('font-bold text-ink', big ? 'text-xl' : 'text-base')}>{f.naira(priceNaira)}</span>
      {instalmentsAvailable && (
        <span className={cn('text-ink-muted', big ? 'text-sm' : 'text-xs')}>
          {t('course.instalmentsFrom', { amount: f.naira(first) })}
        </span>
      )}
    </span>
  );
}
