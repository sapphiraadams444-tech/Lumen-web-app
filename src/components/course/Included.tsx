import { Award, BookOpen, Clock, Download } from '../ui/icons';
import { useTranslation } from 'react-i18next';
import type { Course } from '../../data/types';
import { courseMinutes, lessonCount } from '../../data/courses';
import { useDuration } from './useDuration';

/** "What you get": lessons, pace, offline, certificate. Used on course details and enrol confirm. */
export function Included({ course }: { course: Course }) {
  const { t } = useTranslation();
  const duration = useDuration();
  const items = [
    { icon: BookOpen, text: t('courseDetails.included.lessons', { count: lessonCount(course), duration: duration(courseMinutes(course)) }) },
    { icon: Clock, text: t('courseDetails.included.pace', { count: course.durationWeeks }) },
    { icon: Download, text: t('courseDetails.included.offline') },
    ...(course.certificate ? [{ icon: Award, text: t('courseDetails.included.certificate') }] : []),
  ];
  return (
    <ul className="flex flex-col gap-2">
      {items.map(({ icon: Icon, text }) => (
        <li key={text} className="flex items-start gap-2 text-sm text-ink-secondary">
          <Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
          <span>{text}</span>
        </li>
      ))}
    </ul>
  );
}
