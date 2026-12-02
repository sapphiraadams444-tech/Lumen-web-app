import { useId } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Award, PlayCircle, Search } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { ButtonLink } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { ProgressBar, SegmentedProgress } from '../../components/ui/ProgressBar';
import { PageHeader } from '../../components/layout/PageHeader';
import { CertificateArt } from '../../components/certificate/CertificateArt';
import { useCertificate } from '../../components/certificate/useCertificate';
import { CourseThumbnail } from '../../components/course/CourseThumbnail';
import type { Certificate } from '../../data/seed';
import { useFormat } from '../../i18n/format';
import { useLearner } from '../../state/learner';
import { evaluateBadges, type BadgeStatus } from '../../lib/badges';
import { inProgressCourses, lessonPath, type InProgress } from '../../lib/recommend';
import { cn } from '../../lib/cn';

function CertificateTile({ cert }: { cert: Certificate }) {
  const { t } = useTranslation();
  const f = useFormat();
  const c = useCertificate(cert);
  if (!c) return null;
  return (
    <li className="flex">
      <Link to={`/certificates/${cert.id}`} className="group flex w-full flex-col gap-3 rounded-xl bg-surface p-3 transition-transform duration-base ease-lumen hover:-translate-y-0.5">
        <div aria-hidden className="rounded-lg bg-accent-soft p-3">
          <CertificateArt data={c.data} className="pointer-events-none" />
        </div>
        <div className="flex flex-1 flex-col gap-1 px-2 pb-2">
          <p className="font-bold">{c.course.title}</p>
          <p className="text-sm text-ink-muted">{t('achievements.certLine', { name: c.data.learnerName, id: cert.id })}</p>
          <p className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2 text-sm">
            <span className="text-ink-muted">{t('achievements.issued', { date: f.date(cert.issuedAt, 'medium') })}</span>
            <span className="inline-flex items-center gap-1 font-bold text-accent group-hover:underline">
              {t('achievements.viewShare')}
              <ArrowRight aria-hidden className="h-4 w-4" />
            </span>
          </p>
        </div>
      </Link>
    </li>
  );
}

/** Dashed "Next certificate": what is left before the next one, in modules and minutes. */
function NextCertificate({ item }: { item: InProgress }) {
  const { t } = useTranslation();
  const { course, progress } = item;
  const left = progress.modulesTotal - progress.modulesDone;
  return (
    <li className="flex">
      <Link
        to={`/learning/${course.id}`}
        className="group flex w-full flex-col gap-3 rounded-xl border-2 border-dashed border-line-strong bg-surface-canvas p-5 transition-colors duration-fast hover:border-ink"
      >
        <span className="flex items-center gap-3">
          <CourseThumbnail category={course.category} iconSize="sm" className="h-12 w-12 shrink-0 rounded-lg" />
          <span className="text-sm font-bold text-ink-muted">{t('achievements.next.title')}</span>
        </span>
        <span className="font-display text-xl font-extrabold tracking-tight">{course.title}</span>
        <span className="text-sm text-ink-secondary">{t('achievements.next.body', { count: left, minutes: progress.minutesLeft })}</span>
        <SegmentedProgress
          total={progress.modulesTotal}
          done={progress.modulesDone}
          label={t('continue.progressLabel', { course: course.title })}
          valueText={t('progress.modulesDone', { done: progress.modulesDone, total: progress.modulesTotal })}
        />
        <span className="mt-auto inline-flex items-center gap-1 pt-1 font-bold text-accent group-hover:underline">
          {t('achievements.next.cta')}
          <ArrowRight aria-hidden className="h-4 w-4" />
        </span>
      </Link>
    </li>
  );
}

/** Earned badges get celebration yellow with an ink edge; locked ones show how close they are. */
function BadgeTile({ badge }: { badge: BadgeStatus }) {
  const { t } = useTranslation();
  const Icon = badge.icon;
  const name = t(`badges.${badge.id}.name`);
  return (
    <li className="flex items-start gap-4 rounded-xl bg-surface p-4" data-unlocked={badge.unlocked}>
      <span
        aria-hidden
        className={cn(
          'flex h-14 w-14 shrink-0 items-center justify-center rounded-lg',
          badge.unlocked ? 'border-2 border-ink bg-celebrate text-ink' : 'bg-surface-sunken text-ink-muted',
        )}
      >
        <Icon className="h-7 w-7" filled={badge.unlocked} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-bold">{name}</span>
        <span className="text-sm text-ink-muted">{t(`badges.${badge.id}.description`)}</span>
        {badge.unlocked ? (
          <span className="mt-1 w-fit rounded-full bg-celebrate-soft px-3 py-0.5 text-xs font-bold text-celebrate-ink">{t('achievements.unlocked')}</span>
        ) : (
          badge.progress && (
            <span className="mt-1 flex items-center gap-2">
              <ProgressBar
                size="sm"
                value={(badge.progress.current / badge.progress.target) * 100}
                label={name}
                valueText={t('achievements.progress', badge.progress)}
                className="flex-1"
              />
              <span className="shrink-0 text-xs font-bold text-ink-muted">{t('achievements.progress', badge.progress)}</span>
            </span>
          )
        )}
      </span>
    </li>
  );
}

/** Certificates gallery with the next one to earn, then badges (references: Achievements, MobileAchievements). */
export default function AchievementsPage() {
  const { t } = useTranslation();
  const { state } = useLearner();
  const certsId = useId();
  const badgesId = useId();
  const badges = evaluateBadges(state);
  const unlocked = badges.filter((b) => b.unlocked).length;
  const closest = inProgressCourses(state)
    .filter((c) => c.course.certificate)
    .sort((a, b) => a.progress.minutesLeft - b.progress.minutesLeft)[0];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={t('nav.achievements')}
        subtitle={t('achievements.summary', {
          certificates: t('achievements.certificateCount', { count: state.certificates.length }),
          badges: t('achievements.badgeCount', { count: unlocked, total: badges.length }),
        })}
      />

      <section aria-labelledby={certsId} className="flex flex-col gap-4">
        <h2 id={certsId} className="text-xl">
          {t('achievements.certificates')}
        </h2>
        {state.certificates.length ? (
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[...state.certificates].reverse().map((c) => (
              <CertificateTile key={c.id} cert={c} />
            ))}
            {closest && <NextCertificate item={closest} />}
          </ul>
        ) : (
          <div className="rounded-xl border-2 border-dashed border-line-strong bg-surface">
            <EmptyState
              icon={Award}
              headingLevel="h3"
              title={t('achievements.empty.title')}
              body={
                closest
                  ? t('achievements.empty.closeBody', {
                      course: closest.course.title,
                      count: closest.progress.modulesTotal - closest.progress.modulesDone,
                      minutes: closest.progress.minutesLeft,
                    })
                  : t('achievements.empty.body')
              }
              action={
                closest ? (
                  <ButtonLink to={lessonPath(closest.course.id, closest.resume)} variant="primary" icon={PlayCircle}>
                    {t('achievements.empty.continue')}
                  </ButtonLink>
                ) : (
                  <ButtonLink to="/explore?cost=free&certificate=yes" variant="primary" icon={Search}>
                    {t('achievements.empty.find')}
                  </ButtonLink>
                )
              }
            />
          </div>
        )}
      </section>

      <section aria-labelledby={badgesId} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id={badgesId} className="text-xl">
            {t('achievements.badges')}
          </h2>
          <p className="text-ink-muted">{t('achievements.badgesIntro')}</p>
        </div>
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {badges.map((b) => (
            <BadgeTile key={b.id} badge={b} />
          ))}
        </ul>
      </section>
    </div>
  );
}
