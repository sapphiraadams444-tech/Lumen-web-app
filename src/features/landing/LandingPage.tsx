import { useId } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Award, Feather, Flame, ListChecks, Search } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { ButtonLink } from '../../components/ui/Button';
import { SegmentedProgress } from '../../components/ui/ProgressBar';
import { CourseRow } from '../../components/course/CourseRow';
import { categoryColors } from '../../design/tokens';
import { useFormat } from '../../i18n/format';
import { useLearner } from '../../state/learner';
import { freeCourses } from '../../lib/recommend';

const POINTS = [
  { id: 'find', icon: Search, tint: categoryColors['tech-data'] },
  { id: 'start', icon: ListChecks, tint: categoryColors.design },
  { id: 'finish', icon: Award, tint: categoryColors.business },
  { id: 'data', icon: Feather, tint: categoryColors.career },
] as const;

/** A quiet product preview: the next step, a streak and Lite mode savings. Decorative only. */
function Preview() {
  const { t } = useTranslation();
  const f = useFormat();
  return (
    <div aria-hidden className="flex w-full max-w-md flex-col gap-3 lg:ml-auto">
      <div className="flex flex-col gap-3 rounded-xl bg-surface p-5 text-ink shadow-raised">
        <span className="text-sm font-semibold text-ink-muted">{t('landing.preview.next')}</span>
        <span className="font-display text-2xl font-extrabold tracking-tight">{t('progress.toCertificate', { count: 2 })}</span>
        <SegmentedProgress total={5} done={3} label={t('landing.preview.next')} valueText={t('progress.modulesDone', { done: 3, total: 5 })} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1 rounded-xl bg-celebrate p-4 text-celebrate-ink">
          <span className="text-sm font-bold">{t('dashboard.streak.title')}</span>
          <span className="flex items-center gap-2 font-display text-2xl font-extrabold text-ink">
            <Flame className="h-6 w-6" filled />
            {t('dashboard.streak.big', { count: 4 })}
          </span>
        </div>
        <div className="flex flex-col gap-1 rounded-xl p-4" style={{ background: categoryColors['tech-data'].bg, color: categoryColors['tech-data'].ink }}>
          <span className="text-sm font-bold">{t('lite.label')}</span>
          <span className="font-display text-2xl font-extrabold">{t('landing.preview.saved', { mb: f.decimal(12) })}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Landing (references: Landing, MobileLanding): an indigo hero with the pitch and ONE call to
 * action, four reasons, then free courses to start today.
 */
export default function LandingPage() {
  const { t } = useTranslation();
  const { state } = useLearner();
  const whyId = useId();

  return (
    <div className="mx-auto flex w-full max-w-content flex-col gap-12 px-4 pb-16 pt-4 md:gap-16 md:px-6">
      <section aria-labelledby="landing-title" className="adire grid grid-cols-1 items-center gap-10 rounded-xl bg-accent p-6 text-ink-inverse md:p-12 lg:grid-cols-2">
        <div className="flex flex-col items-start gap-5">
          <p className="rounded-full bg-celebrate px-4 py-1 text-sm font-bold text-celebrate-ink">{t('landing.eyebrow')}</p>
          <h1 id="landing-title" className="text-3xl text-ink-inverse md:text-5xl">
            {t('landing.title')}
          </h1>
          <p className="max-w-prose text-lg text-accent-soft">{t('landing.subtitle')}</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-2">
            <ButtonLink to="/signup" variant="inverse" size="lg" iconEnd={ArrowRight}>
              {t('landing.cta')}
            </ButtonLink>
            <Link to="/explore" className="inline-flex min-h-11 items-center font-bold text-ink-inverse underline underline-offset-4 focus-visible:outline-white">
              {t('landing.browseFirst')}
            </Link>
          </div>
          <p className="text-sm text-accent-muted">{t('landing.ctaNote')}</p>
        </div>
        <Preview />
      </section>

      <section aria-labelledby={whyId} className="flex flex-col gap-5">
        <h2 id={whyId} className="text-2xl">
          {t('landing.whyTitle')}
        </h2>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {POINTS.map(({ id, icon: Icon, tint }) => (
            <li key={id} className="flex flex-col gap-3 rounded-xl bg-surface p-6">
              <span className="flex h-12 w-12 items-center justify-center rounded-lg" style={{ background: tint.bg, color: tint.ink }}>
                <Icon aria-hidden className="h-6 w-6" />
              </span>
              <h3 className="text-lg">{t(`landing.points.${id}.title`)}</h3>
              <p className="text-sm text-ink-muted">{t(`landing.points.${id}.body`)}</p>
            </li>
          ))}
        </ul>
      </section>

      <CourseRow
        title={t('landing.startFree')}
        courses={freeCourses(state)}
        seeAll={{ to: '/explore?cost=free', label: t('landing.browseAll') }}
      />
    </div>
  );
}
