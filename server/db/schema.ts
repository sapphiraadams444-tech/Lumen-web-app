import { sql } from 'drizzle-orm';
import {
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/**
 * Lumen relational schema. Conventions:
 * - Every table has created_at; mutable tables also have updated_at.
 * - User-owned rows carry user_id with ON DELETE CASCADE, and every query that reads
 *   them filters by the session's user id (see server/services). Nothing is trusted
 *   from the client about ownership.
 * - Money is stored in kobo (integer) to avoid floating point; currency is NGN.
 */

const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' });

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const roleEnum = pgEnum('user_role', ['learner', 'admin']);
export const levelEnum = pgEnum('course_level', ['beginner', 'intermediate', 'advanced']);
export const lessonTypeEnum = pgEnum('lesson_type', ['video', 'reading', 'quiz', 'practice']);
export const courseStatusEnum = pgEnum('course_status', ['draft', 'published', 'archived']);
export const paymentMethodEnum = pgEnum('payment_method', ['free', 'card', 'transfer', 'instalments']);
export const paymentStatusEnum = pgEnum('payment_status', ['pending', 'succeeded', 'failed', 'refunded']);
export const enrollmentStatusEnum = pgEnum('enrollment_status', ['pending_payment', 'active', 'completed', 'cancelled']);

// ─── Identity ────────────────────────────────────────────────────────────────

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Always stored lower-cased and trimmed. */
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: roleEnum('role').notNull().default('learner'),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    disabledAt: timestamp('disabled_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex('users_email_uq').on(t.email)],
);

/** Only what the product needs: a first name, interests and preferences. No birth date, phone or address. */
export const profiles = pgTable('profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  displayName: text('display_name').notNull(),
  interests: text('interests').array().notNull().default(sql`'{}'::text[]`),
  weeklyGoalHours: integer('weekly_goal_hours'),
  onboarded: boolean('onboarded').notNull().default(false),
  language: text('language').notNull().default('en'),
  /** AI may use learning history for personalisation (privacy control, on by default, user can turn off). */
  aiPersonalisation: boolean('ai_personalisation').notNull().default(true),
  /** Version for last-writer-wins on profile fields synced from offline devices. */
  prefsUpdatedAt: timestamp('prefs_updated_at', { withTimezone: true }).notNull().defaultNow(),
  ...timestamps,
});

export const sessions = pgTable(
  'sessions',
  {
    /** SHA-256 of the cookie token: a database leak does not leak usable sessions. */
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

export const passwordResets = pgTable(
  'password_resets',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('password_resets_user_idx').on(t.userId)],
);

/** Fixed-window rate limiting shared across serverless instances. */
export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(),
  windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
  count: integer('count').notNull().default(0),
});

// ─── Catalogue ───────────────────────────────────────────────────────────────

export const courseCategories = pgTable('course_categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  position: integer('position').notNull().default(0),
  ...timestamps,
});

export const instructors = pgTable('instructors', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  title: text('title').notNull(),
  bio: text('bio').notNull(),
  ...timestamps,
});

export const courses = pgTable(
  'courses',
  {
    /** URL slug, e.g. "python-basics". */
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    summary: text('summary').notNull(),
    categoryId: text('category_id')
      .notNull()
      .references(() => courseCategories.id),
    level: levelEnum('level').notNull(),
    durationWeeks: integer('duration_weeks').notNull(),
    totalHours: real('total_hours').notNull(),
    priceKobo: integer('price_kobo').notNull().default(0),
    instalmentsAvailable: boolean('instalments_available').notNull().default(false),
    /** Certificate rule: issued when every lesson is complete (and, if set, average quiz score ≥ this). */
    certificateAvailable: boolean('certificate_available').notNull().default(true),
    certificateMinQuizPercent: integer('certificate_min_quiz_percent'),
    rating: real('rating').notNull().default(0),
    reviewCount: integer('review_count').notNull().default(0),
    instructorId: uuid('instructor_id').references(() => instructors.id),
    objectives: text('objectives').array().notNull().default(sql`'{}'::text[]`),
    availableLanguages: text('available_languages').array().notNull().default(sql`'{en}'::text[]`),
    tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
    popularThisWeek: boolean('popular_this_week').notNull().default(false),
    status: courseStatusEnum('status').notNull().default('draft'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index('courses_category_idx').on(t.categoryId),
    index('courses_status_idx').on(t.status),
  ],
);

export const courseModules = pgTable(
  'course_modules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    /** Stable key inside the course, e.g. "m1". */
    key: text('key').notNull(),
    week: integer('week').notNull(),
    title: text('title').notNull(),
    position: integer('position').notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex('course_modules_course_key_uq').on(t.courseId, t.key)],
);

