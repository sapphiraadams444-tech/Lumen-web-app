import { useId, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  Bell,
  ChevronRight,
  Download,
  Feather,
  Flame,
  Globe,
  LifeBuoy,
  LogOut,
  Move,
  RotateCcw,
  Target,
  UserRound,
  Wifi,
  type IconComponent,
  Flask,
  Brain,
  Wrench,
} from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { Modal } from '../../components/ui/Dialog';
import { Switch } from '../../components/ui/Switch';
import { useToast } from '../../components/ui/Toast';
import { PageHeader } from '../../components/layout/PageHeader';
import { LiteModeSwitch } from '../../components/layout/LiteModeToggle';
import { LanguageSwitcher, useLanguage } from '../../components/layout/LanguageSwitcher';
import { LANGUAGE_NAMES } from '../../i18n/languages';
import { useFormat } from '../../i18n/format';
import { useLearner } from '../../state/learner';
import { useSettings } from '../../state/settings';
import { courseProgress } from '../../lib/progress';
import { getCourse } from '../../data/courses';
import { cn } from '../../lib/cn';
import { useServerConfig } from '../../lib/config';
import { PrivacyControls, SyncStatusRow } from './PrivacyGroup';
import { ShieldCheck } from '../../components/ui/icons';

/**
 * A settings group (reference: the settings layout the learner shared): icon + title over a
 * hairline, content indented under the title so each group reads as one block.
 */
function Group({ id, icon: Icon, title, children, className }: { id: string; icon: IconComponent; title: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn('flex scroll-mt-20 flex-col gap-3', className)}>
      <h2 id={`${id}-title`} className="flex items-center gap-3 border-b border-line pb-3 text-base font-bold">
        <Icon aria-hidden className="h-5 w-5 shrink-0 text-ink-muted" />
        {title}
      </h2>
      <div className="flex flex-col gap-1 md:pl-8">{children}</div>
    </section>
  );
}

/** One label/value pair in the account block. */
function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-xs font-semibold text-ink-muted">{label}</dt>
      <dd className="break-words font-semibold text-ink">{children}</dd>
    </div>
  );
}

/** A row that goes somewhere (Downloads, Help): same rhythm as the switches. */
function LinkRow({ to, icon: Icon, label, hint }: { to: string; icon: IconComponent; label: string; hint: string }) {
  return (
    <Link to={to} className="flex min-h-12 items-center gap-4 rounded-md py-2 transition-colors duration-fast hover:bg-surface-sunken">
      <Icon aria-hidden className="h-5 w-5 shrink-0 text-ink-secondary" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{label}</span>
        <span className="block text-sm text-ink-muted">{hint}</span>
      </span>
      <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-ink-muted" />
    </Link>
  );
}

const GOALS = [null, 1, 3, 5] as const;

/**
 * Profile and settings in one white sheet: the account across the top, then settings groups in
 * two columns (one on phones): Learning · Notifications, Data and downloads · Accessibility,
 * Help · Demo. One quiet primary-free page: every control saves as you go.
 */
