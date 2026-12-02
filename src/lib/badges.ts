import { BadgeCheck, Download, Feather, Flame, GraduationCap, Moon, type IconComponent } from '../components/ui/icons';
import { getCourse } from '../data/courses';
import type { LearnerState } from '../data/seed';
import { courseProgress } from './progress';

export type BadgeId = 'first-course' | 'streak-7' | 'night-owl' | 'data-saver' | 'offline-ready' | 'quiz-ace';

export interface BadgeStatus {
  id: BadgeId;
  icon: IconComponent;
  unlocked: boolean;
  /** For countable badges: how close the learner is. */
  progress?: { current: number; target: number };
}

/** Badge rules as config: names/descriptions live in the locale files under badges.<id>. */
const RULES: Array<{ id: BadgeId; icon: IconComponent; target?: number; value: (s: LearnerState) => number }> = [
  {
    id: 'first-course',
    icon: GraduationCap,
    target: 1,
    value: (s) =>
      Object.values(s.enrolments).filter((e) => {
        const c = getCourse(e.courseId);
        return c && courseProgress(c, e.completedLessons).complete;
      }).length,
  },
  { id: 'streak-7', icon: Flame, target: 7, value: (s) => s.streakDays },
  { id: 'night-owl', icon: Moon, value: (s) => (s.nightOwl ? 1 : 0) },
  { id: 'data-saver', icon: Feather, target: 10, value: (s) => Math.floor(s.dataSavedMb) },
  { id: 'offline-ready', icon: Download, target: 3, value: (s) => Object.keys(s.downloads).length },
  { id: 'quiz-ace', icon: BadgeCheck, value: (s) => s.perfectQuizzes },
];

export function evaluateBadges(state: LearnerState): BadgeStatus[] {
  return RULES.map((r) => {
    const current = r.value(state);
    const target = r.target ?? 1;
    return {
      id: r.id,
      icon: r.icon,
      unlocked: current >= target,
      // Every locked badge shows how close it is ("0 of 1", "4 of 7").
      progress: { current: Math.min(current, target), target },
    };
  });
}
