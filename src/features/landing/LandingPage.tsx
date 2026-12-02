import { useId } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Award, Feather, ListChecks, Search } from '../../components/ui/icons';
import { AuthShowcase, ProofRow } from '../../components/brand/AuthShowcase';
import { useTranslation } from 'react-i18next';
import { ButtonLink } from '../../components/ui/Button';
import { CourseRow } from '../../components/course/CourseRow';
import { categoryColors } from '../../design/tokens';
import { useLearner } from '../../state/learner';
import { freeCourses } from '../../lib/recommend';

const POINTS = [
  { id: 'find', icon: Search, tint: categoryColors['tech-data'] },
  { id: 'start', icon: ListChecks, tint: categoryColors.design },
  { id: 'finish', icon: Award, tint: categoryColors.business },
  { id: 'data', icon: Feather, tint: categoryColors.career },
] as const;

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
      {/*
        Hero. Phones: the single welcome screen (collage → headline → proof → Get started → Log in).
        Wider: pitch on the left, the same collage on the right.
      */}
      <section aria-labelledby="landing-title" className="adire grid grid-cols-1 items-center gap-8 rounded-xl bg-accent p-6 text-ink-inverse md:gap-10 md:p-12 lg:grid-cols-2">
        <AuthShowcase variant="landing" compact className="md:hidden" />
        <div className="flex flex-col items-start gap-5">
          <p className="hidden rounded-full bg-celebrate px-4 py-1 text-sm font-bold text-celebrate-ink md:block">{t('landing.eyebrow')}</p>
          <h1 id="landing-title" className="text-3xl text-ink-inverse md:text-5xl">
            {t('landing.title')}
          </h1>
          <p className="hidden max-w-prose text-lg text-accent-soft md:block">{t('landing.subtitle')}</p>
          <ProofRow className="w-full md:max-w-lg" />
          <div className="flex w-full flex-col items-stretch gap-x-5 gap-y-2 pt-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <ButtonLink to="/signup" variant="inverse" size="lg" iconEnd={ArrowRight}>
              {t('landing.cta')}
            </ButtonLink>
            <Link to="/login" className="inline-flex min-h-11 items-center justify-center font-bold text-ink-inverse underline underline-offset-4 focus-visible:outline-white md:hidden">
              {t('auth.login.link')}
            </Link>
            <Link to="/explore" className="hidden min-h-11 items-center font-bold text-ink-inverse underline underline-offset-4 focus-visible:outline-white md:inline-flex">
              {t('landing.browseFirst')}
            </Link>
          </div>
          <p className="hidden text-sm text-accent-muted md:block">{t('landing.ctaNote')}</p>
        </div>
        <AuthShowcase variant="landing" className="hidden w-full max-w-lg md:grid lg:ml-auto" />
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
