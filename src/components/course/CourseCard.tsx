import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Award } from '../ui/icons';
import { useTranslation } from 'react-i18next';
import type { Course } from '../../data/types';
import { cn } from '../../lib/cn';
import { CourseThumbnail } from './CourseThumbnail';
import { PriceTag } from './PriceTag';
import { LanguageBadge } from './LanguageBadge';
import { Rating } from './Rating';
import { getCategory } from '../../data/categories';

interface CourseCardProps {
  course: Course;
  /** vertical = grid card; horizontal = compact row (AI replies); responsive = row on phones, card from tablet up. */
  layout?: 'vertical' | 'horizontal' | 'responsive';
  /** Optional actions (e.g. "View" / "Enrol" in AI replies). Rendered above the card link. */
  actions?: ReactNode;
  headingLevel?: 'h2' | 'h3' | 'h4';
  /** Add total hours to the meta line (Explore results). */
  showHours?: boolean;
  className?: string;
}

/**
 * The whole card is one link (stretched-link pattern) for a big, simple target.
 * Metadata row: level · duration · [Phase 6: language badge slot].
 */
export function CourseCard({ course, layout = 'vertical', actions, headingLevel: Heading = 'h3', showHours, className }: CourseCardProps) {
  const { t } = useTranslation();
  const horizontal = layout === 'horizontal';
  const responsive = layout === 'responsive';
  const tint = getCategory(course.category).color;

  return (
    <article
      className={cn(
        // Flat white tile on paper with an inset tint thumbnail; lifts 2px on hover.
        'group relative flex overflow-hidden rounded-xl bg-surface p-3 transition-transform duration-base ease-lumen hover:-translate-y-0.5',
        'focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-accent',
        horizontal ? 'flex-row gap-4' : responsive ? 'flex-row gap-4 md:flex-col' : 'flex-col gap-4',
        className,
      )}
    >
      <CourseThumbnail
        category={course.category}
        iconSize={horizontal || responsive ? 'sm' : 'md'}
        className={
          horizontal ? 'h-24 w-24 shrink-0 rounded-lg' : responsive ? 'h-20 w-20 shrink-0 rounded-lg md:h-28 md:w-full' : 'h-28 w-full rounded-lg'
        }
      />

      <div className={cn('flex min-w-0 flex-1 flex-col gap-1', !horizontal && !responsive && 'px-2 pb-2', responsive && 'md:px-2 md:pb-2')}>
        <p className="flex items-center justify-between gap-2 text-xs font-bold" style={{ color: tint.ink }}>
          <span>{t(`categories.${course.category}`)}</span>
          <LanguageBadge languages={course.availableLanguages} />
        </p>
        <Heading className="text-base leading-6">
          <Link
            to={`/courses/${course.id}`}
            className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
          >
            {course.title}
          </Link>
        </Heading>

        {/* Middle dots are drawn by CSS so the items stay separate list entries for screen readers. */}
        <ul className="flex flex-wrap items-center gap-x-2 text-sm text-ink-muted [&>li+li]:before:mr-2 [&>li+li]:before:content-['·']">
          <li>{t(`course.level.${course.level}`)}</li>
          <li>{t('course.weeks', { count: course.durationWeeks })}</li>
          {showHours && <li>{t('course.hoursShort', { count: course.totalHours })}</li>}
        </ul>

        <Rating rating={course.rating} count={course.reviewCount} />

        <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-2">
          <PriceTag priceNaira={course.priceNaira} instalmentsAvailable={course.instalmentsAvailable} />
          {course.certificate && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted">
              <Award aria-hidden className="h-4 w-4 shrink-0" />
              {t('course.certificate')}
            </span>
          )}
        </div>

        {actions && <div className="relative z-10 flex flex-wrap gap-2 pt-2">{actions}</div>}
      </div>
    </article>
  );
}
