import { Link, Navigate, useParams } from 'react-router';
import { ArrowRight, Award } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { ButtonLink } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { FocusHeader } from '../../components/layout/FocusHeader';
import { CourseRow } from '../../components/course/CourseRow';
import { CertificateArt } from '../../components/certificate/CertificateArt';
import { useCertificate } from '../../components/certificate/useCertificate';
import { NotFound } from '../errors/pages';
import { getCourse } from '../../data/courses';
import { useLearner } from '../../state/learner';
import { courseProgress } from '../../lib/progress';
import { recommendedFor } from '../../lib/recommend';

/** Course finished (references: CourseComplete, MobileCourseComplete): the certificate it unlocked, then what's next. */
export default function CourseCompletePage() {
  const { courseId = '' } = useParams();
  const { t } = useTranslation();
  const { state } = useLearner();
  const course = getCourse(courseId);
  const cert = course ? state.certificates.find((c) => c.courseId === course.id) : undefined;
  const art = useCertificate(cert);
  if (!course) return <NotFound />;
  const enrolment = state.enrolments[course.id];
  if (!enrolment || !courseProgress(course, enrolment.completedLessons).complete) {
    return <Navigate to={`/learning/${course.id}`} replace />;
  }
  const more = recommendedFor(state).filter((c) => !state.enrolments[c.id]);

  return (
    <>
      <FocusHeader backTo="/learning" backLabel={t('nav.learning')} backIcon="close" title={course.title} />
      <main id="main" tabIndex={-1} className="mx-auto flex w-full max-w-content flex-1 flex-col gap-10 px-4 py-6 focus:outline-none md:px-5 md:py-10">
        <section className="grid grid-cols-1 items-center gap-8 rounded-xl bg-surface p-6 md:p-10 lg:grid-cols-2">
          <div className="flex flex-col items-start gap-4">
            {cert && (
              <Badge tone="celebrate" icon={Award}>
                {t('complete.unlocked')}
              </Badge>
            )}
            <h1 className="text-3xl md:text-5xl">{t('complete.title')}</h1>
            <p className="max-w-prose text-lg text-ink-secondary">
              {cert ? t('complete.bodyCertificate', { course: course.title }) : t('complete.body', { course: course.title })}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {cert ? (
                <ButtonLink to={`/certificates/${cert.id}`} variant="primary" size="lg" iconEnd={ArrowRight}>
                  {t('complete.viewCertificate')}
                </ButtonLink>
              ) : (
                <ButtonLink to="/explore" variant="primary" size="lg">
                  {t('progressPage.findNext')}
                </ButtonLink>
              )}
              <Link to="/learning" className="inline-flex min-h-11 items-center px-2 font-bold text-accent underline-offset-4 hover:underline">
                {t('complete.backToLearning')}
              </Link>
            </div>
          </div>
          {art && (
            <figure>
              <CertificateArt data={art.data} className="border-1.5 border-line" />
            </figure>
          )}
        </section>

        <CourseRow title={t('complete.momentum')} courses={more} seeAll={{ to: '/explore', label: t('home.rows.seeAll') }} />
      </main>
    </>
  );
}
