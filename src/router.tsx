import { lazy } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { AppShell } from './components/layout/AppShell';
import { PublicLayout } from './components/layout/PublicLayout';
import { FocusLayout } from './components/layout/FocusLayout';
import { PublicOnly, RequireAuth, RequireOnboarding } from './components/layout/guards';
import { NotFound, RouteError } from './features/errors/pages';

// Every screen is its own lazy chunk, so the first load on 3G only downloads what it shows.
const pages = {
  LandingPage: () => import('./features/landing/LandingPage'),
  LoginPage: () => import('./features/auth/AuthPages').then((m) => ({ default: m.LoginPage })),
  SignupPage: () => import('./features/auth/AuthPages').then((m) => ({ default: m.SignupPage })),
  ForgotPasswordPage: () => import('./features/auth/AuthPages').then((m) => ({ default: m.ForgotPasswordPage })),
  ResetPasswordPage: () => import('./features/auth/AuthPages').then((m) => ({ default: m.ResetPasswordPage })),
  OnboardingPage: () => import('./features/onboarding/OnboardingPage'),
  HomePage: () => import('./features/home/HomePage'),
  ExplorePage: () => import('./features/explore/ExplorePage'),
  CourseDetailsPage: () => import('./features/course/CourseDetailsPage'),
  EnrolPage: () => import('./features/enrol/EnrolPage'),
  LessonPage: () => import('./features/learn/LessonPage'),
  CourseProgressPage: () => import('./features/learn/CourseProgressPage'),
  CourseCompletePage: () => import('./features/learn/CourseCompletePage'),
  DashboardPage: () => import('./features/learning/DashboardPage'),
  DownloadsPage: () => import('./features/learning/DownloadsPage'),
  ProfilePage: () => import('./features/profile/ProfilePage'),
  StyleguidePage: () => import('./features/styleguide/StyleguidePage'),
  AchievementsPage: () => import('./features/achievements/AchievementsPage'),
  CertificatePage: () => import('./features/achievements/CertificatePage'),
  HelpPage: () => import('./features/help/HelpPage'),
  VerifyPage: () => import('./features/achievements/VerifyPage'),
  LabsPage: () => import('./features/labs/LabsPages').then((m) => ({ default: m.LabsPage })),
  TeachBackPage: () => import('./features/labs/LabsPages').then((m) => ({ default: m.TeachBackPage })),
  PathsPage: () => import('./features/labs/LabsPages').then((m) => ({ default: m.PathsPage })),
  LearningProfilePage: () => import('./features/labs/LabsPages').then((m) => ({ default: m.LearningProfilePage })),
  StudyGroupsPage: () => import('./features/labs/LabsPages').then((m) => ({ default: m.StudyGroupsPage })),
  StudioPage: () => import('./features/studio/StudioPage'),
  WorldsPage: () => import('./features/worlds/WorldsPage'),
  AdminPage: () => import('./features/admin/AdminPage'),
};
const LandingPage = lazy(pages.LandingPage);
const LoginPage = lazy(pages.LoginPage);
const SignupPage = lazy(pages.SignupPage);
const ForgotPasswordPage = lazy(pages.ForgotPasswordPage);
const ResetPasswordPage = lazy(pages.ResetPasswordPage);
const OnboardingPage = lazy(pages.OnboardingPage);
const HomePage = lazy(pages.HomePage);
const ExplorePage = lazy(pages.ExplorePage);
const CourseDetailsPage = lazy(pages.CourseDetailsPage);
const EnrolPage = lazy(pages.EnrolPage);
const LessonPage = lazy(pages.LessonPage);
const CourseProgressPage = lazy(pages.CourseProgressPage);
const CourseCompletePage = lazy(pages.CourseCompletePage);
const DashboardPage = lazy(pages.DashboardPage);
const DownloadsPage = lazy(pages.DownloadsPage);
const ProfilePage = lazy(pages.ProfilePage);
const StyleguidePage = lazy(pages.StyleguidePage);
const AchievementsPage = lazy(pages.AchievementsPage);
const CertificatePage = lazy(pages.CertificatePage);
const HelpPage = lazy(pages.HelpPage);
const VerifyPage = lazy(pages.VerifyPage);
const LabsPage = lazy(pages.LabsPage);
const TeachBackPage = lazy(pages.TeachBackPage);
const PathsPage = lazy(pages.PathsPage);
const LearningProfilePage = lazy(pages.LearningProfilePage);
const StudyGroupsPage = lazy(pages.StudyGroupsPage);
const StudioPage = lazy(pages.StudioPage);
const WorldsPage = lazy(pages.WorldsPage);
const AdminPage = lazy(pages.AdminPage);

