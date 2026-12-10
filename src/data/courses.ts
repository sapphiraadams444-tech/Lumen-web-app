import type { Course, Lesson, LessonType, Module, Review } from './types';
import { LESSON_MEDIA } from './lessonMedia';
import { localizeCourse } from '../i18n/content';

/**
 * Canonical catalogue. Display translations are applied separately, so server
 * publishing, lesson identifiers, media languages and offline storage stay stable.
 */

/** Optional 4th item: measured sizes that override the estimate (the seeded demo downloads use these). */
type LessonSpec = [title: string, minutes: number, type: LessonType, sizes?: { sizeMb?: number; audioSizeMb?: number }];

/** Download sizes are estimated from length: ~2.2 MB/min video, ~0.35 MB/min audio-only. */
function lesson(id: string, [title, minutes, type, sizes]: LessonSpec): Lesson {
  const round = (n: number) => Math.round(n * 10) / 10;
  if (type === 'video')
    return { id, title, minutes, type, sizeMb: sizes?.sizeMb ?? round(minutes * 2.2), audioSizeMb: sizes?.audioSizeMb ?? round(minutes * 0.35) };
  return { id, title, minutes, type, sizeMb: sizes?.sizeMb ?? (type === 'reading' ? 0.3 : 0.1) };
}

function mod(week: number, title: string, lessons: LessonSpec[]): Module {
  return { id: `m${week}`, week, title, lessons: lessons.map((l, i) => lesson(`w${week}l${i + 1}`, l)) };
}

function reviews(...items: Array<[author: string, rating: number, date: string, text: string]>): Review[] {
  return items.map(([author, rating, date, text], i) => ({ id: `r${i + 1}`, author, rating, date, text }));
}

