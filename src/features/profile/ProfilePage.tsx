import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Bell, ChevronRight, Download, Flame, LifeBuoy, LogOut, Move, RotateCcw, Wifi } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Chip } from '../../components/ui/Chip';
import { Modal } from '../../components/ui/Dialog';
import { Switch } from '../../components/ui/Switch';
import { useToast } from '../../components/ui/Toast';
import { LiteModeSwitch } from '../../components/layout/LiteModeToggle';
import { useFormat } from '../../i18n/format';
import { useLearner } from '../../state/learner';
import { useSettings } from '../../state/settings';
import { courseProgress } from '../../lib/progress';
import { getCourse } from '../../data/courses';

function SettingsSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <Card as="section" aria-labelledby={`${id}-title`} id={id} padding="sm" className="flex scroll-mt-20 flex-col gap-1">
      <h2 id={`${id}-title`} className="px-2 pb-2 text-base font-bold">
        {title}
      </h2>
      {children}
    </Card>
  );
}

const GOALS = [null, 1, 3, 5] as const;

/**
 * Profile & Settings (one page). Sections, in order:
 * Learning → Data & downloads → Notifications → Motion → Help → Account & demo.
 */
export default function ProfilePage() {
  const { t } = useTranslation();
  const f = useFormat();
  const navigate = useNavigate();
  const toast = useToast();
  const { state, logOut, resetDemo, setWeeklyGoal } = useLearner();
  const { settings, update, reset: resetSettings } = useSettings();
  const [confirmReset, setConfirmReset] = useState(false);
  const name = state.account?.name ?? '';

  const enrolments = Object.values(state.enrolments);
  const completedCount = enrolments.filter((e) => {
    const c = getCourse(e.courseId);
    return c && courseProgress(c, e.completedLessons).complete;
  }).length;
  const downloads = Object.values(state.downloads);
  const downloadMb = downloads.reduce((n, d) => n + d.sizeMb, 0);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <h1 className="text-2xl md:text-3xl">{t('profile.title')}</h1>

      <Card className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <Avatar name={name} size="lg" />
          <div className="min-w-0">
            <p className="text-lg font-bold">{name}</p>
            <p className="break-all text-sm text-ink-muted">{state.account?.email}</p>
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-2 border-t border-line pt-4 text-center">
          <div>
            <dt className="text-xs text-ink-muted">{t('profile.stats.courses')}</dt>
            <dd className="text-xl font-bold">{enrolments.length - completedCount}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">{t('profile.stats.completed')}</dt>
            <dd className="text-xl font-bold">{completedCount}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">{t('profile.stats.streak')}</dt>
            <dd className="inline-flex items-center gap-1 text-xl font-bold">
              <Flame aria-hidden className="h-5 w-5 text-accent" />
              {state.streakDays}
            </dd>
          </div>
        </dl>
      </Card>

      <SettingsSection id="learning" title={t('settings.sections.learning')}>
        {/* PHASE 6: the "Language" row goes here, first in this section (above the weekly goal). */}
        <fieldset className="flex flex-col gap-3 px-2 py-2">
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
      </SettingsSection>

      <SettingsSection id="data" title={t('settings.sections.data')}>
        <LiteModeSwitch className="px-2" />
        <Switch
          className="px-2"
          icon={Wifi}
          label={t('settings.wifiOnly.label')}
          description={t('settings.wifiOnly.hint')}
          checked={settings.wifiOnlyDownloads}
          onChange={(v) => update({ wifiOnlyDownloads: v })}
        />
        <Link
          to="/learning?tab=downloads"
          className="flex min-h-12 items-center gap-4 rounded-md px-2 py-2 hover:bg-surface-sunken/60"
        >
          <Download aria-hidden className="h-5 w-5 shrink-0 text-ink-secondary" />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{t('settings.downloads.label')}</span>
            <span className="block text-sm text-ink-muted">
              {t('downloads.summary', { count: downloads.length, size: f.decimal(downloadMb) })}
            </span>
          </span>
          <ChevronRight aria-hidden className="h-5 w-5 text-ink-muted" />
        </Link>
      </SettingsSection>

      <SettingsSection id="notifications" title={t('settings.sections.notifications')}>
        <p className="flex items-start gap-2 px-2 pb-1 text-sm text-ink-muted">
          <Bell aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          {t('settings.notifications.mockNote')}
        </p>
        <Switch
          className="px-2"
          label={t('settings.notifications.deadlines')}
          description={t('settings.notifications.deadlinesHint')}
          checked={settings.notifications.deadlines}
          onChange={(v) => update({ notifications: { ...settings.notifications, deadlines: v } })}
        />
        <Switch
          className="px-2"
          label={t('settings.notifications.weeklyGoal')}
          description={t('settings.notifications.weeklyGoalHint')}
          checked={settings.notifications.weeklyGoal}
          onChange={(v) => update({ notifications: { ...settings.notifications, weeklyGoal: v } })}
        />
        <Switch
          className="px-2"
          label={t('settings.notifications.newCourses')}
          description={t('settings.notifications.newCoursesHint')}
          checked={settings.notifications.newCourses}
          onChange={(v) => update({ notifications: { ...settings.notifications, newCourses: v } })}
        />
      </SettingsSection>

      <SettingsSection id="motion" title={t('settings.sections.motion')}>
        <Switch
          className="px-2"
          icon={Move}
          label={t('settings.motion.label')}
          description={t('settings.motion.hint')}
          checked={settings.motion === 'reduce'}
          onChange={(v) => update({ motion: v ? 'reduce' : 'system' })}
        />
      </SettingsSection>

      <SettingsSection id="help" title={t('settings.sections.help')}>
        <Link to="/help" className="flex min-h-12 items-center gap-4 rounded-md px-2 py-2 hover:bg-surface-sunken/60">
          <LifeBuoy aria-hidden className="h-5 w-5 shrink-0 text-ink-secondary" />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{t('nav.help')}</span>
            <span className="block text-sm text-ink-muted">{t('settings.help.hint')}</span>
          </span>
          <ChevronRight aria-hidden className="h-5 w-5 text-ink-muted" />
        </Link>
      </SettingsSection>

      <SettingsSection id="account" title={t('profile.accountTitle')}>
        <p className="px-2 text-sm text-ink-muted">{t('profile.resetHint')}</p>
        <div className="flex flex-col gap-3 px-2 pt-2 sm:flex-row">
          <Button icon={RotateCcw} onClick={() => setConfirmReset(true)}>
            {t('profile.reset')}
          </Button>
          <Button
            variant="danger"
            icon={LogOut}
            onClick={() => {
              logOut();
              navigate('/', { replace: true });
            }}
          >
            {t('profile.logout')}
          </Button>
        </div>
      </SettingsSection>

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
                resetDemo();
                resetSettings();
                setConfirmReset(false);
                toast.show({ tone: 'success', message: t('profile.resetConfirm.done') });
                navigate('/home');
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