export const lessons = pgTable(
  'lessons',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    moduleId: uuid('module_id')
      .notNull()
      .references(() => courseModules.id, { onDelete: 'cascade' }),
    /** Course-wide key used by the client and in URLs: "m1/w1l1". */
    key: text('key').notNull(),
    title: text('title').notNull(),
    minutes: integer('minutes').notNull(),
    type: lessonTypeEnum('type').notNull(),
    sizeMb: real('size_mb').notNull().default(0),
    audioSizeMb: real('audio_size_mb'),
    position: integer('position').notNull(),
    /** Structured lesson body (blocks), quiz and transcript. See src/data/lessonPackage.ts. */
    content: jsonb('content').notNull().default({}),
    /** Hosted media (R2) when available. */
    mediaUrl: text('media_url'),
    worksOffline: boolean('works_offline').notNull().default(true),
    requiresHardware: boolean('requires_hardware').notNull().default(false),
    contentVersion: integer('content_version').notNull().default(1),
    search: tsvector('search').generatedAlwaysAs(sql`to_tsvector('english'::regconfig, coalesce(title,'') || ' ' || coalesce(content::text,''))`),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('lessons_course_key_uq').on(t.courseId, t.key),
    index('lessons_module_idx').on(t.moduleId),
    index('lessons_search_idx').using('gin', t.search),
  ],
);

export const lessonResources = pgTable(
  'lesson_resources',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(), // 'pdf' | 'code' | 'image' | 'audio' | 'video'
    title: text('title').notNull(),
    url: text('url').notNull(),
    sizeBytes: integer('size_bytes'),
    ...timestamps,
  },
  (t) => [index('lesson_resources_lesson_idx').on(t.lessonId)],
);

export const courseReviews = pgTable(
  'course_reviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    authorName: text('author_name').notNull(),
    rating: integer('rating').notNull(),
    body: text('body').notNull(),
    ...timestamps,
  },
  (t) => [index('course_reviews_course_idx').on(t.courseId, t.createdAt), uniqueIndex('course_reviews_user_uq').on(t.courseId, t.userId)],
);

// ─── Learning ────────────────────────────────────────────────────────────────

export const enrollments = pgTable(
  'enrollments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id),
    status: enrollmentStatusEnum('status').notNull().default('active'),
    paidWith: paymentMethodEnum('paid_with').notNull(),
    enrolledAt: timestamp('enrolled_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    lastLessonKey: text('last_lesson_key'),
    lastStudiedAt: timestamp('last_studied_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex('enrollments_user_course_uq').on(t.userId, t.courseId), index('enrollments_course_idx').on(t.courseId)],
);

export const lessonProgress = pgTable(
  'lesson_progress',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    /** Best quiz score for quiz lessons (0–100). */
    bestScore: integer('best_score'),
    attempts: integer('attempts').notNull().default(0),
    secondsSpent: integer('seconds_spent').notNull().default(0),
    ...timestamps,
  },
  (t) => [uniqueIndex('lesson_progress_user_lesson_uq').on(t.userId, t.lessonId), index('lesson_progress_user_course_idx').on(t.userId, t.courseId)],
);

/** One row per learning day per course: drives streaks, weekly goals and the activity chart. */
export const studySessions = pgTable(
  'study_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    courseId: text('course_id').references(() => courses.id),
    lessonId: uuid('lesson_id').references(() => lessons.id, { onDelete: 'set null' }),
    /** The learner's local calendar day (YYYY-MM-DD), so streaks follow their clock, not UTC. */
    localDay: date('local_day').notNull(),
    minutes: integer('minutes').notNull().default(0),
    source: text('source').notNull().default('lesson'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('study_sessions_user_day_idx').on(t.userId, t.localDay)],
);

export const deadlines = pgTable(
  'deadlines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex('deadlines_user_lesson_uq').on(t.userId, t.lessonId)],
);

/** Counters that are not derivable from other rows. */
export const learnerStats = pgTable('learner_stats', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  dataSavedMb: real('data_saved_mb').notNull().default(0),
  perfectQuizzes: integer('perfect_quizzes').notNull().default(0),
  nightOwl: boolean('night_owl').notNull().default(false),
  lastDevice: text('last_device').notNull().default('phone'),
  ...timestamps,
});

export const notes = pgTable(
  'notes',
  {
    /** Generated on the device so a note created offline keeps its id after sync. */
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    courseId: text('course_id').references(() => courses.id),
    lessonKey: text('lesson_key'),
    body: text('body').notNull(),
    /** Device time of the last edit: last-writer-wins, conflicting edits are kept as a copy. */
    clientUpdatedAt: timestamp('client_updated_at', { withTimezone: true }).notNull(),
    version: integer('version').notNull().default(1),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index('notes_user_idx').on(t.userId, t.courseId)],
);

