import { useTranslation } from 'react-i18next';
import { getCategory } from '../../data/categories';
import type { CategoryId } from '../../data/types';
import { cn } from '../../lib/cn';

/** Category pill: the category's tint with its dark ink (all pairs ≥ 7:1). Categories only, never actions. */
export function CategoryTag({ category, className }: { category: CategoryId; className?: string }) {
  const { t } = useTranslation();
  const { color } = getCategory(category);
  return (
    <span className={cn('inline-flex w-fit rounded-full px-3 py-1 text-xs font-bold', className)} style={{ background: color.bg, color: color.ink }}>
      {t(`categories.${category}`)}
    </span>
  );
}
