import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock, RefreshCw, Search } from '../../components/ui/icons';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Select, Textarea } from '../../components/ui/Field';
import { EmptyState } from '../../components/ui/EmptyState';
import { Tabs, panelId, tabId } from '../../components/ui/Tabs';
import { PageHeader } from '../../components/layout/PageHeader';
import { useLearner } from '../../state/learner';
import { useOnline } from '../../state/network';
import { api, ApiError } from '../../lib/api';
import { useFormat } from '../../i18n/format';

type Section = 'courses' | 'users' | 'lessons' | 'ai';

interface AdminCourse {
  id: string;
  title: string;
  status: 'draft' | 'published' | 'archived';
  enrolments: number;
  priceNaira: number;
  modules: Array<{
    id: string;
    title: string;
    lessons: Array<{ id: string; title: string }>;
  }>;
}
interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: 'learner' | 'admin';
  createdAt: string;
  disabledAt: string | null;
}
interface UsageRow {
  feature: string;
  provider: string;
  status: string;
  requests: number;
  tokens: number;
  costUsd: number;
  p95LatencyMs: number;
}

const USAGE_COLS = ['feature', 'provider', 'outcome', 'requests', 'tokens', 'cost', 'p95'] as const;
const USD: Intl.NumberFormatOptions = { style: 'currency', currency: 'USD', maximumFractionDigits: 4 };

const msg = (e: unknown) => (e instanceof ApiError ? e.message : String(e));