// ─── Assessment ──────────────────────────────────────────────────────────────

export const assignments = pgTable(
  'assignments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    lessonId: uuid('lesson_id').references(() => lessons.id, { onDelete: 'cascade' }),
    /** 'quiz' | 'math_steps' | 'code' | 'world' */
    kind: text('kind').notNull(),
    /** Stable key, e.g. "calc-derivative-1", so exercises can be referenced from content. */
    key: text('key').notNull(),
    title: text('title').notNull(),
    prompt: text('prompt').notNull(),
    /** Machine-checkable spec (expected answer, variables, tolerances). Never sent raw to AI. */
    spec: jsonb('spec').notNull().default({}),
    skills: text('skills').array().notNull().default(sql`'{}'::text[]`),
    ...timestamps,
  },
  (t) => [uniqueIndex('assignments_key_uq').on(t.key)],
);

export const submissions = pgTable(
  'submissions',
  {
    /** Client-generated: re-sending the same submission after a dropped connection is a no-op. */
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    assignmentId: uuid('assignment_id').references(() => assignments.id, { onDelete: 'cascade' }),
    lessonId: uuid('lesson_id').references(() => lessons.id, { onDelete: 'cascade' }),
    payload: jsonb('payload').notNull(),
    score: real('score'),
    passed: boolean('passed'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('submissions_user_idx').on(t.userId, t.submittedAt)],
);

export const submissionFeedback = pgTable(
  'submission_feedback',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    submissionId: uuid('submission_id')
      .notNull()
      .references(() => submissions.id, { onDelete: 'cascade' }),
    /** 'deterministic' (math.js / answer key) or 'ai' (explanation only). */
    source: text('source').notNull(),
    body: jsonb('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('submission_feedback_sub_idx').on(t.submissionId)],
);

// ─── Learning memory ─────────────────────────────────────────────────────────

/** Structured mastery per skill (0–1), updated from evidence, not from chat transcripts. */
export const masteryRecords = pgTable(
  'mastery_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    skill: text('skill').notNull(),
    mastery: real('mastery').notNull().default(0),
    evidenceCount: integer('evidence_count').notNull().default(0),
    lastEvidenceAt: timestamp('last_evidence_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex('mastery_user_skill_uq').on(t.userId, t.skill)],
);

/** Repeated patterns (misconceptions, strengths, preferences) the tutor can act on. */
export const learningObservations = pgTable(
  'learning_observations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    skill: text('skill').notNull(),
    kind: text('kind').notNull(), // 'misconception' | 'strength' | 'preference' | 'revision'
    code: text('code').notNull(), // machine code, e.g. 'sign_error', 'power_rule_exponent'
    detail: text('detail').notNull(),
    occurrences: integer('occurrences').notNull().default(1),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [uniqueIndex('observations_user_code_uq').on(t.userId, t.skill, t.code)],
);

export const learningPaths = pgTable(
  'learning_paths',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    goal: text('goal').notNull(),
    summary: text('summary').notNull(),
    /** 'ai' when a model organised it, 'rules' for the offline/deterministic planner. */
    source: text('source').notNull(),
    status: text('status').notNull().default('active'),
    ...timestamps,
  },
  (t) => [index('learning_paths_user_idx').on(t.userId)],
);

export const learningPathItems = pgTable(
  'learning_path_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    pathId: uuid('path_id')
      .notNull()
      .references(() => learningPaths.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    /** Set for real platform courses; null for clearly-labelled AI supplementary material. */
    courseId: text('course_id').references(() => courses.id),
    kind: text('kind').notNull(), // 'course' | 'supplement' | 'exercise'
    title: text('title').notNull(),
    reason: text('reason').notNull(),
    ...timestamps,
  },
  (t) => [index('learning_path_items_path_idx').on(t.pathId, t.position)],
);

// ─── AI ──────────────────────────────────────────────────────────────────────

export const tutorConversations = pgTable(
  'tutor_conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** 'assistant' | 'tutor' | 'teach_back' | 'studio' | 'world' */
    mode: text('mode').notNull(),
    courseId: text('course_id').references(() => courses.id),
    lessonKey: text('lesson_key'),
    title: text('title'),
    ...timestamps,
  },
  (t) => [index('tutor_conversations_user_idx').on(t.userId, t.updatedAt)],
);

export const tutorMessages = pgTable(
  'tutor_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => tutorConversations.id, { onDelete: 'cascade' }),
    role: text('role').notNull(), // 'user' | 'assistant'
    content: text('content').notNull(),
    cards: jsonb('cards'),
    provider: text('provider'),
    model: text('model'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('tutor_messages_conv_idx').on(t.conversationId, t.createdAt)],
);

export const aiUsage = pgTable(
  'ai_usage',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    feature: text('feature').notNull(),
    provider: text('provider').notNull(),
    model: text('model').notNull(),
    promptVersion: text('prompt_version').notNull(),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    /** Estimated cost in micro-dollars (1e-6 USD). */
    costMicros: integer('cost_micros').notNull().default(0),
    latencyMs: integer('latency_ms').notNull().default(0),
    status: text('status').notNull(), // 'ok' | 'error' | 'timeout' | 'rate_limited'
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('ai_usage_user_time_idx').on(t.userId, t.createdAt), index('ai_usage_time_idx').on(t.createdAt)],
);

