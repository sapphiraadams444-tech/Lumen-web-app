import type { Course, Lesson, Module } from './types';
import type { LessonPackage, QuizQuestion, ReadingContent } from '../shared/lessonPackage';
import { LESSON_MEDIA } from './lessonMedia';
import { FREE_LESSON_NOTES } from './freeLessonNotes';

export type { QuizQuestion, ReadingContent };

/**
 * Generated lesson CONTENT (course-language text, not UI copy). The key-flow course
 * (Data Analysis for Beginners) has hand-written quizzes; every other course gets
 * plausible generated content built from its own objectives.
 */


const HAND_WRITTEN_QUIZZES: Record<string, QuizQuestion[]> = {
  'data-analysis-beginners:m1/w1l3': [
    {
      id: 'q1',
      question: 'A column called "Price" has "₦2,000", "2000" and "two thousand". What is the problem?',
      options: ['The values are written in different formats', 'There are too many rows', 'Prices should never be in a spreadsheet'],
      answer: 0,
      explanation: 'Mixed formats stop totals and averages from working. Make every value a plain number first.',
    },
    {
      id: 'q2',
      question: 'In a tidy table, what should each row be?',
      options: ['A random note', 'One record, like one sale or one student', 'A chart'],
      answer: 1,
      explanation: 'One row per record, one column per detail. That is what makes a table easy to analyse.',
    },
    {
      id: 'q3',
      question: 'You find the same sale listed twice. What should you do?',
      options: ['Leave it, more data is better', 'Delete the whole column', 'Remove the duplicate row'],
      answer: 2,
      explanation: 'Duplicates make totals too high. Removing them is a normal part of cleaning data.',
    },
  ],
  'data-analysis-beginners:m3/w3l2': [
    {
      id: 'q1',
      question: 'You want to show how sales changed month by month. Which chart fits best?',
      options: ['A line chart', 'A pie chart', 'A table with no chart'],
      answer: 0,
      explanation: 'Line charts show change over time clearly.',
    },
    {
      id: 'q2',
      question: 'What makes a good insight?',
      options: ['A long list of every number', 'One clear finding and why it matters', 'A chart with no title'],
      answer: 1,
      explanation: 'An insight answers a question and says what to do next.',
    },
    {
      id: 'q3',
      question: 'Average sales are ₦50,000 but one day is ₦900,000. What should you check?',
      options: ['Nothing, averages are always right', 'Use a pie chart instead', 'Whether that day is an error or a special event'],
      answer: 2,
      explanation: 'Unusual values (outliers) can pull the average up. Always check them before you share findings.',
    },
  ],
};

const DISTRACTORS = [
  'Memorise every rule by heart before practising',
  'Skip the practice and only watch the videos',
  'Buy expensive software before you start',
  'Wait until you feel ready before trying anything',
];

export function quizFor(course: Course, module: Module, lesson: Lesson): QuizQuestion[] {
  const hand = HAND_WRITTEN_QUIZZES[`${course.id}:${module.id}/${lesson.id}`];
  if (hand) return hand;
  // Generated: "Which of these is part of this course?" with the real objective as the answer.
  return course.objectives.slice(0, 3).map((objective, i) => {
    const answer = i % 3;
    const wrong = [DISTRACTORS[i % DISTRACTORS.length], DISTRACTORS[(i + 1) % DISTRACTORS.length]];
    const options = [...wrong];
    options.splice(answer, 0, objective);
    return {
      id: `q${i + 1}`,
      question: i === 0 ? `Which of these will you be able to do after "${module.title}"?` : 'Which of these is a real goal of this course?',
      options,
      answer,
      explanation: `"${objective}" is one of the goals of ${course.title}. Small, regular practice is how you get there.`,
    };
  });
}

export function readingFor(course: Course, module: Module, lesson: Lesson): ReadingContent {
  const goal = course.objectives[(module.week - 1) % course.objectives.length];
  return {
    intro: `In this reading you'll learn "${lesson.title}". It takes about ${lesson.minutes} minutes and builds towards one goal of the course: ${goal.toLowerCase()}.`,
    sections: [
      {
        heading: 'The big idea',
        body: `${module.title} is about small steps you can repeat. ${course.instructor.name.split(' ')[0]} uses everyday Nigerian examples, so you can try each idea the same day you read it.`,
      },
      {
        heading: 'Try it now',
        body: `Take five minutes and apply "${lesson.title}" to something real: your studies, your job or a small business you know. Write down one thing that surprised you.`,
      },
      {
        heading: 'Common mistake',
        body: 'Most beginners try to do everything at once. Pick one idea from this reading and use it well before moving on.',
      },
    ],
    tip: 'Tip: this reading works offline once downloaded, and uses almost no data.',
  };
}

export function transcriptFor(course: Course, lesson: Lesson): string[] {
  return [
    `Hello and welcome. I'm ${course.instructor.name}, and in this lesson we cover "${lesson.title}".`,
    `By the end of these ${lesson.minutes} minutes you'll be able to explain the main idea in your own words and try it on a real example.`,
    'We start with a simple example, then look at a common mistake, and finish with a short practice task you can do on your phone.',
    'Pause any time. When you are ready, mark the lesson complete and move on to the next step.',
  ];
}

/**
 * The stored lesson package for courses without hand-authored content. Used by the
 * server seed (server/db/seed.ts); the client reads packages from the API or IndexedDB.
 */
export function generatedPackage(course: Course, module: Module, lesson: Lesson): LessonPackage {
  const lessonKey = `${module.id}/${lesson.id}`;
  const contentKey = `${course.id}:${lessonKey}`;
  const media = LESSON_MEDIA[contentKey];
  return {
    courseId: course.id,
    lessonKey,
    contentVersion: FREE_LESSON_NOTES[contentKey] ? 2 : 1,
    reading: lesson.type === 'reading' ? readingFor(course, module, lesson) : undefined,
    transcript: lesson.type === 'video' ? FREE_LESSON_NOTES[contentKey] ?? transcriptFor(course, lesson) : undefined,
    ...(media ? { mediaUrl: media.url, mediaSource: media.source } : {}),
    quiz: lesson.type === 'quiz' ? quizFor(course, module, lesson) : undefined,
    capabilities: { worksOffline: true, needsInternet: lesson.type === 'video' ? ['videoStream'] : [] },
  };
}
