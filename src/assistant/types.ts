import type { CategoryId, Level } from '../data/types';
import type { LearnerState } from '../data/seed';

/**
 * Reply text is a locale KEY + params, never a sentence. Params can themselves be
 * keys (translated at render) or lists (joined with the locale's own "and").
 * A future LLM service can return plain `text` instead; the UI renders either.
 */
export type TextParam = string | number | { key: string; params?: Record<string, string | number> } | TextParam[];
export interface LocalizedText {
  key: string;
  params?: Record<string, TextParam>;
}

/** Rich, tappable content inside a reply ("AI that acts, not just chats"). */
export type AssistantCard =
  | { type: 'courses'; courseIds: string[] }
  | { type: 'fee'; courseId: string }
  | { type: 'progress'; courseIds: string[] }
  | { type: 'next'; courseId: string; lessonKey: string }
  | { type: 'enrolConfirm'; courseId: string }
  | { type: 'enrolled'; courseId: string }
  /** A Lumen page that answers a "how do I…" question (the server only sends paths from its app guide). */
  | { type: 'page'; path: string }
  /** Retired (Lumen has no human advisors): kept so older saved chats still load; renders nothing. */
  | { type: 'handoff' };

export type PromptId = 'findData' | 'progress' | 'cost' | 'next' | 'free';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  /** User messages (and future LLM replies) are plain text. */
  text?: string;
  i18n?: LocalizedText;
  cards?: AssistantCard[];
  suggestions?: PromptId[];
  /** Where the answer came from: the AI service (online) or the on-device helper (offline / AI off). */
  source?: 'ai' | 'local';
  /** AI answers: false when it is a general explanation rather than facts from Lumen's records. */
  grounded?: boolean;
  /** On-device answers given while online: why the AI didn't answer (busy, the learner's limit, or down). */
  aiUnavailable?: { reason: 'busy' | 'limit' | 'down'; retryAfterSeconds?: number };
}

export interface AssistantContext {
  state: LearnerState;
  /** Course the learner is looking at (for "What does this course cost?"). */
  currentCourseId?: string;
  /** Courses mentioned most recently in the chat, newest first. */
  recentCourseIds: string[];
  /** Translated labels, so search can match words in any UI language. */
  labels: { category: (id: CategoryId) => string; level: (level: Level) => string };
}

export type AssistantReply = Omit<ChatMessage, 'id' | 'role'>;

/** The one interface the UI talks to. Swap the local implementation for an API later. */
export interface AssistantService {
  reply(message: string, ctx: AssistantContext): Promise<AssistantReply>;
}

/** Keyword lexicon for one language (see intents/en.ts). */
export interface IntentLexicon {
  human: string[];
  progress: string[];
  fee: string[];
  next: string[];
  search: string[];
  greeting: string[];
  thanks: string[];
  thisCourse: string[];
  free: string[];
  paid: string[];
  certificate: string[];
  short: string[];
  levels: Record<Level, string[]>;
  categories: Record<CategoryId, string[]>;
  /** "under 4 weeks" (strictly less). First populated capture group = number. */
  durationUnder: RegExp;
  /** "4 weeks or less", "within 4 weeks". First populated capture group = number. */
  durationAtMost: RegExp;
  stopWords: string[];
}
