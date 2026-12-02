# Screen map

Reference files are in `design-handoff/screens/`. D = desktop 1440, M = mobile 390, T = tablet 768.

## Key flow

| Route | D | M | T |
|---|---|---|---|
| `/home` | Home | MobileHome | |
| `/explore` | Explore | MobileExplore | |
| `/courses/:courseId` (free course) | CourseDetails | MobileCourse | TabletCourse |
| `/enrol/:courseId` (confirm step, paid course) | EnrolConfirm | MobileEnrolConfirm | |
| `/enrol/:courseId/:step` (pay step) | EnrolPay | MobileEnrolPay | |
| `/enrol/:courseId/:step` (done step) | EnrolSuccess | MobileEnrolSuccess | |
| `/learning` (In progress tab) | Main | MobileLearning | TabletLearning |
| `/learning?tab=downloads` and new `/downloads` | Downloads | MobileDownloads | |
| `/learning/:courseId` | Progress | MobileProgress | |
| `/learn/:courseId/:moduleId/:lessonId` (video/reading) | Lesson | MobileLesson | TabletLesson |
| `/learn/...` (quiz, before checking) | Quiz | MobileQuiz | |
| `/learn/...` (quiz, after checking) | QuizResult | MobileQuizResult | |
| `/learning/:courseId/complete` | CourseComplete | MobileCourseComplete | |
| `/achievements` | Achievements | MobileAchievements | |
| `/certificates/:certId` | Certificate | MobileCertificate | |
| Ask Lumen open | Assistant | MobileAssistant | |

## Account and support

| Route | D | M |
|---|---|---|
| `/` (logged out) | Landing | MobileLanding |
| `/signup` (shows the email error) | Signup | MobileSignup |
| `/login` | Login | MobileLogin |
| `/onboarding` step 1 | OnboardingInterests | MobileOnboardingInterests |
| `/onboarding` step 2 | OnboardingGoal | MobileOnboardingGoal |
| `/profile`, `/settings` | Profile | MobileProfile |
| `/help` | Help | MobileHelp |

## States

| State | Reference |
|---|---|
| Explore: no results | StateNoResults (D) |
| Explore: filter bottom sheet open | MobileStateFilters (M) |
| Loading skeletons | StateHomeLoading (D), MobileStateLoading (M). Same pattern for Explore and Course details |
| Payment failed | StatePaymentFailed (D) |
| My learning: no courses yet | StateLearningEmpty (D) |
| Network error with retry | MobileStateNetworkError (M) |
| Page needs a connection (offline) | MobileStateOffline (M) |
| Offline with nothing downloaded | MobileStateNoDownloads (M) |
| Downloads while offline (normal) | Downloads (D), MobileDownloads (M) |
| No certificate yet | MobileStateNoCertificate (M) |
| Ask Lumen fallback + human handoff | MobileStateAIFallback (M) |
| Form error | Signup, MobileSignup |

For any state shown only on one size, build the other sizes with the same components and copy.

## Design system

`DesignSystem.dc.html` → `/styleguide`.