export const COURSES: Course[] = [
  // ─── Tech & Data ──────────────────────────────────────────────
  {
    id: 'data-analysis-beginners',
    title: 'Data Analysis for Beginners',
    summary: 'Turn messy spreadsheets into clear answers. No maths degree needed.',
    category: 'tech-data',
    level: 'beginner',
    durationWeeks: 3,
    totalHours: 6,
    priceNaira: 0,
    instalmentsAvailable: false,
    certificate: true,
    rating: 4.8,
    reviewCount: 2140,
    instructor: {
      name: 'Dr. Ngozi Okafor',
      title: 'Data Analyst, Lagos Business School',
      bio: 'Ngozi has taught over 10,000 first-time analysts and spent eight years turning bank data into decisions.',
    },
    objectives: [
      'Clean and sort a real dataset in a spreadsheet',
      'Answer everyday questions with totals, averages and filters',
      'Pick the right chart and explain what it shows',
      'Share your findings in a one-page summary',
    ],
    modules: [
      mod(1, 'Meet your data', [
        ['What data analysts actually do', 8, 'video'],
        ['Rows, columns and tidy tables', 10, 'reading'],
        ['Quick check: spot the messy data', 5, 'quiz'],
      ]),
      mod(2, 'Ask questions with numbers', [
        ['Sorting, filtering and totals', 12, 'video'],
        ['Averages without the fear', 9, 'reading'],
      ]),
      mod(3, 'Tell the story', [
        ['Pick the right chart', 11, 'video'],
        ['Final check: your first insight', 6, 'quiz'],
      ]),
    ],
    reviews: reviews(
      ['Halima B.', 5, '2026-10-14', 'I finally understand spreadsheets. The week-by-week pace was perfect around my exams.'],
      ['Chinedu A.', 5, '2026-09-30', 'Short lessons I could finish on the bus. Got my certificate in 3 weeks.'],
      ['Bola O.', 4, '2026-09-02', 'Clear and friendly. I wanted a bit more practice data, but great for a free course.'],
    ),
    availableLanguages: ['en', 'ha'],
    popularThisWeek: true,
    publishedAt: '2026-08-01',
    tags: ['data', 'excel', 'spreadsheet', 'analytics', 'charts', 'statistics'],
  },
  {
    id: 'python-basics',
    title: 'Python Basics',
    summary: 'Write your first programs and automate boring tasks, step by step.',
    category: 'tech-data',
    level: 'beginner',
    durationWeeks: 5,
    totalHours: 15,
    priceNaira: 15000,
    instalmentsAvailable: true,
    certificate: true,
    rating: 4.7,
    reviewCount: 3285,
    instructor: {
      name: 'Emeka Nwosu',
      title: 'Software Engineer, fintech',
      bio: 'Emeka builds payment systems by day and has taught thousands of beginners to code by night.',
    },
    objectives: [
      'Write and run Python on your phone or laptop',
      'Use variables, decisions and loops with confidence',
      'Read and fix simple error messages',
      'Automate a real task, like renaming 100 files',
    ],
    modules: [
      mod(1, 'Hello, Python', [
        ['Setting up in 5 minutes', 6, 'video'],
        ['Your first program', 12, 'reading'],
      ]),
      mod(2, 'Storing information', [
        ['Variables and data types', 10, 'video'],
        ['Practice: a tip calculator', 5, 'quiz'],
      ]),
      mod(3, 'Making decisions', [
        ['If, else and comparisons', 11, 'video'],
        ['Quick check: decisions', 5, 'quiz'],
      ]),
      mod(4, 'Repeating with loops', [
        ['For and while loops', 12, 'video', { audioSizeMb: 3.1 }],
        ['Week 4 quiz: loops', 8, 'quiz', { sizeMb: 0.3 }],
      ]),
      mod(5, 'Automate a real task', [
        ['Working with files', 14, 'video'],
        ['Final project: rename 100 files', 15, 'reading'],
      ]),
    ],
    reviews: reviews(
      ['Ifeoma C.', 5, '2026-11-02', 'I was scared of coding. Emeka explains everything like a patient big brother.'],
      ['Sani M.', 5, '2026-10-21', 'Paying in instalments made this possible for me. Worth every naira.'],
      ['Tolu A.', 4, '2026-10-05', 'Great pace. The loops week is tough but the quiz helps it stick.'],
    ),
    availableLanguages: ['en'],
    popularThisWeek: true,
    publishedAt: '2026-06-12',
    tags: ['coding', 'programming', 'python', 'automation', 'software'],
  },
  {
    id: 'excel-everyday',
    title: 'Excel for Everyday Work',
    summary: 'The 20% of Excel that does 80% of office work, from formulas to tidy reports.',
    category: 'tech-data',
    level: 'beginner',
    durationWeeks: 2,
    totalHours: 4,
    priceNaira: 5000,
    instalmentsAvailable: false,
    certificate: true,
    rating: 4.6,
    reviewCount: 1520,
    instructor: {
      name: 'Ibrahim Musa',
      title: 'Finance Officer and Excel trainer',
      bio: 'Ibrahim has trained civil servants and SME owners across Kano and Abuja to save hours every week.',
    },
    objectives: ['Write SUM, IF and VLOOKUP formulas', 'Format a report people can read', 'Build a simple pivot table'],
    modules: [
      mod(1, 'Formulas that save time', [
        ['SUM, AVERAGE and friends', 9, 'video'],
        ['IF and VLOOKUP in plain words', 12, 'reading'],
        ['Quick check: formulas', 5, 'quiz'],
      ]),
      mod(2, 'Reports people can read', [
        ['Formatting that helps', 8, 'video'],
        ['Your first pivot table', 10, 'video'],
      ]),
    ],
    reviews: reviews(
      ['Aisha K.', 5, '2026-10-30', 'My boss noticed my reports the very next week.'],
      ['Obinna E.', 4, '2026-09-18', 'Short and practical. VLOOKUP finally makes sense.'],
      ['Grace I.', 5, '2026-08-27', 'Perfect for evenings after work. Two weeks, done.'],
    ),
    availableLanguages: ['en'],
    popularThisWeek: false,
    publishedAt: '2026-05-03',
    tags: ['excel', 'spreadsheet', 'office', 'formulas', 'data'],
  },
  {
    id: 'sql-data-analysis',
    title: 'SQL for Data Analysis',
    summary: 'Ask big databases precise questions and get answers in seconds.',
    category: 'tech-data',
    level: 'advanced',
    durationWeeks: 6,
    totalHours: 20,
    priceNaira: 30000,
    instalmentsAvailable: true,
    certificate: true,
    rating: 4.7,
    reviewCount: 640,
    instructor: {
      name: 'Chiamaka Eze',
      title: 'Senior Data Engineer, telecoms',
      bio: 'Chiamaka designs data pipelines that handle millions of mobile records a day.',
    },
    objectives: ['Write SELECT, JOIN and GROUP BY queries', 'Use window functions for rankings', 'Tune slow queries'],
    modules: [
      mod(1, 'Thinking in tables', [
        ['How databases store data', 10, 'video'],
        ['SELECT and WHERE', 14, 'video'],
      ]),
      mod(2, 'Joining data', [
        ['JOINs explained with real tables', 15, 'video'],
        ['Practice: join three tables', 10, 'quiz'],
      ]),
      mod(3, 'Summaries', [
        ['GROUP BY and HAVING', 13, 'video'],
        ['Reading: common mistakes', 10, 'reading'],
      ]),
      mod(4, 'Window functions', [
        ['Rankings and running totals', 16, 'video'],
        ['Week 4 quiz', 10, 'quiz'],
      ]),
    ],
    reviews: reviews(
      ['Kunle F.', 5, '2026-10-12', 'Hard but fair. The JOIN diagrams are the best I have seen.'],
      ['Amaka O.', 4, '2026-09-08', 'Helped me pass a data engineer interview.'],
      ['Musa D.', 5, '2026-08-01', 'Real telecom examples made it feel useful straight away.'],
    ),
    availableLanguages: ['en'],
    popularThisWeek: false,
    publishedAt: '2026-11-10',
    tags: ['sql', 'database', 'data', 'queries', 'analytics'],
  },

  // ─── Design ───────────────────────────────────────────────────
  {
    id: 'ui-design-foundations',
    title: 'UI Design Foundations',
    summary: 'Design clean, usable app screens using simple, repeatable rules.',
    category: 'design',
    level: 'intermediate',
    durationWeeks: 6,
    totalHours: 18,
    priceNaira: 25000,
    instalmentsAvailable: true,
    certificate: true,
    rating: 4.6,
    reviewCount: 812,
    instructor: {
      name: 'Aisha Bello',
      title: 'Product Designer, digital bank',
      bio: 'Aisha designs banking apps used by millions of Nigerians and mentors new designers every year.',
    },
    objectives: ['Lay out screens on an 8pt grid', 'Choose accessible colours', 'Build a type scale', 'Design a 3-screen app flow'],
    modules: [
      mod(1, 'Seeing like a designer', [
        ['Why some layouts feel calm', 9, 'video'],
        ['Spacing and the 8pt grid', 12, 'reading'],
      ]),
      mod(2, 'Colour and contrast', [
        ['Accessible colour in practice', 11, 'video'],
        ['Quick check: contrast', 5, 'quiz'],
      ]),
      mod(3, 'Type that reads well', [
        ['Building a type scale', 10, 'video'],
        ['Reading: font pairing myths', 8, 'reading'],
      ]),
      mod(4, 'Your first flow', [
        ['From sketch to screen', 15, 'video'],
        ['Project: a 3-screen app', 20, 'reading'],
      ]),
    ],
    reviews: reviews(
      ['Femi J.', 5, '2026-10-25', 'The contrast lesson changed how I design forever.'],
      ['Ngozi P.', 4, '2026-09-29', 'Great structure. I wish the project had more feedback.'],
      ['Yusuf B.', 5, '2026-09-11', 'I got my first freelance client from my project.'],
    ),
    availableLanguages: ['en'],
    popularThisWeek: false,
    publishedAt: '2026-10-20',
    tags: ['ui', 'ux', 'figma', 'design', 'apps'],
  },
  {
    id: 'canva-small-business',
    title: 'Canva Graphics for Small Businesses',
    summary: 'Make flyers, posts and price lists that look professional, free and on your phone.',
    category: 'design',
    level: 'beginner',
    durationWeeks: 2,
    totalHours: 3,
    priceNaira: 0,
    instalmentsAvailable: false,
    certificate: true,
    rating: 4.5,
    reviewCount: 1980,
    instructor: {
      name: 'Funmilayo Adebayo',
      title: 'Brand designer for SMEs',
      bio: 'Funmi has designed for over 300 small businesses, from Balogun Market traders to Abuja bakeries.',
    },
    objectives: ['Design a flyer in 15 minutes', 'Keep your brand colours consistent', 'Export images that load fast on WhatsApp'],
    modules: [
      mod(1, 'Design basics on your phone', [
        ['A tour of Canva', 7, 'video'],
        ['Fonts, colours and space', 9, 'reading'],
      ]),
      mod(2, 'Make it for your business', [
        ['Flyer from a template', 10, 'video'],
        ['Quick check: good or busy?', 4, 'quiz'],
      ]),
    ],
    reviews: reviews(
      ['Blessing U.', 5, '2026-11-05', 'My cake business posts look so much better now.'],
      ['Abdul R.', 4, '2026-10-02', 'Simple and quick. Great for beginners.'],
      ['Joy N.', 5, '2026-09-14', 'Free and actually useful. Thank you!'],
    ),
    availableLanguages: ['en', 'ig'],
    popularThisWeek: true,
    publishedAt: '2026-07-22',
    tags: ['canva', 'graphics', 'flyer', 'social media', 'design', 'marketing'],
  },

  // ─── Business ─────────────────────────────────────────────────
  {
    id: 'start-small-business',
    title: 'Start a Small Business in Nigeria',
    summary: 'From idea to first customers: registration, pricing and keeping records.',
    category: 'business',
    level: 'beginner',
    durationWeeks: 4,
    totalHours: 8,
    priceNaira: 12000,
    instalmentsAvailable: true,
    certificate: true,
    rating: 4.8,
    reviewCount: 1210,
    instructor: {
      name: 'Hauwa Sani',
      title: 'Founder and SME adviser',
      bio: 'Hauwa runs a food-processing company in Kaduna and advises women-led startups.',
    },
    objectives: ['Test your idea cheaply', 'Register with CAC step by step', 'Price for profit', 'Keep simple records'],
    modules: [
      mod(1, 'Is your idea worth it?', [
        ['Test before you spend', 9, 'video'],
        ['Talk to 10 customers', 8, 'reading'],
      ]),
      mod(2, 'Make it official', [
        ['CAC registration, step by step', 12, 'video'],
        ['Quick check: business names', 4, 'quiz'],
      ]),
      mod(3, 'Pricing for profit', [
        ['Costs, margins and price', 11, 'video'],
        ['Practice: price a product', 6, 'quiz'],
      ]),
      mod(4, 'Keep the books simple', [
        ['A notebook bookkeeping system', 10, 'video'],
        ['Reading: tax basics', 10, 'reading'],
      ]),
    ],
    reviews: reviews(
      ['Zainab L.', 5, '2026-10-18', 'The pricing lesson saved my small business.'],
      ['Chidi O.', 5, '2026-09-25', 'Registered my business with CAC the same week.'],
      ['Mary E.', 4, '2026-08-30', 'Practical and very Nigerian. Loved the examples.'],
    ),
    availableLanguages: ['en', 'ha'],
    popularThisWeek: true,
    publishedAt: '2026-04-15',
    tags: ['business', 'startup', 'entrepreneur', 'cac', 'sme', 'money'],
  },
  {
    id: 'digital-marketing-social',
    title: 'Digital Marketing with Social Media',
    summary: 'Grow customers on Instagram, WhatsApp and TikTok with a small budget.',
    category: 'business',
    level: 'intermediate',
    durationWeeks: 4,
    totalHours: 10,
    priceNaira: 18000,
    instalmentsAvailable: true,
    certificate: true,
    rating: 4.5,
    reviewCount: 905,
    instructor: {
      name: 'Olumide Bankole',
      title: 'Growth marketer',
      bio: 'Olumide has run campaigns for Lagos brands and teaches small businesses to sell online.',
    },
    objectives: ['Plan a month of posts', 'Use WhatsApp Business catalogues', 'Run a ₦5,000 ad test', 'Read your numbers'],
    modules: [
      mod(1, 'Know your customer', [
        ['Who buys and why', 10, 'video'],
        ['Reading: content pillars', 8, 'reading'],
      ]),
      mod(2, 'Content that sells', [
        ['Posts, reels and stories', 12, 'video'],
        ['Quick check: hooks', 5, 'quiz'],
      ]),
      mod(3, 'Small-budget ads', [
        ['Your first ₦5,000 ad', 13, 'video'],
        ['Reading the results', 9, 'reading'],
      ]),
    ],
    reviews: reviews(
      ['Kemi A.', 5, '2026-10-09', 'My shoe store got 40 new WhatsApp orders in a month.'],
      ['Usman G.', 4, '2026-09-03', 'Good, practical ad advice for small budgets.'],
      ['Rita O.', 4, '2026-08-12', 'Some lessons are long, but the content is gold.'],
    ),
    availableLanguages: ['en'],
    popularThisWeek: false,
    publishedAt: '2026-09-05',
    tags: ['marketing', 'social media', 'instagram', 'whatsapp', 'tiktok', 'ads', 'business'],
  },

  // ─── Communication & Writing ─────────────────────────────────
  {
    id: 'public-speaking',
    title: 'Confident Public Speaking',
    summary: 'Speak clearly in class, at work and on video, even if you get nervous.',
    category: 'communication',
    level: 'beginner',
    durationWeeks: 3,
    totalHours: 5,
    priceNaira: 8000,
    instalmentsAvailable: false,
    certificate: true,
    rating: 4.7,
    reviewCount: 1105,
    instructor: {
      name: 'Kelechi Obi',
      title: 'Speech coach and broadcaster',
      bio: 'Kelechi hosted radio in Port Harcourt for ten years and now coaches students and executives.',
    },
    objectives: ['Calm your nerves before you speak', 'Structure a 3-minute talk', 'Use your voice and pauses', 'Handle questions'],
    modules: [
      mod(1, 'Beat the nerves', [
        ['Why we get nervous', 7, 'video'],
        ['A 2-minute calm routine', 6, 'reading'],
      ]),
      mod(2, 'Say it clearly', [
        ['The 3-part talk', 10, 'video'],
        ['Quick check: structure', 4, 'quiz'],
      ]),
      mod(3, 'Own the room', [
        ['Voice, pace and pauses', 9, 'video'],
        ['Handling tough questions', 8, 'reading'],
      ]),
    ],
    reviews: reviews(
      ['Adaeze N.', 5, '2026-11-01', 'I presented my final-year project without shaking. Thank you!'],
      ['Seun T.', 5, '2026-10-11', 'The calm routine works. I use it before every meeting.'],
      ['Hadiza Y.', 4, '2026-09-20', 'Wish it had more practice videos, but very helpful.'],
    ),
    availableLanguages: ['en', 'yo'],
    popularThisWeek: false,
    publishedAt: '2026-03-28',
    tags: ['speaking', 'presentation', 'confidence', 'communication'],
  },
  {
    id: 'business-writing',
    title: 'Business Writing That Gets Read',
    summary: 'Write emails, reports and proposals that are short, clear and get replies.',
    category: 'communication',
    level: 'intermediate',
    durationWeeks: 3,
    totalHours: 6,
    priceNaira: 6500,
    instalmentsAvailable: false,
    certificate: true,
    rating: 4.4,
    reviewCount: 530,
    instructor: {
      name: 'Adaeze Nnamdi',
      title: 'Communications Manager',
      bio: 'Adaeze writes for a pan-African bank and trains teams to write with less jargon.',
    },
    objectives: ['Write emails that get replies', 'Cut jargon and long sentences', 'Structure a one-page report'],
    modules: [
      mod(1, 'Clear beats clever', [
        ['The one-idea email', 8, 'video'],
        ['Cut the jargon', 9, 'reading'],
      ]),
      mod(2, 'Reports and proposals', [
        ['The one-page report', 11, 'video'],
        ['Quick check: rewrite this', 6, 'quiz'],
      ]),
    ],
    reviews: reviews(
      ['Tunji B.', 5, '2026-10-16', 'My emails are half as long and get twice the replies.'],
      ['Ngozi F.', 4, '2026-09-09', 'Useful for anyone starting a first office job.'],
      ['Ali S.', 4, '2026-08-19', 'Good examples. A little short.'],
    ),
    availableLanguages: ['en'],
    popularThisWeek: false,
    publishedAt: '2026-11-01',
    tags: ['writing', 'email', 'reports', 'communication', 'office'],
  },

  // ─── Career Skills ────────────────────────────────────────────
  {
    id: 'cv-writing',
    title: 'CV Writing That Gets Interviews',
    summary: 'Turn your experience, even with no job yet, into a CV recruiters actually read.',
    category: 'career',
    level: 'beginner',
    durationWeeks: 2,
    totalHours: 3,
    priceNaira: 0,
    instalmentsAvailable: false,
    certificate: true,
    rating: 4.8,
    reviewCount: 2760,
    instructor: {
      name: 'Yusuf Abdullahi',
      title: 'Recruiter and career coach',
      bio: 'Yusuf has screened over 20,000 CVs for Nigerian and international employers.',
    },
    objectives: ['Write a strong summary in 3 lines', 'Show results, not duties', 'Tailor your CV in 10 minutes', 'Avoid the top 5 CV mistakes'],
    modules: [
      mod(1, 'What recruiters look for', [
        ['The 7-second scan', 6, 'video'],
        ['Results, not duties', 8, 'reading'],
      ]),
      mod(2, 'Write your CV', [
        ['Your 3-line summary', 9, 'video', { audioSizeMb: 2.8 }],
        ['No experience? Use this', 7, 'reading'],
      ]),
      mod(3, 'Tailor and send', [
        ['Tailoring in 10 minutes', 8, 'video'],
        ['Quick check: spot the mistakes', 5, 'quiz'],
      ]),
      mod(4, 'Beyond the CV', [
        ['Cover notes that work', 7, 'reading'],
        ['Final check: CV review', 6, 'quiz'],
      ]),
    ],
    reviews: reviews(
      ['Fatima G.', 5, '2026-11-08', 'Three interviews in two weeks after I rewrote my CV.'],
      ['Ebuka M.', 5, '2026-10-19', 'The "no experience" lesson is perfect for graduates.'],
      ['Ruth A.', 4, '2026-09-27', 'Quick and clear. I finished it in a weekend.'],
    ),
    availableLanguages: ['en', 'yo', 'ig'],
    popularThisWeek: true,
    publishedAt: '2026-02-11',
    tags: ['cv', 'resume', 'job', 'career', 'interview', 'graduate'],
  },
  {
    id: 'job-interview',
    title: 'Ace Your Job Interview',
    summary: 'Prepare answers, practise out loud and walk in calm, in one week.',
    category: 'career',
    level: 'beginner',
    durationWeeks: 1,
    totalHours: 2,
    priceNaira: 4000,
    instalmentsAvailable: false,
    certificate: true,
    rating: 4.6,
    reviewCount: 870,
    instructor: {
      name: 'Zainab Lawal',
      title: 'HR Business Partner',
      bio: 'Zainab has hired for oil and gas, tech and NGOs, and knows what interviewers want to hear.',
    },
    objectives: ['Answer "Tell me about yourself"', 'Use the STAR method', 'Ask smart questions at the end'],
    modules: [
      mod(1, 'Interview ready in a week', [
        ['Tell me about yourself', 8, 'video'],
        ['The STAR method', 9, 'reading'],
        ['Practice: answer 3 questions', 6, 'quiz'],
      ]),
    ],
    reviews: reviews(
      ['Daniel K.', 5, '2026-10-28', 'STAR method got me my first job offer.'],
      ['Aminat S.', 4, '2026-09-22', 'Short and to the point. Exactly what I needed.'],
      ['Victor O.', 5, '2026-09-01', 'Did it the night before my interview. It worked!'],
    ),
    availableLanguages: ['en'],
    popularThisWeek: false,
    publishedAt: '2026-10-08',
    tags: ['interview', 'job', 'career', 'hiring'],
  },

  // ─── Personal Finance ─────────────────────────────────────────
  {
    id: 'budgeting-basics',
    title: 'Personal Budgeting Basics',
    summary: 'Make your money last the whole month with a simple, realistic budget.',
    category: 'finance',
    level: 'beginner',
    durationWeeks: 2,
    totalHours: 3,
    priceNaira: 0,
    instalmentsAvailable: false,
    certificate: true,
    rating: 4.7,
    reviewCount: 1890,
    instructor: {
      name: 'Chukwuemeka Agu',
      title: 'Financial educator',
      bio: 'Emeka helps students and young workers build savings habits that survive inflation.',
    },
    objectives: ['Track a month of spending', 'Build a 50/30/20 budget', 'Start an emergency fund'],
    modules: [
      mod(1, 'Know where your money goes', [
        ['Track it for 7 days', 6, 'video'],
        ['Needs, wants and savings', 7, 'reading'],
      ]),
      mod(2, 'Make a plan that lasts', [
        ['Your first budget', 9, 'video'],
        ['Final check: budget it', 5, 'quiz'],
      ]),
    ],
    reviews: reviews(
      ['Precious E.', 5, '2026-10-03', 'I saved ₦30,000 in two months. Small steps really work.'],
      ['Ibrahim T.', 5, '2026-09-15', 'Simple and honest about inflation.'],
      ['Esther J.', 4, '2026-08-21', 'Great for students on an allowance.'],
    ),
    availableLanguages: ['en', 'ha', 'yo'],
    popularThisWeek: false,
    publishedAt: '2026-01-20',
    tags: ['budget', 'money', 'saving', 'finance', 'personal'],
  },
  {
    id: 'investing-beginners',
    title: 'Investing for Beginners in Nigeria',
    summary: 'Understand treasury bills, stocks and mutual funds before you risk a naira.',
    category: 'finance',
    level: 'intermediate',
    durationWeeks: 6,
    totalHours: 12,
    priceNaira: 20000,
    instalmentsAvailable: true,
    certificate: true,
    rating: 4.6,
    reviewCount: 720,
    instructor: {
      name: 'Bisi Adeyemi',
      title: 'Chartered financial analyst',
      bio: 'Bisi managed pension funds for twelve years and now teaches everyday investors.',
    },
    objectives: ['Compare savings, T-bills and stocks', 'Spot investment scams', 'Build a starter portfolio plan'],
    modules: [
      mod(1, 'Before you invest', [
        ['Inflation and your money', 9, 'video'],
        ['Spot a scam in 30 seconds', 8, 'reading'],
      ]),
      mod(2, 'Safe starting points', [
        ['Treasury bills explained', 11, 'video'],
        ['Mutual funds and money markets', 10, 'reading'],
      ]),
      mod(3, 'The stock market', [
        ['How the NGX works', 12, 'video'],
        ['Quick check: risk and return', 6, 'quiz'],
      ]),
    ],
    reviews: reviews(
      ['Gbenga S.', 5, '2026-10-26', 'Finally understand T-bills. Clear and no hype.'],
      ['Nneka O.', 4, '2026-09-30', 'The scam lesson alone is worth the price.'],
      ['Haruna I.', 5, '2026-09-10', 'Paid in instalments and learned so much.'],
    ),
    availableLanguages: ['en'],
    popularThisWeek: true,
    publishedAt: '2026-09-28',
    tags: ['investing', 'stocks', 'treasury bills', 'money', 'finance', 'savings'],
  },
  {
    id: 'cyber-safety',
    title: 'Stay Safe Online: Scams and Passwords',
    summary: 'Protect your phone, bank app and social accounts from common scams.',
    category: 'tech-data',
    level: 'beginner',
    durationWeeks: 1,
    totalHours: 1,
    priceNaira: 0,
    instalmentsAvailable: false,
    certificate: false,
    rating: 4.5,
    reviewCount: 1340,
    instructor: {
      name: 'Ibrahim Musa',
      title: 'Security analyst',
      bio: 'Ibrahim investigates mobile-money fraud and teaches people how to avoid it.',
    },
    objectives: ['Spot phishing messages', 'Set strong passwords and 2-step login', 'Know what to do if you are scammed'],
    modules: [
      mod(1, 'Safe in one hour', [
        ['The 5 most common scams', 8, 'video'],
        ['Passwords and 2-step login', 7, 'reading'],
        ['Quick check: scam or real?', 5, 'quiz'],
      ]),
    ],
    reviews: reviews(
      ['Mercy D.', 5, '2026-10-22', 'Showed it to my mum. She now ignores the fake bank texts.'],
      ['Ahmed Y.', 4, '2026-09-17', 'Short, free and useful for everyone.'],
      ['Ola P.', 4, '2026-08-25', 'Turned on 2-step login everywhere after this.'],
    ),
    availableLanguages: ['en'],
    popularThisWeek: false,
    publishedAt: '2026-11-18',
    tags: ['security', 'scams', 'passwords', 'safety', 'phishing', 'cyber'],
  },
  // ─── Engineering ──────────────────────────────────────────────
  {
    id: 'arduino-foundations',
    title: 'Arduino from Zero: Electronics You Can Build',
    summary: 'Wire, code and build real circuits: LEDs, buttons, sensors, motors and a smart plant project. Works offline with a built-in simulator.',
    category: 'engineering',
    level: 'beginner',
    durationWeeks: 6,
    totalHours: 9,
    priceNaira: 0,
    instalmentsAvailable: false,
    certificate: true,
    rating: 4.9,
    reviewCount: 0,
    instructor: {
      name: 'Lumen Engineering Team',
      title: 'Electronics and embedded systems',
      bio: 'Written for students who have never touched a breadboard. Every sketch runs in the offline simulator before you buy a single part.',
    },
    objectives: [
      'Explain what a microcontroller is and find your way around an Arduino Uno',
      'Wire LEDs, buttons, knobs and sensors safely on a breadboard',
      'Write sketches with variables, conditions, loops and functions',
      'Read analog sensors and control brightness, sound and motors',
      'Build and troubleshoot a complete smart plant monitor',
    ],
    modules: [
      mod(1, 'Meet Arduino', [
        ['Meet the board', 10, 'reading', { sizeMb: 0.2 }],
        ['The IDE and your first sketch', 15, 'reading', { sizeMb: 0.2 }],
      ]),
      mod(2, 'Digital output', [
        ['Blink an external LED', 15, 'reading', { sizeMb: 0.2 }],
        ['Build a traffic light', 20, 'reading', { sizeMb: 0.2 }],
        ['Quick check: outputs', 5, 'quiz', { sizeMb: 0.1 }],
      ]),
      mod(3, 'Inputs', [
        ['Push a button', 15, 'reading', { sizeMb: 0.2 }],
        ['Turn a knob: analog input', 15, 'reading', { sizeMb: 0.2 }],
        ['Sense light: automatic lighting', 20, 'reading', { sizeMb: 0.2 }],
        ['Quick check: inputs', 5, 'quiz', { sizeMb: 0.1 }],
      ]),
      mod(4, 'Analog output and sound', [
        ['Fade an LED with PWM', 15, 'reading', { sizeMb: 0.2 }],
        ['Mix colours with an RGB LED', 15, 'reading', { sizeMb: 0.2 }],
        ['Make a sound: mini piano', 20, 'reading', { sizeMb: 0.2 }],
      ]),
      mod(5, 'Sensors and modules', [
        ['Sense heat: temperature monitor', 20, 'reading', { sizeMb: 0.2 }],
        ['Measure distance with ultrasound', 20, 'reading', { sizeMb: 0.2 }],
        ['Sweep a servo', 15, 'reading', { sizeMb: 0.2 }],
        ['Show it on an LCD', 20, 'reading', { sizeMb: 0.2 }],
      ]),
      mod(6, 'Build a project', [
        ['Code toolbox: variables, loops, functions', 20, 'reading', { sizeMb: 0.2 }],
        ['Project: smart plant monitor', 45, 'reading', { sizeMb: 0.2 }],
        ['Final check', 10, 'quiz', { sizeMb: 0.1 }],
      ]),
    ],
    reviews: [],
    availableLanguages: ['en'],
    popularThisWeek: true,
    publishedAt: '2026-12-01',
    tags: ['arduino', 'electronics', 'engineering', 'circuits', 'microcontroller', 'embedded', 'iot', 'sensors', 'robotics', 'c++', 'hardware'],
  },
];

