import { ArrowRight, Award, Feather, ListChecks, PlayCircle, Search } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { ButtonLink } from '../../components/ui/Button';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { Doodles, HeroIllustration } from '../../components/ui/Decor';
import { categoryColors, colors } from '../../design/tokens';
import { getCourse } from '../../data/courses';
import { useSettings } from '../../state/settings';
import { useFormat } from '../../i18n/format';

const POINTS = [
  { id: 'find', icon: Search, tint: categoryColors['tech-data'] },
  { id: 'start', icon: ListChecks, tint: categoryColors.design },
  { id: 'finish', icon: Award, tint: categoryColors.business },
  { id: 'data', icon: Feather, tint: categoryColors.career },
] as const;

/** A quiet product preview on Adire indigo: what learning on Lumen feels like. Decorative. */
function Preview() {
  const { t } = useTranslation();
  const f = useFormat();
  const { settings } = useSettings();
  const python = getCourse('python-basics')!;
  const budget = getCourse('budgeting-basics')!;
  return (
    <div aria-hidden className="relative min-h-80 overflow-hidden rounded-xl bg-accent p-6 md:min-h-96 md:p-10">
      {!settings.liteMode && (
        <>
          <Doodles color={colors.accent.muted} className="opacity-60" />
          <HeroIllustration className="absolute -bottom-4 -right-4 w-48 opacity-90 md:w-56" />
        </>
      )}
      <div className="relative flex h-full flex-col gap-4">
        <div className="max-w-sm rounded-lg bg-surface p-5 shadow-raised">
          <p className="text-xs font-semibold text-accent-strong">{t('continue.eyebrow')}</p>
          <p className="mt-1 font-display text-lg font-bold text-ink">{python.title}</p>
          <p className="mt-1 flex items-center gap-2 text-sm text-ink-secondary">
            <PlayCircle className="h-4 w-4" />
            {t('continue.lesson', { number: 7, title: python.modules[3].lessons[0].title, minutes: 12 })}
          </p>
          <ProgressBar size="sm" value={60} label={t('continue.progressLabel', { course: python.title })} className="mt-3" />
          <p className="mt-2 text-xs text-ink-muted">{t('progress.modulesDone', { done: 3, total: 5 })}</p>
        </div>
        <div className="ml-auto flex max-w-xs items-center gap-3 rounded-lg bg-surface p-4 shadow-raised">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-success-soft text-success-strong">
            <Award className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-bold text-ink">{t('complete.title')}</span>
            <span className="block text-xs text-ink-muted">{budget.title}</span>
          </span>
        </div>
        <div className="flex w-fit items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-ink-inverse">
          <Feather className="h-4 w-4" />
          {t('landing.previewSaved', { mb: f.decimal(12) })}
        </div>
      </div>
    </div>
  );
}

/** Landing: the pitch, a product preview, four reasons and ONE call to action. */
export default function LandingPage() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto flex max-w-content flex-col gap-16 px-4 py-10 md:px-8 md:py-16">
      <section aria-labelledby="landing-title" className="grid grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-16">
        <div className="flex max-w-2xl flex-col items-start gap-6">
          <p className="rounded-full bg-accent-soft px-4 py-1 text-sm font-semibold text-accent-strong">{t('landing.eyebrow')}</p>
          <h1 id="landing-title" className="text-2xl md:text-3xl">
            {t('landing.title')}
          </h1>
          <p className="text-lg text-ink-secondary">{t('landing.subtitle')}</p>
          <div className="flex w-full flex-col gap-3 sm:w-auto">
            <ButtonLink to="/signup" variant="primary" size="lg" iconEnd={ArrowRight}>
              {t('landing.cta')}
            </ButtonLink>
            <p className="text-sm text-ink-muted">{t('landing.ctaNote')}</p>
          </div>
        </div>
        <Preview />
      </section>

      <section aria-labelledby="landing-why">
        <h2 id="landing-why" className="sr-only">
          {t('landing.whyTitle')}
        </h2>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {POINTS.map(({ id, icon: Icon, tint }) => (
            <li key={id} className="flex flex-col gap-3 rounded-lg border border-line/60 bg-surface p-6 shadow-card">
              <span className="flex h-12 w-12 items-center justify-center rounded-md" style={{ background: tint.bg, color: tint.ink }}>
                <Icon aria-hidden className="h-6 w-6" />
              </span>
              <h3 className="text-lg">{t(`landing.points.${id}.title`)}</h3>
              <p className="text-sm text-ink-muted">{t(`landing.points.${id}.body`)}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
