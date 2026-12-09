/**
 * How Lumen itself works, for "how do I…" questions in the assistant. Every entry describes what the app
 * does today (checked against the screens), including what it can't do yet, so the model never invents a
 * setting or a button. Keep it short: it goes into the prompt as facts. Update it when a screen changes.
 */
export interface GuideEntry {
  /** Short topic name the model matches the question against. */
  topic: string;
  /** The facts, in plain words. */
  answer: string;
  /** The page that does it, when there is one (only paths from APP_PAGES). */
  path?: AppPage;
}

/** Pages the assistant may link to. The client renders a button for these and nothing else. */
export const APP_PAGES = [
  '/settings',
  '/profile',
  '/downloads',
  '/achievements',
  '/learning',
  '/explore',
  '/help',
  '/studio',
  '/labs',
  '/paths',
  '/teach-back',
  '/learning-profile',
] as const;
export type AppPage = (typeof APP_PAGES)[number];

/** `email`: whether this site can send email (password reset links depend on it). */
export const appGuide = ({ email }: { email: boolean }): GuideEntry[] => [
  {
    topic: 'profile picture, photo, avatar',
    answer:
      "Lumen doesn't support profile pictures yet. Your avatar shows the initials of your name, on your profile and in the menu. There is no upload button, so there's nothing to change for now.",
    path: '/profile',
  },
  {
    topic: 'change name or email',
    answer: "Your name and email are shown on Profile and settings, but they can't be edited in the app yet.",
    path: '/profile',
  },
  {
    topic: 'password, forgot password, reset password',
    answer: email
      ? 'There is no change-password form inside the app. To set a new password, log out, then tap "Forgot password?" on the log-in page and enter your email. Lumen emails a reset link that works for 30 minutes.'
      : 'There is no change-password form inside the app, and this Lumen site cannot send password reset emails yet, so "Forgot password?" on the log-in page will not deliver a link. Keep using your current password for now.',
  },
  { topic: 'log out, sign out', answer: 'Open Profile and settings (your name in the menu, or More on a phone) and tap "Log out".', path: '/profile' },
  {
    topic: 'language, Hausa, Yoruba, Igbo',
    answer:
      'Tap the globe or language button at the top of the screen and pick English, Hausa, Yoruba or Igbo. Screens that are not translated yet stay in English. The AI assistant replies in the language you pick.',
  },
  {
    topic: 'lite mode, save data',
    answer:
      'Tap "Lite mode" (the feather button at the top of the screen). It stops videos loading by themselves, downloads audio instead of video where a lesson has it, hides decoration and animations, and shows how many MB you saved. Tap it again to turn it off.',
  },
  {
    topic: 'download lessons, offline',
    answer:
      'Open a lesson and tap "Download for offline". Downloaded lessons work without internet and are listed on the Downloads page, where you can open or remove them. AI features (this assistant, the AI tutor, handwriting reading) need internet.',
    path: '/downloads',
  },
  {
    topic: 'wi-fi only downloads, mobile data',
    answer: 'In Profile and settings, under "Data and downloads", turn on "Download on Wi-Fi only". Downloads then wait until you are on Wi-Fi.',
    path: '/settings',
  },
  { topic: 'weekly goal, study time', answer: 'In Profile and settings, under "Learning", choose your weekly goal (or "No goal").', path: '/settings' },
  {
    topic: 'notifications, reminders',
    answer:
      'Profile and settings has switches for deadline reminders, weekly goal check-ins and new courses. Lumen saves your choice, but it does not send these notifications yet.',
    path: '/settings',
  },
  {
    topic: 'reduce motion, animations, accessibility',
    answer: 'In Profile and settings, under "Accessibility", turn on "Reduce motion" to stop all animation.',
    path: '/settings',
  },
  {
    topic: 'certificate',
    answer: 'Finish every lesson in a course that offers a certificate and it appears on the Achievements page. From there you can open it, download it and share it.',
    path: '/achievements',
  },
  {
    topic: 'enrol, pay, instalments',
    answer:
      'Open a course and tap Enrol. Free courses start right away. Paid courses go to payment, and some allow paying in 3 instalments. On a paid course you can preview the first lesson free; the other lessons show a padlock until you enrol.',
    path: '/explore',
  },
  { topic: 'my courses, progress', answer: 'My learning shows the courses you are taking, how far you are, and what to do next.', path: '/learning' },
  {
    topic: 'handwriting, maths working, studio',
    answer: 'The Studio lets you type or handwrite maths working step by step; Lumen checks each line and points to the first mistake.',
    path: '/studio',
  },
  { topic: 'practice labs, arduino, simulations', answer: 'Practice labs has hands-on simulations, including an Arduino bench where you wire parts and run code.', path: '/labs' },
  { topic: 'learning path, study plan', answer: 'Learning paths turns a goal (for example "become a data analyst") into an ordered list of real Lumen courses.', path: '/paths' },
  {
    topic: 'teach back, explain to learn',
    answer: 'Teach-back: you explain a concept to an AI "student", which asks questions and shows what you got right and what is missing.',
    path: '/teach-back',
  },
  {
    topic: 'what the AI remembers about me, privacy',
    answer:
      'Learning profile shows what Lumen has noted about how you learn (for example topics you mix up). You can review it there. Your notes and chats are private to your account.',
    path: '/learning-profile',
  },
];
