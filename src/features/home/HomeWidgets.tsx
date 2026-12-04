import { useId } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { SegmentedProgress } from '../../components/ui/ProgressBar';
import { CourseThumbnail } from '../../components/course/CourseThumbnail';
import { CATEGORIES } from '../../data/categories';
import { COURSES } from '../../data/courses';
import { lessonPath, type InProgress } from '../../lib/recommend';

/** Six category tiles in their own tint with the category icon (reference: Home, MobileHome). */
export function CategoryTiles() {
  const { t } = useTranslation();
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-4">
        <h2 id={id} className="text-xl">
          {t('home.categories')}
        </h2>
        <Link to="/explore" className="inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-md text-sm font-bold text-accent hover:underline">
          {t('home.allCourses')}
          <ArrowRight aria-hidden className="h-4 w-4" />
        </Link>
      </div>
      <ul className="grid grid-cols-2 gap-2 min-[360px]:grid-cols-3 md:gap-3 lg:grid-cols-6">
        {CATEGORIES.map(({ id: cat, icon: Icon, color }) => {
          const count = COURSES.filter((c) => c.category === cat).length;
          return (
            <li key={cat}>
              <Link
                to={`/explore?category=${cat}`}
                className="flex h-full min-h-24 flex-col justify-between gap-3 rounded-lg p-3 transition-transform duration-base ease-lumen hover:-translate-y-0.5 md:p-4"
                style={{ background: color.bg, color: color.ink }}
              >
                <Icon aria-hidden className="h-6 w-6 md:h-8 md:w-8" />
                {/* Two columns under 360px and 13px names on phones, so even "Engineering" fits on one line; break-word is the last resort. */}
                <span className="min-w-0 hyphens-auto [overflow-wrap:break-word]">
                  {/* Short names on phones ("Money"), full names from tablet up. */}
                  <span className="block text-[13px] font-bold leading-5 sm:text-sm md:hidden">{t(`categoriesShort.${cat}`)}</span>
                  <span className="hidden text-sm font-bold leading-5 md:block">{t(`categories.${cat}`)}</span>
                  <span className="hidden text-xs font-semibold md:block">{t('home.courseCount', { count })}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * "Continue" as a slim strip: Home's job is discovery, so it is one line, not a big card.
 * Phones: an indigo tile (reference: MobileHome). Tablet and desktop: a white strip.
 */
export function ContinueStrip({ item }: { item: InProgress }) {
  const { t } = useTranslation();
  const { course, progress, resume } = item;
  const left = progress.modulesTotal - progress.modulesDone;
  const to = lessonPath(course.id, resume);
  const toCert = t('progress.toCertificate', { count: left });
  const bar = (tone: 'accent' | 'inverse') => (
    <SegmentedProgress
      total={progress.modulesTotal}
      done={progress.modulesDone}
      tone={tone}
      size={tone === 'inverse' ? 'md' : 'sm'}
      label={t('continue.progressLabel', { course: course.title })}
      valueText={t('progress.modulesDone', { done: progress.modulesDone, total: progress.modulesTotal })}
    />
  );
  const inverseBar = bar('inverse');
  const accentBar = bar('accent');
  return (
    <>
      <Link to={to} className="adire flex items-center gap-4 rounded-xl bg-accent px-5 py-6 text-ink-inverse md:hidden">
        <span className="flex min-w-0 flex-1 flex-col gap-3">
          <span className="text-sm font-semibold text-accent-muted">{t('home.continue.mobileTitle', { course: course.title })}</span>
          <span className="font-display text-lg font-extrabold leading-6 tracking-tight">{toCert}</span>
          {inverseBar}
        </span>
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface text-ink">
          <ArrowRight aria-hidden className="h-5 w-5" />
          <span className="sr-only">{t('continue.cta')}</span>
        </span>
      </Link>
      <Link to={to} className="hidden items-center gap-4 rounded-xl bg-surface p-3 pr-6 transition-transform duration-base ease-lumen hover:-translate-y-0.5 md:flex">
        <CourseThumbnail category={course.category} iconSize="sm" className="h-16 w-16 shrink-0 rounded-lg" />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-xs font-semibold text-ink-muted">{t('continue.eyebrow')}</span>
          <span className="font-bold">{t('home.continue.title', { course: course.title, number: resume.number, lesson: resume.lesson.title })}</span>
          <span className="text-sm text-ink-muted">{t('home.continue.meta', { remaining: toCert, minutes: progress.minutesLeft })}</span>
        </span>
        <span className="hidden w-40 shrink-0 lg:block">{accentBar}</span>
        <span className="inline-flex shrink-0 items-center gap-1 font-bold text-accent">
          {t('home.continue.resume')}
          <ArrowRight aria-hidden className="h-4 w-4" />
        </span>
      </Link>
    </>
  );
}
