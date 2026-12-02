import { useId } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from '../ui/icons';
import type { Course } from '../../data/types';
import { CourseCard } from './CourseCard';
import { SkeletonCourseCard } from '../ui/Skeleton';
import { cn } from '../../lib/cn';

interface CourseRowProps {
  title: string;
  /** Optional one-line reason ("Because you picked Tech & Data"). */
  subtitle?: string;
  courses: Course[];
  seeAll?: { to: string; label: string };
}

/**
 * Titled list of course cards. Phones: three compact rows (reference: MobileHome).
 * Tablet: a 2 × 2 grid, desktop: 3, wide desktop: 4 in a row. "See all" has the rest.
 */
export function CourseRow({ title, subtitle, courses, seeAll }: CourseRowProps) {
  const headingId = useId();
  if (courses.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h2 id={headingId} className="text-xl">
            {title}
          </h2>
          {subtitle && <p className="text-sm text-ink-muted">{subtitle}</p>}
        </div>
        {seeAll && (
          <Link
            to={seeAll.to}
            className="inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-bold text-accent hover:underline"
          >
            {seeAll.label}
            <ArrowRight aria-hidden className="h-4 w-4" />
          </Link>
        )}
      </div>
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3 xl:grid-cols-4">
        {courses.slice(0, 4).map((course, i) => (
          <li key={course.id} className={cn('flex', i === 3 && 'hidden md:flex lg:hidden xl:flex')}>
            <CourseCard course={course} layout="responsive" className="w-full" />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function CourseRowSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden>
      <div className="h-6 w-48 animate-pulse rounded-sm bg-line" />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3 xl:grid-cols-4">
        {[0, 1, 2].map((i) => (
          <SkeletonCourseCard key={i} />
        ))}
      </div>
    </div>
  );
}
