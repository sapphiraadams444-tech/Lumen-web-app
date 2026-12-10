import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { matchPath, useLocation } from 'react-router';
import { CreditCard, PlayCircle, Search, SendHorizontal, Sparkles, Target, Trash2, X, type IconComponent } from '../ui/icons';
import { categoryColors, colors } from '../../design/tokens';
import { useTranslation } from 'react-i18next';
import type { LocalizedText, PromptId, TextParam } from '../../assistant/types';
import { useAssistant } from '../../state/assistant';
import { useLearner } from '../../state/learner';
import { useFormat } from '../../i18n/format';
import { inProgressCourses } from '../../lib/recommend';
import { getCourse } from '../../data/courses';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { BottomSheet } from '../ui/Dialog';
import { Chip } from '../ui/Chip';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { ReplyCard } from './ReplyCards';
import { cn } from '../../lib/cn';
import { localizeSavedReference } from '../../i18n/content';

const COURSE_ROUTES = ['/courses/:courseId', '/learn/:courseId/*', '/enrol/:courseId/*', '/enrol/:courseId', '/learning/:courseId/*', '/learning/:courseId'];

function useCurrentCourseId(): string | undefined {
  const { pathname } = useLocation();
  for (const pattern of COURSE_ROUTES) {
    const m = matchPath(pattern, pathname);
    if (m?.params.courseId && getCourse(m.params.courseId)) return m.params.courseId;
  }
  return undefined;
}

/** Resolves a reply's locale key; nested keys translate, lists join with the locale's "and". */
function useResolveText() {
  const { t, i18n } = useTranslation();
  const f = useFormat();
  // Reply keys are data (chosen at runtime), so this one lookup is deliberately untyped.
  const tKey = t as unknown as (key: string, params?: Record<string, unknown>) => string;
  const resolve = (p: TextParam): string | number => {
    if (Array.isArray(p)) return f.list(p.map((x) => String(resolve(x))));
    if (typeof p === 'object') return tKey(p.key, p.params);
    return typeof p === 'string' ? localizeSavedReference(p, i18n.language) : p;
  };
  return (text: LocalizedText) => tKey(text.key, Object.fromEntries(Object.entries(text.params ?? {}).map(([k, v]) => [k, resolve(v)])));
}

/** Suggested prompts adapt to where you are and what you're studying. */
function usePromptText() {
  const { t } = useTranslation();
  const { state } = useLearner();
  const currentCourseId = useCurrentCourseId();
  const active = inProgressCourses(state)[0];
  return (id: PromptId): string => {
    switch (id) {
      case 'findData':
        return t('assistant.prompts.findData');
      case 'progress':
        return active ? t('assistant.prompts.progressIn', { course: active.course.title }) : t('assistant.prompts.progress');
      case 'cost':
        return currentCourseId ? t('assistant.prompts.costThis') : t('assistant.prompts.costPython');
      case 'next':
        return t('assistant.prompts.next');
      case 'free':
        return t('assistant.prompts.free');
    }
  };
}

const DEFAULT_PROMPTS: PromptId[] = ['findData', 'progress', 'cost', 'next'];

/** Icon + tint for each start-screen tile (tints reuse the category palette). */
const PROMPT_TILES: Record<string, { icon: IconComponent; bg: string; ink: string }> = {
  findData: { icon: Search, ...categoryColors['tech-data'] },
  progress: { icon: Target, bg: colors.accent.soft, ink: colors.accent.strong },
  cost: { icon: CreditCard, ...categoryColors.business },
  next: { icon: PlayCircle, ...categoryColors.communication },
};

/**
 * Desktop: a 420px panel docked beside the page (not an overlay): the shell makes room for it,
 * so the learner can keep reading while asking. Escape closes it.
 */
function DockedPanel({ onClose, footer, children }: { onClose: () => void; footer: ReactNode; children: ReactNode }) {
  const { t } = useTranslation();
  const id = useId();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <aside aria-labelledby={id} className="fixed bottom-5 right-5 top-5 z-overlay flex w-panel flex-col overflow-hidden rounded-xl bg-surface shadow-raised">
      <header className="flex items-center gap-3 border-b border-line px-5 py-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Sparkles aria-hidden className="h-5 w-5" filled />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={id} className="text-lg">
            {t('assistant.title')}
          </h2>
          <p className="text-sm text-ink-muted">{t('assistant.subtitle')}</p>
        </div>
        <IconButton icon={X} size="md" label={t('assistant.close')} onClick={onClose} />
      </header>
      <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      <div className="border-t border-line px-5 py-4">{footer}</div>
    </aside>
  );
}