function Courses({ courses, reload, onError }: { courses: AdminCourse[]; reload: () => void; onError: (m: string) => void }) {
  const { t } = useTranslation();
  const f = useFormat();
  const setStatus = async (id: string, status: string) => {
    try {
      await api(`/admin/courses/${id}`, { method: 'PATCH', body: { status } });
      reload();
    } catch (e) {
      onError(msg(e));
    }
  };
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <thead>
          <tr className="border-b border-line">
            <th scope="col" className="py-2 font-bold">
              {t('admin.col.course')}
            </th>
            <th scope="col" className="py-2 font-bold">
              {t('admin.col.price')}
            </th>
            <th scope="col" className="py-2 font-bold">
              {t('admin.col.enrolments')}
            </th>
            <th scope="col" className="py-2 font-bold">
              {t('admin.col.status')}
            </th>
          </tr>
        </thead>
        <tbody>
          {courses.map((c) => (
            <tr key={c.id} className="border-b border-line/60">
              <td className="py-2">
                <span className="font-bold">{c.title}</span>
                <span className="block text-xs text-ink-muted">{c.id}</span>
              </td>
              <td className="py-2 tabular-nums">{c.priceNaira ? f.naira(c.priceNaira) : t('course.free')}</td>
              <td className="py-2 tabular-nums">{f.number(c.enrolments)}</td>
              <td className="py-2">
                <Select
                  label={t('admin.col.status')}
                  className="[&>label]:sr-only"
                  value={c.status}
                  onChange={(e) => setStatus(c.id, e.target.value)}
                  options={(['draft', 'published', 'archived'] as const).map((s) => ({ value: s, label: t(`admin.status.${s}`) }))}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Users({ onError }: { onError: (m: string) => void }) {
  const { t } = useTranslation();
  const f = useFormat();
  const [q, setQ] = useState('');
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const load = useCallback(
    (query: string) =>
      api<{ users: AdminUser[] }>(`/admin/users${query ? `?q=${encodeURIComponent(query)}` : ''}`)
        .then((r) => setUsers(r.users))
        .catch((e) => onError(msg(e))),
    [onError],
  );
  useEffect(() => {
    void load('');
  }, [load]);
  const update = async (id: string, body: Record<string, unknown>) => {
    try {
      await api(`/admin/users/${id}`, { method: 'PATCH', body });
      await load(q);
    } catch (e) {
      onError(msg(e));
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <form
        role="search"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void load(q);
        }}
        className="flex items-end gap-2"
      >
        <Input label={t('admin.searchUsers')} leadingIcon={Search} value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
        <Button type="submit">{t('admin.search')}</Button>
      </form>
      <ul className="flex flex-col gap-2">
        {users?.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-3 rounded-lg bg-surface-sunken p-3">
            <div className="min-w-0 flex-1">
              <p className="font-bold">{u.name}</p>
              <p className="truncate text-sm text-ink-muted">
                {t('admin.userLine', { email: u.email, date: f.date(u.createdAt) })}
              </p>
            </div>
            {u.role === 'admin' && <Badge tone="accent">{t('admin.role.admin')}</Badge>}
            {u.disabledAt && <Badge tone="danger">{t('admin.disabled')}</Badge>}
            <Button size="sm" onClick={() => update(u.id, { role: u.role === 'admin' ? 'learner' : 'admin' })}>
              {u.role === 'admin' ? t('admin.makeLearner') : t('admin.makeAdmin')}
            </Button>
            <Button size="sm" variant={u.disabledAt ? 'secondary' : 'danger'} onClick={() => update(u.id, { disabled: !u.disabledAt })}>
              {u.disabledAt ? t('admin.enable') : t('admin.disable')}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function LessonEditor({ courses, onError }: { courses: AdminCourse[]; onError: (m: string) => void }) {
  const { t } = useTranslation();
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '');
  const course = courses.find((c) => c.id === courseId);
  const lessons =
    course?.modules.flatMap((m) =>
      m.lessons.map((l) => ({
        value: `${m.id}/${l.id}`,
        label: `${m.title} · ${l.title}`,
      })),
    ) ?? [];
  const [key, setKey] = useState('');
  const [json, setJson] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [version, setVersion] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const open = async (k: string) => {
    setKey(k);
    setSaved(false);
    if (!k) return;
    try {
      const r = await api<{
        content: unknown;
        contentVersion: number;
        mediaUrl: string | null;
      }>(`/admin/lessons/${courseId}/${k}`);
      setJson(JSON.stringify(r.content, null, 2));
      setMediaUrl(r.mediaUrl ?? '');
      setVersion(r.contentVersion);
    } catch (e) {
      onError(msg(e));
    }
  };

  const save = async () => {
    let content: unknown;
    try {
      content = JSON.parse(json);
      setParseError(null);
    } catch (e) {
      setParseError(String((e as Error).message));
      return;
    }
    try {
      const r = await api<{ contentVersion: number }>(`/admin/lessons/${courseId}/${key}`, { method: 'PUT', body: { content, mediaUrl: mediaUrl.trim() || null } });
      setVersion(r.contentVersion);
      setSaved(true);
    } catch (e) {
      onError(msg(e));
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          label={t('admin.col.course')}
          value={courseId}
          onChange={(e) => {
            setCourseId(e.target.value);
            setKey('');
            setJson('');
          }}
          options={courses.map((c) => ({ value: c.id, label: c.title }))}
        />
        <Select label={t('admin.lesson')} value={key} onChange={(e) => open(e.target.value)} options={[{ value: '', label: t('admin.pickLesson') }, ...lessons]} />
      </div>
      {key && (
        <>
          <Input label={t('admin.mediaUrl')} hint={t('admin.mediaHint')} value={mediaUrl} onChange={(e) => setMediaUrl(e.target.value)} inputMode="url" />
          <Textarea
            label={t('admin.content', { v: version ?? 0 })}
            value={json}
            onChange={(e) => setJson(e.target.value)}
            rows={18}
            spellCheck={false}
            className="font-mono [&_textarea]:font-mono [&_textarea]:text-xs"
            error={parseError ?? undefined}
          />
          <div className="flex items-center gap-3">
            <Button variant="primary" onClick={save}>
              {t('admin.save')}
            </Button>
            {saved && (
              <span role="status" className="text-success-strong">
                {t('admin.saved', { v: version })}
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function AiUsage({ onError }: { onError: (m: string) => void }) {
  const { t } = useTranslation();
  const f = useFormat();
  const [rows, setRows] = useState<UsageRow[] | null>(null);
  useEffect(() => {
    api<{ rows: UsageRow[] }>('/admin/ai-usage')
      .then((r) => setRows(r.rows))
      .catch((e) => onError(msg(e)));
  }, [onError]);
  if (rows && !rows.length) return <p className="text-ink-muted">{t('admin.noUsage')}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-left text-sm">
        <caption className="mb-2 text-left text-ink-muted">{t('admin.usageCaption')}</caption>
        <thead>
          <tr className="border-b border-line">
            {USAGE_COLS.map((k) => (
              <th key={k} scope="col" className="py-2 font-bold">
                {t(`admin.usage.${k}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows?.map((r, i) => (
            <tr key={i} className="border-b border-line/60 tabular-nums">
              <td className="py-2">{r.feature}</td>
              <td className="py-2">{r.provider}</td>
              <td className="py-2">{r.status}</td>
              <td className="py-2">{f.number(r.requests)}</td>
              <td className="py-2">{f.number(r.tokens)}</td>
              <td className="py-2">
                {f.number(r.costUsd, USD)}
              </td>
              <td className="py-2">{t('admin.ms', { n: f.number(r.p95LatencyMs) })}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Admin console. The server enforces the admin role on every /api/admin call; this check only hides the UI. */
export default function AdminPage() {
  const { t } = useTranslation();
  const online = useOnline();
  const { state } = useLearner();
  const [section, setSection] = useState<Section>('courses');
  const [courses, setCourses] = useState<AdminCourse[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isAdmin = state.account?.role === 'admin';

  const reload = useCallback(() => {
    api<{ courses: AdminCourse[] }>('/admin/courses')
      .then((r) => setCourses(r.courses))
      .catch((e) => setError(msg(e)));
  }, []);
  useEffect(() => {
    if (isAdmin && online) reload();
  }, [isAdmin, online, reload]);

  if (!isAdmin) return <EmptyState icon={Lock} title={t('admin.forbiddenTitle')} body={t('admin.forbiddenBody')} framed />;
  if (!online) return <EmptyState icon={Lock} title={t('admin.offlineTitle')} body={t('admin.offlineBody')} framed />;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('admin.title')} subtitle={t('admin.subtitle')} />
      {error && (
        <p role="alert" className="text-danger-strong">
          {error}
        </p>
      )}
      <Tabs
        idBase="admin"
        label={t('admin.title')}
        value={section}
        onChange={(s) => {
          setError(null);
          setSection(s);
        }}
        tabs={(['courses', 'users', 'lessons', 'ai'] as const).map((id) => ({
          id,
          label: t(`admin.tabs.${id}`),
        }))}
      />
      <Card role="tabpanel" id={panelId('admin', section)} aria-labelledby={tabId('admin', section)} className="flex flex-col gap-4">
        {section === 'courses' && (
          <>
            <Button size="sm" icon={RefreshCw} onClick={reload} className="self-end">
              {t('admin.refresh')}
            </Button>
            {courses && <Courses courses={courses} reload={reload} onError={setError} />}
          </>
        )}
        {section === 'users' && <Users onError={setError} />}
        {section === 'lessons' && courses && <LessonEditor courses={courses} onError={setError} />}
        {section === 'ai' && <AiUsage onError={setError} />}
      </Card>
    </div>
  );
}
