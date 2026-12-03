import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Chalkboard, Check, Sparkles, Trash2, UsersThree, World, Database, Lightning, CloudOff, ShieldCheck, PathIcon, Brain, Student } from '../../components/ui/icons';
import type { IconComponent } from '../../components/ui/icons';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Banner } from '../../components/ui/Banner';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Textarea, Select } from '../../components/ui/Field';
import { EmptyState } from '../../components/ui/EmptyState';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { PageHeader } from '../../components/layout/PageHeader';
import { useLearner } from '../../state/learner';
import { useOnline } from '../../state/network';
import { useServerConfig } from '../../lib/config';
import { api, ApiError } from '../../lib/api';
import { getCourse, lessonCount } from '../../data/courses';
import { useFormat } from '../../i18n/format';
import { cn } from '../../lib/cn';

const today = () => new Date().toISOString().slice(0, 10);
const lang = (l: string) => (['en', 'ha', 'yo', 'ig'].includes(l.slice(0, 2)) ? l.slice(0, 2) : 'en');

/** "Needs internet" / "AI not configured" notice shared by the cloud features. */
function CloudNotice({ online, ai }: { online: boolean; ai: boolean }) {
  const { t } = useTranslation();
  if (!online)
    return (
      <Banner tone="offline" title={t('labs.cloud.offlineTitle')}>
        {t('labs.cloud.offlineBody')}
      </Banner>
    );
  if (!ai)
    return (
      <Banner tone="warning" title={t('labs.cloud.noAiTitle')}>
        {t('labs.cloud.noAiBody')}
      </Banner>
    );
  return null;
}

type Tx = (k: string, o?: Record<string, unknown>) => string;
const loose = (t: unknown) => t as Tx;

function errorText(t: Tx, e: unknown) {
  if (e instanceof ApiError && e.code === 'ai_daily_limit') return t('labs.cloud.limit');
  if (e instanceof ApiError && e.status === 503) return t('labs.cloud.noAiBody');
  return t('labs.cloud.failed');
}

// ─── Labs hub ────────────────────────────────────────────────────────────────

interface LabItem {
  id: 'studio' | 'worlds' | 'teach' | 'paths' | 'memory' | 'arduino' | 'groups';
  to: string;
  icon: IconComponent;
  offline: boolean;
  soon?: boolean;
}

const LAB_ITEMS: LabItem[] = [
  { id: 'studio', to: '/studio', icon: Chalkboard, offline: true },
  { id: 'worlds', to: '/worlds', icon: World, offline: true },
  {
    id: 'arduino',
    to: '/courses/arduino-foundations',
    icon: Lightning,
    offline: true,
  },
  { id: 'teach', to: '/teach-back', icon: Student, offline: false },
  { id: 'paths', to: '/paths', icon: PathIcon, offline: false },
  { id: 'memory', to: '/learning-profile', icon: Brain, offline: false },
  {
    id: 'groups',
    to: '/study-groups',
    icon: UsersThree,
    offline: false,
    soon: true,
  },
];