/** URL → page chunk, so main.tsx can start downloading it in parallel with the app bundle. */
function pageFor(path: string): keyof typeof pages | undefined {
  const [first = '', second, third] = path.split('/').filter(Boolean);
  if (first === '') return 'LandingPage';
  if (first === 'learning') return third === 'complete' ? 'CourseCompletePage' : second ? 'CourseProgressPage' : 'DashboardPage';
  const byFirst: Record<string, keyof typeof pages> = {
    login: 'LoginPage',
    signup: 'SignupPage',
    'forgot-password': 'ForgotPasswordPage',
    'reset-password': 'ResetPasswordPage',
    onboarding: 'OnboardingPage',
    home: 'HomePage',
    explore: 'ExplorePage',
    courses: 'CourseDetailsPage',
    enrol: 'EnrolPage',
    learn: 'LessonPage',
    achievements: 'AchievementsPage',
    certificates: 'CertificatePage',
    downloads: 'DownloadsPage',
    profile: 'ProfilePage',
    settings: 'ProfilePage',
    help: 'HelpPage',
    verify: 'VerifyPage',
    styleguide: 'StyleguidePage',
    labs: 'LabsPage',
    'teach-back': 'TeachBackPage',
    paths: 'PathsPage',
    'learning-profile': 'LearningProfilePage',
    'study-groups': 'StudyGroupsPage',
    studio: 'StudioPage',
    worlds: 'WorldsPage',
    admin: 'AdminPage',
  };
  return byFirst[first];
}

export function preloadRoute(pathname: string) {
  const page = pageFor(pathname);
  if (page) void pages[page]().catch(() => undefined);
}

export const router = createBrowserRouter([
  {
    // Signed-out world: landing, auth, onboarding. No app navigation.
    element: <PublicLayout />,
    errorElement: <RouteError />,
    children: [
      {
        element: <PublicOnly />,
        children: [
          { index: true, element: <LandingPage />, handle: { title: 'landing' } },
          { path: 'login', element: <LoginPage />, handle: { title: 'login' } },
          { path: 'signup', element: <SignupPage />, handle: { title: 'signup' } },
          { path: 'forgot-password', element: <ForgotPasswordPage />, handle: { title: 'login' } },
        ],
      },
      // Public: anyone with the link can check a certificate.
      { path: 'verify/:certId', element: <VerifyPage />, handle: { title: 'certificate' } },
      // Reachable signed in or out: the emailed link signs the learner in.
      { path: 'reset-password', element: <ResetPasswordPage />, handle: { title: 'login' } },
      {
        element: <RequireOnboarding />,
        children: [
          { path: 'onboarding', element: <OnboardingPage />, handle: { title: 'onboarding' } },
          { path: 'onboarding/:stepId', element: <OnboardingPage />, handle: { title: 'onboarding' } },
        ],
      },
    ],
  },
  {
    // Focus mode: enrolment, lessons and celebrations. No app navigation, one task.
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [
      {
        element: <FocusLayout />,
        children: [
          { path: 'enrol/:courseId', element: <EnrolPage />, handle: { title: 'enrol' } },
          { path: 'enrol/:courseId/:step', element: <EnrolPage />, handle: { title: 'enrol' } },
          { path: 'learn/:courseId/:moduleId/:lessonId', element: <LessonPage />, handle: { title: 'lesson' } },
          { path: 'learning/:courseId/complete', element: <CourseCompletePage />, handle: { title: 'complete' } },
        ],
      },
    ],
  },
  {
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      // The design system stays public so it can be shared with judges directly.
      { path: 'styleguide', element: <StyleguidePage />, handle: { title: 'styleguide' } },
      {
        element: <RequireAuth />,
        children: [
          { path: 'home', element: <HomePage />, handle: { title: 'home' } },
          { path: 'explore', element: <ExplorePage />, handle: { title: 'explore' } },
          { path: 'courses/:courseId', element: <CourseDetailsPage />, handle: { title: 'course' } },
          { path: 'learning', element: <DashboardPage />, handle: { title: 'learning' } },
          { path: 'learning/:courseId', element: <CourseProgressPage />, handle: { title: 'progress' } },
          { path: 'downloads', element: <DownloadsPage />, handle: { title: 'downloads' } },
          { path: 'achievements', element: <AchievementsPage />, handle: { title: 'achievements' } },
          { path: 'certificates/:certId', element: <CertificatePage />, handle: { title: 'certificate' } },
          { path: 'profile', element: <ProfilePage />, handle: { title: 'profile' } },
          { path: 'settings', element: <ProfilePage />, handle: { title: 'profile' } },
          { path: 'help', element: <HelpPage />, handle: { title: 'help' } },
          { path: 'labs', element: <LabsPage />, handle: { title: 'labs' } },
          { path: 'studio', element: <StudioPage />, handle: { title: 'studio' } },
          { path: 'worlds', element: <WorldsPage />, handle: { title: 'worlds' } },
          { path: 'teach-back', element: <TeachBackPage />, handle: { title: 'teach' } },
          { path: 'paths', element: <PathsPage />, handle: { title: 'paths' } },
          { path: 'learning-profile', element: <LearningProfilePage />, handle: { title: 'memory' } },
          { path: 'study-groups', element: <StudyGroupsPage />, handle: { title: 'groups' } },
          { path: 'admin', element: <AdminPage />, handle: { title: 'admin' } },
          { path: 'courses', element: <Navigate to="/explore" replace /> },
        ],
      },
      { path: '*', element: <NotFound />, handle: { title: 'notFound' } },
    ],
  },
]);
