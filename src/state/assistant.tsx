import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { AssistantCard, AssistantReply, AssistantService, ChatMessage } from '../assistant/types';
import type { CategoryId, Level } from '../data/types';
import { useLearner } from './learner';
import { readJSON, writeJSON } from './storage';
import { api, ApiError, isNetworkError } from '../lib/api';
import { loadServerConfig } from '../lib/config';
import { dayKey } from '../data/seed';

interface ServerAnswer {
  text: string;
  cards: AssistantCard[];
  suggestions: AssistantReply['suggestions'];
  conversationId: string;
  grounded: boolean;
}

/**
 * Chat state for the session (sessionStorage): messages survive page changes and
 * a refresh, and are cleared when the tab closes. The conversation belongs to one
 * account, so a different learner signing in starts fresh. The service is swappable.
 */
interface AssistantContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  messages: ChatMessage[];
  typing: boolean;
  send: (text: string, currentCourseId?: string) => Promise<void>;
  /** Adds an assistant message directly (e.g. after "Confirm enrolment" inside a card). */
  push: (reply: AssistantReply) => void;
  clear: () => void;
}

interface Chat {
  account: string | null;
  messages: ChatMessage[];
  /** Server conversation (saved to the learner's account when the AI answers). */
  conversationId?: string;
}

const KEY = 'assistant-chat';
const Ctx = createContext<AssistantContextValue | null>(null);
let counter = 0;
const newId = () => `${Date.now().toString(36)}-${(counter++).toString(36)}`;

function courseIdsIn(cards: AssistantCard[] = []): string[] {
  return cards.flatMap((c) => ('courseIds' in c ? c.courseIds : 'courseId' in c ? [c.courseId] : []));
}

/** `service` defaults to the local intent matcher, loaded on the first question (keeps the first page light). */
export function AssistantProvider({ children, service }: { children: ReactNode; service?: AssistantService }) {
  const { t, i18n } = useTranslation();
  const { state } = useLearner();
  const account = state.account?.email ?? null;
  const [open, setOpen] = useState(false);
  const [chat, setChat] = useState<Chat>(() => readJSON<Chat>(KEY, { account: null, messages: [] }, 'session'));
  const [typing, setTyping] = useState(false);
  const messages = useMemo(() => (chat.account === account ? chat.messages : []), [chat, account]);

  const stateRef = useRef(state);
  const messagesRef = useRef(messages);
  const convRef = useRef<string | undefined>(chat.account === account ? chat.conversationId : undefined);
  useEffect(() => {
    stateRef.current = state;
    messagesRef.current = messages;
    convRef.current = chat.account === account ? chat.conversationId : undefined;
  }, [state, messages, chat, account]);
  useEffect(() => writeJSON(KEY, chat, 'session'), [chat]);

  const update = useCallback(
    (fn: (m: ChatMessage[]) => ChatMessage[]) =>
      setChat((c) => ({ account, messages: fn(c.account === account ? c.messages : []), conversationId: c.account === account ? c.conversationId : undefined })),
    [account],
  );

  const push = useCallback((reply: AssistantReply) => update((m) => [...m, { id: newId(), role: 'assistant', ...reply }]), [update]);

  const send = useCallback(
    async (text: string, currentCourseId?: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const recentCourseIds = [...messagesRef.current].reverse().flatMap((msg) => courseIdsIn(msg.cards));
      update((m) => [...m, { id: newId(), role: 'user', text: trimmed }]);
      setTyping(true);
      let aiUnavailable: ChatMessage['aiUnavailable'];
      try {
        // Online with AI switched on: the server answers from real courses and progress.
        if (!service && stateRef.current.account && navigator.onLine && (await loadServerConfig()).ai) {
          try {
            const res = await api<ServerAnswer>('/ai/assistant', {
              method: 'POST',
              timeoutMs: 30_000,
              body: {
                message: trimmed,
                currentCourseId,
                recentCourseIds: recentCourseIds.slice(0, 10),
                language: (['en', 'ha', 'yo', 'ig'].includes(i18n.language) ? i18n.language : 'en') as string,
                today: dayKey(),
                conversationId: convRef.current,
              },
            });
            setChat((c) => ({ ...c, conversationId: res.conversationId }));
            push({ text: res.text, cards: res.cards, suggestions: res.suggestions, source: 'ai', grounded: res.grounded });
            return;
          } catch (e) {
            // AI limit reached, AI busy or down, or the connection dropped: the on-device helper answers instead (labelled).
            if (!(isNetworkError(e) || (e instanceof ApiError && [429, 502, 503].includes(e.status)))) throw e;
            if (e instanceof ApiError) {
              const retry = (e.details as { retryAfterSeconds?: number } | undefined)?.retryAfterSeconds;
              aiUnavailable = e.code === 'ai_daily_limit' ? { reason: 'limit' } : e.status === 429 ? { reason: 'busy', retryAfterSeconds: retry } : { reason: 'down' };
            }
          }
        }
        const impl = service ?? (await import('../assistant/assistant')).localAssistant;
        const reply = await impl.reply(trimmed, {
          state: stateRef.current,
          currentCourseId,
          recentCourseIds,
          labels: {
            category: (id: CategoryId) => t(`categories.${id}`),
            level: (level: Level) => t(`course.level.${level}`),
          },
        });
        push({ ...reply, source: service ? undefined : 'local', aiUnavailable });
      } catch {
        push({ i18n: { key: 'assistant.replies.error' } });
      } finally {
        setTyping(false);
      }
    },
    [push, service, t, i18n, update],
  );

  const clear = useCallback(() => setChat({ account, messages: [] }), [account]);

  const value = useMemo(() => ({ open, setOpen, messages, typing, send, push, clear }), [open, messages, typing, send, push, clear]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAssistant() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAssistant must be used inside <AssistantProvider>');
  return ctx;
}
