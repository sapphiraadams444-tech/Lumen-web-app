import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { AssistantCard, AssistantReply, AssistantService, ChatMessage } from '../assistant/types';
import type { CategoryId, Level } from '../data/types';
import { useLearner } from './learner';
import { readJSON, writeJSON } from './storage';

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
  const { t } = useTranslation();
  const { state } = useLearner();
  const account = state.account?.email ?? null;
  const [open, setOpen] = useState(false);
  const [chat, setChat] = useState<Chat>(() => readJSON<Chat>(KEY, { account: null, messages: [] }, 'session'));
  const [typing, setTyping] = useState(false);
  const messages = useMemo(() => (chat.account === account ? chat.messages : []), [chat, account]);

  const stateRef = useRef(state);
  const messagesRef = useRef(messages);
  useEffect(() => {
    stateRef.current = state;
    messagesRef.current = messages;
  }, [state, messages]);
  useEffect(() => writeJSON(KEY, chat, 'session'), [chat]);

  const update = useCallback(
    (fn: (m: ChatMessage[]) => ChatMessage[]) =>
      setChat((c) => ({ account, messages: fn(c.account === account ? c.messages : []) })),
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
      try {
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
        push(reply);
      } catch {
        push({ i18n: { key: 'assistant.replies.error' }, cards: [{ type: 'handoff' }] });
      } finally {
        setTyping(false);
      }
    },
    [push, service, t, update],
  );

  const clear = useCallback(() => update(() => []), [update]);

  const value = useMemo(() => ({ open, setOpen, messages, typing, send, push, clear }), [open, messages, typing, send, push, clear]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAssistant() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAssistant must be used inside <AssistantProvider>');
  return ctx;
}