// ─── Certificates & achievements ─────────────────────────────────────────────

export const certificates = pgTable(
  'certificates',
  {
    /** Public, unguessable verification id, e.g. LMN-2026-7K3QX9. */
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id),
    /** Name printed on the certificate at issue time. */
    recipientName: text('recipient_name').notNull(),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [uniqueIndex('certificates_user_course_uq').on(t.userId, t.courseId)],
);

export const achievements = pgTable('achievements', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  criteria: jsonb('criteria').notNull().default({}),
  ...timestamps,
});

export const userAchievements = pgTable(
  'user_achievements',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    achievementId: text('achievement_id')
      .notNull()
      .references(() => achievements.id, { onDelete: 'cascade' }),
    earnedAt: timestamp('earned_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.achievementId] })],
);

// ─── Worlds & simulations ────────────────────────────────────────────────────

export const learningWorlds = pgTable('learning_worlds', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  subject: text('subject').notNull(),
  summary: text('summary').notNull(),
  /** 'live' | 'coming_soon' */
  status: text('status').notNull().default('coming_soon'),
  /** Scenario definition: stages, constraints, checks. */
  spec: jsonb('spec').notNull().default({}),
  ...timestamps,
});

export const simulationSessions = pgTable(
  'simulation_sessions',
  {
    /** Client-generated so offline sessions keep their id. */
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** 'studio' | 'world' | 'arduino' */
    kind: text('kind').notNull(),
    worldId: text('world_id').references(() => learningWorlds.id),
    refKey: text('ref_key'),
    state: jsonb('state').notNull().default({}),
    status: text('status').notNull().default('in_progress'),
    clientUpdatedAt: timestamp('client_updated_at', { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [index('simulation_sessions_user_idx').on(t.userId, t.kind)],
);

// ─── Payments ────────────────────────────────────────────────────────────────

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    plan: text('plan').notNull(),
    status: text('status').notNull(),
    currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index('subscriptions_user_idx').on(t.userId)],
);

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id),
    enrollmentId: uuid('enrollment_id').references(() => enrollments.id, { onDelete: 'set null' }),
    amountKobo: integer('amount_kobo').notNull(),
    currency: text('currency').notNull().default('NGN'),
    method: paymentMethodEnum('method').notNull(),
    /** 1-based instalment number and plan size; 1/1 for a full payment. */
    instalmentNumber: integer('instalment_number').notNull().default(1),
    instalmentsTotal: integer('instalments_total').notNull().default(1),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull().defaultNow(),
    /** 'test' (development only) or a real provider id once configured. */
    provider: text('provider').notNull(),
    providerRef: text('provider_ref'),
    status: paymentStatusEnum('status').notNull().default('pending'),
    /** Client idempotency key: retrying "Pay" never charges twice. */
    idempotencyKey: text('idempotency_key').notNull(),
    ...timestamps,
  },
  (t) => [
    index('payments_user_idx').on(t.userId),
    uniqueIndex('payments_idem_uq').on(t.userId, t.idempotencyKey, t.instalmentNumber),
    uniqueIndex('payments_provider_ref_uq').on(t.provider, t.providerRef),
  ],
);

// ─── Offline sync ────────────────────────────────────────────────────────────

/** Ledger of applied client operations: the idempotency guarantee for the sync queue. */
export const offlineSyncRecords = pgTable(
  'offline_sync_records',
  {
    opId: uuid('op_id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    clientCreatedAt: timestamp('client_created_at', { withTimezone: true }).notNull(),
    /** 'applied' | 'rejected' | 'conflict' */
    outcome: text('outcome').notNull(),
    detail: jsonb('detail'),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('offline_sync_user_idx').on(t.userId, t.receivedAt)],
);