// The offline catalogue must show the same real media availability as the server.
for (const course of COURSES) {
  for (const module of course.modules) {
    for (const lesson of module.lessons) {
      if (lesson.type !== 'video') continue;
      const media = LESSON_MEDIA[`${course.id}:${module.id}/${lesson.id}`];
      lesson.mediaPending = !media;
      lesson.sizeMb = media?.sizeMb ?? 0.1;
      if (media) lesson.minutes = Math.ceil(media.durationSeconds / 60);
      // No separate audio file is hosted: never promise an audio-only download.
      delete lesson.audioSizeMb;
    }
  }
}

const BY_ID = new Map(COURSES.map((c) => [c.id, c]));
let sourceCatalog = [...COURSES];
let catalogLanguage = 'en';

/** Rebuild from the source, never from a previously translated catalogue. */
export function setCatalogLanguage(language: string): void {
  catalogLanguage = language;
  COURSES.splice(0, COURSES.length, ...sourceCatalog.map(c => localizeCourse(c, language)));
  BY_ID.clear();
  for (const c of COURSES) BY_ID.set(c.id, c);
}

/**
 * The list above is the catalogue bundled with the app (it works on first launch with no
 * signal). The live catalogue from the server replaces it in place when it arrives, so every
 * screen that reads COURSES or getCourse sees the published version.
 */
export function replaceCatalog(next: Course[]): void {
  if (!next.length) return;
  sourceCatalog = [...next];
  setCatalogLanguage(catalogLanguage);
}

export function getCourse(id: string): Course | undefined {
  return BY_ID.get(id);
}

export function lessonCount(course: Course): number {
  return course.modules.reduce((n, m) => n + m.lessons.length, 0);
}

export function courseMinutes(course: Course): number {
  return course.modules.reduce((n, m) => n + m.lessons.reduce((k, l) => k + l.minutes, 0), 0);
}