export default function ProfilePage() {
  const { t } = useTranslation();
  const f = useFormat();
  const navigate = useNavigate();
  const toast = useToast();
  const accountId = useId();
  const { state, logOut, resetDemo, setWeeklyGoal } = useLearner();
  const { settings, update, reset: resetSettings } = useSettings();
  const [confirmReset, setConfirmReset] = useState(false);
  const { language } = useLanguage();
  const config = useServerConfig();
  const isDemoAccount = Boolean(config.demo && state.account?.email === config.demo.email);
  const name = state.account?.name ?? '';

  const enrolments = Object.values(state.enrolments);
  const completedCount = enrolments.filter((e) => {
    const c = getCourse(e.courseId);
    return c && courseProgress(c, e.completedLessons).complete;
  }).length;
  const downloads = Object.values(state.downloads);
  const downloadMb = downloads.reduce((n, d) => n + d.sizeMb, 0);
  const logOutNow = () => {
    void logOut().then(() => navigate('/', { replace: true }));
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('profile.title')} />

      <div className="flex flex-col gap-10 rounded-xl bg-surface p-5 md:p-8">
        {/* Language is the first row on every screen size: it changes how everything else reads. */}
        <section aria-labelledby="language-title" className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg bg-surface-sunken p-4">
          <Globe aria-hidden className="h-6 w-6 shrink-0 text-ink" />
          <div className="min-w-0 flex-1 basis-48">
            <h2 id="language-title" className="text-sm font-bold text-ink-muted">
              {t('language.label')}
            </h2>
            <p lang={language} className="font-display text-lg font-extrabold">
              {LANGUAGE_NAMES[language].name}
            </p>
            <p className="text-sm text-ink-muted">{t('language.interfaceNote')}</p>
          </div>
          <LanguageSwitcher variant="row" />
        </section>

        {/* Account: who you are and what you've done, with the way out on the right. */}
        <section aria-labelledby={accountId} className="flex flex-col gap-5">
          <h2 id={accountId} className="flex items-center gap-3 border-b border-line pb-3 text-base font-bold">
            <UserRound aria-hidden className="h-5 w-5 shrink-0 text-ink-muted" />
            {t('profile.accountTitle')}
          </h2>
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:pl-8">
            <div className="flex items-center gap-4 md:w-56 md:shrink-0 md:flex-col md:text-center">
              <Avatar name={name} size="lg" className="md:h-24 md:w-24 md:text-2xl" />
              <div className="min-w-0">
                <p className="font-display text-xl font-extrabold tracking-tight">{name}</p>
                <p className="text-sm text-ink-muted">{t('profile.role')}</p>
              </div>
            </div>
            <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-3">
              <Detail label={t('profile.fields.name')}>{name}</Detail>
              <div className="col-span-2 lg:col-span-2">
                <Detail label={t('profile.fields.email')}>{state.account?.email}</Detail>
              </div>
              <Detail label={t('profile.stats.courses')}>{enrolments.length - completedCount}</Detail>
              <Detail label={t('profile.stats.completed')}>{completedCount}</Detail>
              <Detail label={t('profile.stats.streak')}>
                <span className="inline-flex items-center gap-1">
                  <Flame aria-hidden filled className="h-4 w-4 text-ink" />
                  {t('dashboard.streak.big', { count: state.streakDays })}
                </span>
              </Detail>
            </dl>
            <div className="flex flex-col gap-2 md:w-48 md:shrink-0">
              <Button variant="danger" icon={LogOut} onClick={logOutNow} fullWidth>
                {t('profile.logout')}
              </Button>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-x-12 gap-y-10 lg:grid-cols-2">
          <Group id="learning" icon={Target} title={t('settings.sections.learning')}>
            <fieldset className="flex flex-col gap-3 py-2">
              <legend className="mb-1 font-semibold">{t('settings.weeklyGoal.label')}</legend>
              <p className="text-sm text-ink-muted">{t('settings.weeklyGoal.hint')}</p>
              <div className="flex flex-wrap gap-2">
                {GOALS.map((g) => (
                  <Chip key={g ?? 'none'} selected={state.weeklyGoalHours === g} onClick={() => setWeeklyGoal(g)}>
                    {g === null ? t('settings.weeklyGoal.none') : t('onboarding.goal.hours', { count: g })}
                  </Chip>
                ))}
              </div>
            </fieldset>
            <LinkRow to="/labs" icon={Flask} label={t('nav.labs')} hint={t('labs.subtitle')} />
            <LinkRow to="/learning-profile" icon={Brain} label={t('labs.memory.title')} hint={t('labs.memory.body')} />
            {state.account?.role === 'admin' && <LinkRow to="/admin" icon={Wrench} label={t('admin.title')} hint={t('admin.subtitle')} />}
          </Group>

          <Group id="notifications" icon={Bell} title={t('settings.sections.notifications')}>
            <Switch
              compact
              label={t('settings.notifications.deadlines')}
              description={t('settings.notifications.deadlinesHint')}
              checked={settings.notifications.deadlines}
              onChange={(v) => update({ notifications: { ...settings.notifications, deadlines: v } })}
            />
            <Switch
              compact
              label={t('settings.notifications.weeklyGoal')}
              description={t('settings.notifications.weeklyGoalHint')}
              checked={settings.notifications.weeklyGoal}
              onChange={(v) => update({ notifications: { ...settings.notifications, weeklyGoal: v } })}
            />
            <Switch
              compact
              label={t('settings.notifications.newCourses')}
              description={t('settings.notifications.newCoursesHint')}
              checked={settings.notifications.newCourses}
              onChange={(v) => update({ notifications: { ...settings.notifications, newCourses: v } })}
            />
            <p className="pt-2 text-xs text-ink-muted">{t('settings.notifications.mockNote')}</p>
          </Group>

          <Group id="data" icon={Feather} title={t('settings.sections.data')}>
            <LiteModeSwitch compact />
            <Switch
              compact
              icon={Wifi}
              label={t('settings.wifiOnly.label')}
              description={t('settings.wifiOnly.hint')}
              checked={settings.wifiOnlyDownloads}
              onChange={(v) => update({ wifiOnlyDownloads: v })}
            />
            <SyncStatusRow />
            <LinkRow
              to="/downloads"
              icon={Download}
              label={t('settings.downloads.label')}
              hint={t('downloads.summary', { count: downloads.length, size: f.decimal(downloadMb) })}
            />
          </Group>

          <Group id="motion" icon={Move} title={t('settings.sections.motion')}>
            <Switch
              compact
              label={t('settings.motion.label')}
              description={t('settings.motion.hint')}
              checked={settings.motion === 'reduce'}
              onChange={(v) => update({ motion: v ? 'reduce' : 'system' })}
            />
          </Group>

          <Group id="privacy" icon={ShieldCheck} title={t('privacy.title')}>
            <PrivacyControls />
          </Group>

          <Group id="help" icon={LifeBuoy} title={t('settings.sections.help')}>
            <LinkRow to="/help" icon={LifeBuoy} label={t('nav.help')} hint={t('settings.help.hint')} />
          </Group>

          {isDemoAccount && (
          <Group id="demo" icon={RotateCcw} title={t('profile.demoTitle')}>
            <p className="text-sm text-ink-muted">{t('profile.resetHint')}</p>
            <div className="pt-2">
              <Button icon={RotateCcw} onClick={() => setConfirmReset(true)}>
                {t('profile.reset')}
              </Button>
            </div>
          </Group>
          )}
        </div>
      </div>

      <p className="text-center text-xs text-ink-muted">{t('settings.about')}</p>

      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title={t('profile.resetConfirm.title')}
        footer={
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button onClick={() => setConfirmReset(false)}>{t('profile.resetConfirm.cancel')}</Button>
            <Button
              variant="primary"
              onClick={() => {
                setConfirmReset(false);
                resetDemo()
                  .then(() => {
                    resetSettings();
                    toast.show({ tone: 'success', message: t('profile.resetConfirm.done') });
                    navigate('/home');
                  })
                  .catch(() => toast.show({ tone: 'danger', message: t('privacy.needsInternet') }));
              }}
            >
              {t('profile.resetConfirm.confirm')}
            </Button>
          </div>
        }
      >
        <p className="text-ink-secondary">{t('profile.resetConfirm.body')}</p>
      </Modal>
    </div>
  );
}