export function LabsPage() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('labs.title')} subtitle={t('labs.subtitle')} />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {LAB_ITEMS.map((it) => {
          const Icon = it.icon;
          return (
            <li key={it.id}>
              <Card className="flex h-full flex-col gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent-strong">
                    <Icon aria-hidden className="h-5 w-5" />
                  </span>
                  <h2 className="text-lg font-bold">{t(`labs.${it.id}.title`)}</h2>
                </div>
                <p className="flex-1 text-ink-secondary">{t(`labs.${it.id}.body`)}</p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {it.soon ? (
                    <Badge tone="neutral">{t('labs.comingSoon')}</Badge>
                  ) : (
                    <Badge tone={it.offline ? 'success' : 'neutral'}>{it.offline ? t('labs.offline') : t('labs.needsInternet')}</Badge>
                  )}
                  {it.to && (
                    <ButtonLink to={it.to} size="sm" variant={it.soon ? 'secondary' : 'primary'}>
                      {it.soon ? t('labs.learnMore') : t('labs.open')}
                    </ButtonLink>
                  )}
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ─── Teach It Back ───────────────────────────────────────────────────────────

interface TeachReply {
  conversationId: string;
  reply: string;
  understanding: number;
  correct: string[];
  gaps: string[];
  misconceptions: Array<{ code: string; detail: string }>;
}

export function TeachBackPage() {
  const { t, i18n } = useTranslation();
  const online = useOnline();
  const config = useServerConfig();
  const { state } = useLearner();
  const ready = online && config.ai;
  const enrolled = Object.keys(state.enrolments ?? {})
    .map((id) => getCourse(id))
    .filter((c) => !!c);
  const [concept, setConcept] = useState('');
  const [courseId, setCourseId] = useState('');
  const [message, setMessage] = useState('');
  const [turns, setTurns] = useState<Array<{ me: string; reply: TeachReply }>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const conversationId = turns[turns.length - 1]?.reply.conversationId;
  const last = turns[turns.length - 1]?.reply;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!concept.trim() || !message.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const reply = await api<TeachReply>('/ai/teach-back', {
        method: 'POST',
        body: {
          concept: concept.trim(),
          message: message.trim(),
          courseId: courseId || null,
          conversationId,
          language: lang(i18n.language),
        },
      });
      setTurns((x) => [...x, { me: message.trim(), reply }]);
      setMessage('');
    } catch (err) {
      setError(errorText(loose(t), err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('teach.title')} subtitle={t('teach.subtitle')} />
      <CloudNotice online={online} ai={config.ai} />
      <Card>
        <form onSubmit={send} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label={t('teach.concept')}
              hint={t('teach.conceptHint')}
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
              disabled={turns.length > 0}
              maxLength={200}
            />
            <Select
              label={t('teach.course')}
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              disabled={turns.length > 0}
              options={[{ value: '', label: t('teach.noCourse') }, ...enrolled.map((c) => ({ value: c!.id, label: c!.title }))]}
            />
          </div>
          {turns.length > 0 && (
            <ol className="flex flex-col gap-3" aria-label={t('teach.conversation')}>
              {turns.map((x, i) => (
                <li key={i} className="flex flex-col gap-2">
                  <p className="self-end rounded-xl bg-accent-soft px-4 py-2">{x.me}</p>
                  <div className="rounded-xl bg-surface-sunken px-4 py-2">
                    <p className="text-xs font-bold text-ink-muted">{t('teach.studentLabel')}</p>
                    <p>{x.reply.reply}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
          <Textarea label={turns.length ? t('teach.reply') : t('teach.explain')} value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={2000} />
          {error && (
            <p role="alert" className="text-danger-strong">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" icon={Sparkles} disabled={!ready || !concept.trim() || !message.trim()} loading={busy}>
              {t('teach.send')}
            </Button>
            {turns.length > 0 && <Button onClick={() => setTurns([])}>{t('teach.newTopic')}</Button>}
          </div>
        </form>
      </Card>
      {last && (
        <Card className="flex flex-col gap-3" aria-live="polite">
          <h2 className="text-lg font-bold">{t('teach.assessment')}</h2>
          <p className="font-semibold">{t('teach.understanding', { n: Math.round(last.understanding * 100) })}</p>
          <ProgressBar
            value={Math.round(last.understanding * 100)}
            label={t('teach.understanding', {
              n: Math.round(last.understanding * 100),
            })}
          />
          {last.correct.length > 0 && (
            <div>
              <h3 className="font-bold">{t('teach.correct')}</h3>
              <ul className="list-disc pl-5">
                {last.correct.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}
          {last.gaps.length > 0 && (
            <div>
              <h3 className="font-bold">{t('teach.gaps')}</h3>
              <ul className="list-disc pl-5">
                {last.gaps.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-sm text-ink-muted">{t('teach.aiNote')}</p>
        </Card>
      )}
    </div>
  );
}

// ─── Learning paths ──────────────────────────────────────────────────────────

interface PathItem {
  kind: 'course' | 'supplement';
  courseId: string | null;
  title: string;
  reason: string;
}
interface LearningPath {
  id: string;
  goal: string;
  objective: string;
  source: 'ai' | 'rules';
  items: PathItem[];
}

export function PathsPage() {
  const { t, i18n } = useTranslation();
  const online = useOnline();
  const config = useServerConfig();
  const { state } = useLearner();
  const [goal, setGoal] = useState('');
  const [paths, setPaths] = useState<LearningPath[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!online) return;
    let live = true;
    api<{ paths: LearningPath[] }>('/ai/paths')
      .then((r) => live && setPaths(r.paths))
      .catch(() => live && setPaths([]));
    return () => {
      live = false;
    };
  }, [online]);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const p = await api<LearningPath>('/ai/paths', {
        method: 'POST',
        body: {
          goal: goal.trim(),
          language: lang(i18n.language),
          today: today(),
        },
      });
      setPaths((x) => [p, ...(x ?? [])]);
      setGoal('');
    } catch (err) {
      setError(errorText(loose(t), err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await api(`/ai/paths/${id}`, { method: 'DELETE' });
      setPaths((x) => (x ?? []).filter((p) => p.id !== id));
    } catch (err) {
      setError(errorText(loose(t), err));
    }
  };

  const status = (courseId: string) => {
    const e = state.enrolments?.[courseId];
    const c = getCourse(courseId);
    if (!e) return 'todo';
    return c && e.completedLessons.length >= lessonCount(c) ? 'done' : 'inProgress';
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('paths.title')} subtitle={t('paths.subtitle')} />
      {!online && (
        <Banner tone="offline" title={t('labs.cloud.offlineTitle')}>
          {t('paths.offline')}
        </Banner>
      )}
      <Card>
        <form onSubmit={create} className="flex flex-col gap-3">
          <Textarea label={t('paths.goal')} hint={t('paths.goalHint')} value={goal} onChange={(e) => setGoal(e.target.value)} rows={3} maxLength={600} />
          {!config.ai && online && <p className="text-sm text-ink-muted">{t('paths.rulesNote')}</p>}
          {error && (
            <p role="alert" className="text-danger-strong">
              {error}
            </p>
          )}
          <Button type="submit" variant="primary" className="self-start" disabled={!online || goal.trim().length < 8} loading={busy}>
            {t('paths.create')}
          </Button>
        </form>
      </Card>
      {paths?.map((p) => (
        <Card key={p.id} as="section" className="flex flex-col gap-3" aria-label={p.goal}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">{p.objective}</h2>
              <p className="text-sm text-ink-muted">{p.source === 'ai' ? t('paths.sourceAi') : t('paths.sourceRules')}</p>
            </div>
            <Button size="sm" variant="tertiary" icon={Trash2} onClick={() => remove(p.id)}>
              {t('paths.delete')}
            </Button>
          </div>
          <ol className="flex flex-col gap-2">
            {p.items.map((it, i) => (
              <li key={i} className={cn('flex flex-col gap-1 rounded-lg p-3', it.kind === 'course' ? 'bg-surface-sunken' : 'border border-dashed border-line-outline')}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold tabular-nums">{t('paths.step', { n: i + 1 })}</span>
                  {it.kind === 'course' && it.courseId ? (
                    <Link to={`/courses/${it.courseId}`} className="font-bold text-accent-strong underline-offset-2 hover:underline">
                      {it.title}
                    </Link>
                  ) : (
                    <span className="font-bold">{it.title}</span>
                  )}
                  {it.kind === 'course' && it.courseId ? (
                    <Badge tone={status(it.courseId) === 'done' ? 'success' : 'neutral'}>{t(`paths.status.${status(it.courseId)}`)}</Badge>
                  ) : (
                    <Badge tone="warning">{t('paths.supplement')}</Badge>
                  )}
                </div>
                <p className="text-sm text-ink-secondary">{it.reason}</p>
              </li>
            ))}
          </ol>
        </Card>
      ))}
      {paths && paths.length === 0 && online && <p className="text-ink-muted">{t('paths.none')}</p>}
    </div>
  );
}

// ─── Learning profile (Personal Learning Memory) ─────────────────────────────

interface MemorySnapshot {
  mastery: Array<{
    skill: string;
    mastery: number;
    evidenceCount: number;
    lastEvidenceAt: string | null;
  }>;
  observations: Array<{
    skill: string;
    kind: string;
    code: string;
    detail: string;
    occurrences: number;
    lastSeenAt: string;
  }>;
}

/** Skill keys → readable labels: "arduino-foundations:m1" uses the real course and module titles. */
function skillLabel(t: Tx, skill: string) {
  const [head, ...rest] = skill.split(':');
  const course = getCourse(head);
  if (course) {
    const mod = course.modules.find((m) => m.id === rest[0]);
    return mod ? `${course.title} · ${mod.title}` : course.title;
  }
  if (head === 'world')
    return t('memory.skill.world', {
      skill: rest.slice(1).join(' ').replace(/_/g, ' '),
    });
  if (head === 'concept') return rest.join(':');
  return skill.replace(/[:_-]/g, ' ');
}

export function LearningProfilePage() {
  const { t } = useTranslation();
  const f = useFormat();
  const online = useOnline();
  const { state, sync } = useLearner();
  const [mem, setMem] = useState<MemorySnapshot | null>(null);
  const [error, setError] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!online) return;
    let live = true;
    api<MemorySnapshot>('/me/memory')
      .then((m) => live && setMem(m))
      .catch(() => live && setError(true));
    return () => {
      live = false;
    };
  }, [online, sync.lastSyncedAt]);

  const clear = async () => {
    await api('/me/memory', { method: 'DELETE' });
    setMem({ mastery: [], observations: [] });
    setConfirming(false);
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('memory.title')} subtitle={t('memory.subtitle')} />
      <Banner tone="info" icon={ShieldCheck} title={t('memory.privacyTitle')}>
        {state.aiPersonalisation === false ? t('memory.personalisationOff') : t('memory.privacyBody')}{' '}
        <Link to="/profile" className="font-bold underline">
          {t('memory.settingsLink')}
        </Link>
      </Banner>
      {!online && !mem && <EmptyState icon={CloudOff} title={t('memory.offlineTitle')} body={t('memory.offlineBody')} framed />}
      {error && (
        <p role="alert" className="text-danger-strong">
          {t('labs.cloud.failed')}
        </p>
      )}
      {mem && mem.mastery.length === 0 && mem.observations.length === 0 && <EmptyState icon={Database} title={t('memory.emptyTitle')} body={t('memory.emptyBody')} framed />}
      {mem && mem.mastery.length > 0 && (
        <Card as="section" aria-labelledby="mastery-h" className="flex flex-col gap-3">
          <h2 id="mastery-h" className="text-lg font-bold">
            {t('memory.mastery')}
          </h2>
          <ul className="flex flex-col gap-3">
            {mem.mastery.map((m) => (
              <li key={m.skill} className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">{skillLabel(loose(t), m.skill)}</span>
                  <span className="text-sm font-bold tabular-nums">{t('memory.percent', { n: Math.round(m.mastery * 100) })}</span>
                </div>
                <ProgressBar value={Math.round(m.mastery * 100)} label={skillLabel(loose(t), m.skill)} />
                <p className="text-xs text-ink-muted">
                  {t('memory.evidence', { count: m.evidenceCount })}
                  {m.lastEvidenceAt ? ` · ${f.date(m.lastEvidenceAt)}` : ''}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {mem && mem.observations.length > 0 && (
        <Card as="section" aria-labelledby="obs-h" className="flex flex-col gap-3">
          <h2 id="obs-h" className="text-lg font-bold">
            {t('memory.patterns')}
          </h2>
          <ul className="flex flex-col gap-2">
            {mem.observations.map((o) => (
              <li key={`${o.skill}-${o.code}`} className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-sunken p-3">
                <Badge tone={o.kind === 'misconception' ? 'warning' : 'success'}>{t(`memory.kind.${o.kind === 'misconception' ? 'misconception' : 'strength'}`)}</Badge>
                <span className="flex-1">{o.detail}</span>
                <span className="text-sm text-ink-muted">{t('memory.times', { count: o.occurrences })}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {mem && (mem.mastery.length > 0 || mem.observations.length > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          {confirming ? (
            <>
              <span>{t('memory.confirmClear')}</span>
              <Button variant="danger" onClick={clear}>
                {t('memory.clearYes')}
              </Button>
              <Button onClick={() => setConfirming(false)}>{t('common.cancel')}</Button>
            </>
          ) : (
            <Button icon={Trash2} onClick={() => setConfirming(true)}>
              {t('memory.clear')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Study groups (Coming soon) ──────────────────────────────────────────────

export function StudyGroupsPage() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('groups.title')} />
      <EmptyState
        icon={UsersThree}
        title={t('labs.comingSoon')}
        body={t('groups.body')}
        action={
          <ButtonLink to="/labs" variant="primary" icon={Check}>
            {t('groups.back')}
          </ButtonLink>
        }
        framed
      />
    </div>
  );
}
