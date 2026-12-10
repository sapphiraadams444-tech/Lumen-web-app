import type { ContentLanguage } from '../i18n/languages';

/**
 * Course records are canonical source content. The browser projects translated
 * titles, outlines and lesson text without changing IDs, code, media or reviews.
 * Interface labels (category names, levels, controls) go through t().
 */

export type CategoryId = 'tech-data' | 'design' | 'business' | 'communication' | 'career' | 'finance' | 'engineering';
export type Level = 'beginner' | 'intermediate' | 'advanced';
export type LessonType = 'video' | 'reading' | 'quiz';

export interface Lesson {
  id: string;
  title: string;
  minutes: number;
  type: LessonType;
  /** Download size for offline use, in MB (video lessons also list an audio-only size). */
  sizeMb: number;
  audioSizeMb?: number;
  /** A video lesson whose video file is not uploaded yet: the transcript stands in for it. */
  mediaPending?: boolean;
}

export interface Module {
  id: string;
  /** Week number: modules follow a week-by-week structure (Open University). */
  week: number;
  title: string;
  lessons: Lesson[];
}

export interface Instructor {
  name: string;
  title: string;
  bio: string;
}

export interface Review {
  id: string;
  author: string;
  rating: number;
  date: string; // ISO
  text: string;
}

export interface Course {
  id: string;
  title: string;
  /** One-line, jargon-free summary for cards and search. */
  summary: string;
  category: CategoryId;
  level: Level;
  durationWeeks: number;
  totalHours: number;
  /** 0 = free */
  priceNaira: number;
  instalmentsAvailable: boolean;
  certificate: boolean;
  rating: number;
  reviewCount: number;
  instructor: Instructor;
  objectives: string[];
  modules: Module[];
  reviews: Review[];
  /** Content languages. Displayed from Phase 6. */
  availableLanguages: ContentLanguage[];
  popularThisWeek: boolean;
  /** ISO date, used for "newest" sort. */
  publishedAt: string;
  /** Extra search terms (e.g. "excel", "spreadsheet"). */
  tags: string[];
}
