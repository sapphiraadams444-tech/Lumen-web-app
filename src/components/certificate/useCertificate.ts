import { useTranslation } from 'react-i18next';
import { getCourse } from '../../data/courses';
import type { Certificate } from '../../data/seed';
import type { Course } from '../../data/types';
import { useFormat } from '../../i18n/format';
import { useLearner } from '../../state/learner';
import type { CertificateData } from './CertificateArt';
import type { CertificateLabels } from '../../lib/certificateImage';

/** Everything a certificate needs, formatted for the current language. */
export function useCertificate(cert: Certificate | undefined): { course: Course; data: CertificateData; labels: CertificateLabels } | null {
  const { t } = useTranslation();
  const f = useFormat();
  const { state } = useLearner();
  const course = cert ? getCourse(cert.courseId) : undefined;
  if (!cert || !course) return null;
  return {
    course,
    data: {
      id: cert.id,
      learnerName: state.account?.name ?? '',
      courseTitle: course.title,
      instructorName: course.instructor.name,
      issuedLabel: f.date(cert.issuedAt, 'long'),
      detailLabel: t('certificate.detail', {
        hours: t('courseDetails.hours', { count: course.totalHours }),
        level: t(`course.level.${course.level}`),
      }),
    },
    labels: {
      brand: t('app.name'),
      heading: t('certificate.heading'),
      certifies: t('certificate.certifies'),
      completed: t('certificate.completed'),
      instructor: t('certificate.instructor'),
      idLabel: t('certificate.idLabel'),
      dateLabel: t('certificate.dateLabel'),
    },
  };
}

/** Public verification link: anyone can open it to confirm the certificate is real. */
export function certificateUrl(id: string): string {
  return `${window.location.origin}/verify/${id}`;
}
