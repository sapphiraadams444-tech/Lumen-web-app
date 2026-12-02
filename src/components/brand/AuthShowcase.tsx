import type { CSSProperties, ReactNode } from 'react';
import { Award, Flame } from '../ui/icons';
import { useTranslation } from 'react-i18next';
import { SegmentedProgress } from '../ui/ProgressBar';
import { COURSES, getCourse } from '../../data/courses';
import { getCategory } from '../../data/categories';
import { useLearner } from '../../state/learner';
import { useSettings } from '../../state/settings';
import { inProgressCourses } from '../../lib/recommend';
import { cn } from '../../lib/cn';

/**
 * A card in the collage. The outer element carries the tilt, the inner one the entrance, so the
 * fade-up animation never overrides the rotation. Each card rises, then settles into its tilt, like
 * cards dropped on a desk. Runs once (60ms apart), then holds still; no motion at all when reduced.
 */
function Floating({ tilt, order, className, children }: { tilt: number; order: number; className?: string; children: ReactNode }) {
  const delay = order * 60;
  const style: CSSProperties = { rotate: `${tilt}deg`, animationDelay: `${delay + 140}ms` };
  return (
    <div style={style} className={cn('motion-safe:animate-settle', className)}>
      <div className="motion-safe:animate-rise" style={{ animationDelay: `${delay}ms` }}>
        {children}
      </div>
    </div>
  );
}

interface AuthShowcaseProps {
  /**
   * login: the learner's real next step when there is one (else demo values).
   * signup: "Start free today" with three free courses; "Certificate included".
   * landing: same as signup's message, with the login-style next step for the welcome screen.
   */
  variant: 'login' | 'signup' | 'landing';
  /** Phones (landing welcome): three cards, no course chip. */
  compact?: boolean;
  /** lg: the auth panel, where the collage is the focal point and fills the upper half. */
  size?: 'md' | 'lg';
  className?: string;
}

/**
 * A product collage made from Lumen's own UI (HTML, not an image: almost no data). Purely
 * decorative: hidden from screen readers and removed entirely in Lite mode. Laid out on a grid
 * (not absolute positions) so cards can never collide or clip, in any language or width.
 */
export function AuthShowcase({ variant, compact, size = 'md', className }: AuthShowcaseProps) {
  const { t } = useTranslation();
  const { state } = useLearner();
  const { settings } = useSettings();
  if (settings.liteMode) return null;

  const active = inProgressCourses(state)[0];
  const demoCourse = getCourse('python-basics')!;
  const next =
    variant !== 'signup' && active
      ? {
          title: active.course.title,
          left: active.progress.modulesTotal - active.progress.modulesDone,
          done: active.progress.modulesDone,
          total: active.progress.modulesTotal,
        }
      : { title: demoCourse.title, left: 2, done: 3, total: 5 };
  const free = COURSES.filter((c) => c.priceNaira === 0).slice(0, 3);
  const chipCourse = getCourse('data-analysis-beginners')!;
  const chipTint = getCategory(chipCourse.category);
  const ChipIcon = chipTint.icon;
  const lg = size === 'lg';

  return (
    <div aria-hidden data-decorative className={cn('grid grid-cols-[3fr_2fr] items-start p-2', lg ? 'gap-8' : 'gap-6', className)}>
      <Floating tilt={-4} order={0} className="row-span-1">
        <div className={cn('flex flex-col gap-3 rounded-lg bg-surface text-ink shadow-raised', lg ? 'p-6' : 'p-4 md:p-5')}>
          {variant === 'signup' ? (
            <>
              <span className="text-xs font-bold text-accent">{t('auth.showcase.startFree')}</span>
              <ul className="flex flex-col gap-2">
                {free.map((c) => (
                  <li key={c.id} className="flex items-center gap-2 text-sm font-semibold">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: getCategory(c.category).color.ink }} />
                    <span className="min-w-0">{c.title}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <span className="text-xs font-bold text-accent">{t('auth.showcase.nextStep')}</span>
              <span className={cn('font-display font-extrabold tracking-tight', lg ? 'text-2xl leading-8' : 'text-xl leading-6')}>
                {t('progress.toCertificate', { count: next.left })}
              </span>
              <SegmentedProgress total={next.total} done={next.done} size="sm" label={next.title} valueText={next.title} />
            </>
          )}
        </div>
      </Floating>

      <div className="flex flex-col items-end gap-3 pt-4">
        <Floating tilt={6} order={1} className="w-full">
          <div className={cn('flex flex-col gap-2 rounded-lg border-2 border-accent bg-surface text-ink shadow-raised', lg ? 'p-5' : 'p-4')}>
            <Award className="h-6 w-6 text-accent" filled />
            <span className="text-sm font-bold leading-5">{variant === 'signup' ? t('auth.showcase.certIncluded') : t('auth.showcase.certificate')}</span>
            {variant !== 'signup' && <span className="text-xs text-ink-muted">{next.title}</span>}
          </div>
        </Floating>
        <Floating tilt={-2} order={2}>
          <span className="inline-flex rounded-full bg-ink px-3 py-1 text-xs font-bold text-ink-inverse shadow-raised">{t('auth.showcase.offline')}</span>
        </Floating>
      </div>

      {/* Bottom row spans both columns, so when space is tight the sticker and chip wrap as units, never mid-word. */}
      <div className="col-span-2 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <Floating tilt={-6} order={3}>
          <div className={cn('flex items-center gap-2 rounded-lg bg-celebrate text-celebrate-ink shadow-raised', lg ? 'px-5 py-4' : 'px-4 py-3')}>
            <Flame className="h-6 w-6 text-ink" filled />
            <span className={cn('font-display font-extrabold text-ink', lg ? 'text-xl' : 'text-lg')}>{t('dashboard.streak.days', { count: 4 })}</span>
          </div>
        </Floating>

        {!compact && (
          <Floating tilt={3} order={4} className="mt-2">
            <div className="flex items-center gap-2 rounded-lg px-3 py-2 shadow-raised" style={{ background: chipTint.color.bg, color: chipTint.color.ink }}>
              <ChipIcon className="h-5 w-5 shrink-0" />
              <span className="whitespace-nowrap text-xs font-bold">{t('auth.showcase.chip', { course: chipCourse.title })}</span>
            </div>
          </Floating>
        )}
      </div>
    </div>
  );
}

/** Three real facts on a translucent strip (white at 12% on indigo). The course count comes from the catalogue. */
export function ProofRow({ className }: { className?: string }) {
  const { t } = useTranslation();
  const items = [t('auth.proof.courses', { count: COURSES.length }), t('auth.proof.free'), t('auth.proof.offline')];
  return (
    <ul className={cn('grid grid-cols-3 rounded-lg bg-white/[0.12] py-2 text-sm font-bold leading-5 text-ink-inverse', className)}>
      {items.map((item, i) => (
        <li key={item} className={cn('flex items-center justify-center px-2 py-1 text-center', i > 0 && 'border-l border-white/30')}>
          {item}
        </li>
      ))}
    </ul>
  );
}