/** Full screen on phones and tablets, docked side panel on desktop. Replies carry tappable cards. */
export function AssistantPanel() {
  const { t } = useTranslation();
  const { state } = useLearner();
  const { open, setOpen, messages, typing, send, clear } = useAssistant();
  const desktop = useMediaQuery('(min-width: 1024px)');
  const currentCourseId = useCurrentCourseId();
  const resolve = useResolveText();
  const promptText = usePromptText();
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ block: 'end' });
  }, [open, messages.length, typing]);

  const ask = (text: string) => {
    void send(text, currentCourseId);
    setDraft('');
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!typing) ask(draft);
  };

  const last = messages[messages.length - 1];
  const suggestions = messages.length === 0 ? [] : last?.role === 'assistant' ? (last.suggestions ?? []) : [];
  const close = () => setOpen(false);

  const footer = (
    <div className="flex flex-col gap-3">
      {!typing && suggestions.length > 0 && (
        <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1">
          <p className="sr-only">{t('assistant.tryAsking')}</p>
          {suggestions.map((sid) => (
            <Chip key={sid} onClick={() => ask(promptText(sid))} className="shrink-0">
              {promptText(sid)}
            </Chip>
          ))}
        </div>
      )}
      <form onSubmit={onSubmit} className="flex items-center gap-2">
        <label htmlFor="assistant-input" className="sr-only">
          {t('assistant.inputLabel')}
        </label>
        <input
          id="assistant-input"
          autoFocus
          autoComplete="off"
          enterKeyHint="send"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t('assistant.placeholder')}
          className="min-h-12 min-w-0 flex-1 rounded-full border-1.5 border-line-outline bg-surface px-5 text-base placeholder:text-ink-subtle hover:border-ink-muted focus-visible:border-accent"
        />
        <button
          type="submit"
          disabled={typing || !draft.trim()}
          aria-label={t('assistant.send')}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink text-ink-inverse transition-transform duration-fast active:scale-95 disabled:bg-line disabled:text-ink-subtle"
        >
          <SendHorizontal aria-hidden className="h-5 w-5" />
        </button>
      </form>
    </div>
  );

  const body = (
    <div className="flex flex-col gap-4">
      {messages.length === 0 ? (
        // Start screen: one friendly line + four big prompt tiles.
        <div className="flex flex-col gap-5 py-2">
          <p className="rounded-lg rounded-bl-sm bg-surface-sunken px-4 py-3 text-ink">{t('assistant.welcomeTitle', { name: state.account?.name ?? '' })}</p>
          <p className="text-sm text-ink-muted">{t('assistant.demoNote')}</p>
          <ul className="grid w-full grid-cols-1 gap-2 text-left sm:grid-cols-2 lg:grid-cols-1">
            {DEFAULT_PROMPTS.map((pid) => {
              const tile = PROMPT_TILES[pid];
              const Icon = tile.icon;
              return (
                <li key={pid}>
                  <button
                    type="button"
                    onClick={() => ask(promptText(pid))}
                    className="flex h-full min-h-14 w-full items-center gap-3 rounded-lg border-1.5 border-line-outline bg-surface p-3 text-sm font-semibold text-ink transition-colors duration-fast hover:border-ink"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md" style={{ background: tile.bg, color: tile.ink }}>
                      <Icon aria-hidden className="h-5 w-5" />
                    </span>
                    <span className="min-w-0">{promptText(pid)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <ol role="log" aria-live="polite" aria-label={t('assistant.conversation')} className="flex flex-col gap-4">
        {messages.map((m) => (
          <li key={m.id} className={cn('flex flex-col gap-2', m.role === 'user' ? 'items-end' : 'items-start')}>
            <p className="sr-only">{m.role === 'user' ? t('assistant.you') : t('assistant.name')}</p>
            {(m.text || m.i18n) && (
              <p className={cn('max-w-[85%] rounded-lg px-4 py-3', m.role === 'user' ? 'rounded-br-sm bg-ink text-ink-inverse' : 'rounded-bl-sm bg-surface-sunken text-ink')}>
                {m.text ?? (m.i18n ? resolve(m.i18n) : '')}
              </p>
            )}
            {m.role === 'assistant' && m.source && (
              <p className="text-xs text-ink-muted">
                {m.source === 'ai'
                  ? m.grounded === false
                    ? t('assistant.source.aiGeneral')
                    : t('assistant.source.ai')
                  : m.aiUnavailable
                    ? t(`assistant.source.${m.aiUnavailable.reason}`, { seconds: m.aiUnavailable.retryAfterSeconds ?? 60 })
                    : t('assistant.source.local')}
              </p>
            )}
            {m.cards?.map((card, i) => (
              <div key={i} className="w-full">
                <ReplyCard card={card} />
              </div>
            ))}
          </li>
        ))}
      </ol>

      {typing && (
        <div role="status" className="flex items-center gap-2 text-sm text-ink-muted">
          <span aria-hidden className="flex gap-1 rounded-lg bg-surface-sunken px-3 py-3">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-2 w-2 animate-pulse rounded-full bg-ink-subtle" style={{ animationDelay: `${i * 200}ms` }} />
            ))}
          </span>
          {t('assistant.typing')}
        </div>
      )}

      {messages.length > 0 && !typing && (
        <Button variant="tertiary" size="sm" icon={Trash2} onClick={clear} className="self-start">
          {t('assistant.clear')}
        </Button>
      )}
      <div ref={endRef} />
    </div>
  );

  if (desktop) {
    return open ? (
      <DockedPanel onClose={close} footer={footer}>
        {body}
      </DockedPanel>
    ) : null;
  }
  return (
    <BottomSheet open={open} onClose={close} title={t('assistant.title')} mobile="full" desktop="side" footer={footer}>
      {body}
    </BottomSheet>
  );
}
