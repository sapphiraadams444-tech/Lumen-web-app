/** Only completed, reviewed video files belong here. Missing entries stay coming soon. */
export interface LessonMedia {
  url: string;
  durationSeconds: number;
  sizeMb: number;
  source: 'gemini-notebook';
}

export const LESSON_MEDIA: Record<string, LessonMedia> = {
  'data-analysis-beginners:m1/w1l1': {
    url: '/media/lessons/data-analysis-beginners/what-data-analysts-do-v1.mp4',
    durationSeconds: 325.984943,
    sizeMb: 25.39,
    source: 'gemini-notebook',
  },
  'data-analysis-beginners:m2/w2l1': {
    url: '/media/lessons/data-analysis-beginners/sorting-filtering-totals-v1.mp4',
    durationSeconds: 395.180408,
    sizeMb: 31.41,
    source: 'gemini-notebook',
  },
  'data-analysis-beginners:m3/w3l1': {
    url: '/media/lessons/data-analysis-beginners/pick-the-right-chart-v1.mp4',
    durationSeconds: 298.980136,
    sizeMb: 22.22,
    source: 'gemini-notebook',
  },
};
