import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AlertTriangle, Languages, Loader, Move, Wrench, WifiOff } from '../ui/icons';
import { useTranslation } from 'react-i18next';
import { Modal } from '../ui/Dialog';
import { Switch } from '../ui/Switch';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { LiteModeSwitch } from '../layout/LiteModeToggle';
import { useDev } from '../../state/dev';
import { useLearner } from '../../state/learner';
import { useSettings } from '../../state/settings';
import { useAssistant } from '../../state/assistant';
import { getCourse } from '../../data/courses';
import { allLessons } from '../../lib/progress';

/** Every route and state worth a screenshot for the case study. Keys live in dev.jump.*. */
const JUMPS = [
  { id: 'home', to: '/home' },
  { id: 'homeAssistant', to: '/home?assistant=open' },
  { id: 'explore', to: '/explore?level=beginner' },
  { id: 'exploreEmpty', to: '/explore?q=astrophysics' },
  { id: 'course', to: '/courses/data-analysis-beginners' },
  { id: 'enrolConfirm', to: '/enrol/ui-design-foundations/confirm' },
  { id: 'enrolPay', to: '/enrol/ui-design-foundations/pay' },
  { id: 'paymentFailed', to: '/enrol/ui-design-foundations/pay?state=failed' },
  { id: 'lessonVideo', to: '/learn/python-basics/m4/w4l1' },
  { id: 'lessonQuiz', to: '/learn/python-basics/m4/w4l2' },
  { id: 'lessonReading', to: '/learn/python-basics/m5/w5l2' },
  { id: 'dashboard', to: '/learning' },
  { id: 'downloads', to: '/downloads' },
  { id: 'progress', to: '/learning/python-basics' },
  { id: 'achievements', to: '/achievements' },
  { id: 'certificate', to: '/certificates/LMN-2026-48213' },
  { id: 'help', to: '/help' },
  { id: 'profile', to: '/profile' },
  { id: 'styleguide', to: '/styleguide' },
  { id: 'notFound', to: '/this-page-does-not-exist' },
] as const;

/**
 * Hidden dev panel (?dev=1): toggle offline/loading/error/long-text/Lite/motion,
 * load demo states, and jump to every screen for screenshots.
 */
export function DevPanel() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const { flags, setFlag } = useDev();
  const { settings, update: updateSettings } = useSettings();
  const learner = useLearner();
  const assistant = useAssistant();
  if (!flags.panel) return null;

  const finishDataCourse = () => {
    const course = getCourse('data-analysis-beginners')!;
    learner.enrol(course.id, 'free');
    for (const l of allLessons(course)) learner.completeLesson(course.id, l.key);
    setOpen(false);
    navigate(`/learning/${course.id}/complete`);
  };

  const done = (message: string) => {
    toast.show({ tone: 'success', message });
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('dev.open')}
        className="fixed left-4 z-fab flex h-12 items-center gap-2 rounded-full bg-ink px-4 text-sm font-semibold text-ink-inverse shadow-raised"
        style={{ bottom: 'calc(var(--bottom-nav-h, 0px) + var(--action-bar-h, 0px) + 16px)' }}
      >
        <Wrench aria-hidden className="h-4 w-4" />
        {t('dev.short')}
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title={t('dev.title')}>
        <div className="flex flex-col gap-6">
          <section className="flex flex-col">
            <h3 className="mb-1 text-sm font-bold text-ink-muted">{t('dev.sections.states')}</h3>
            <Switch icon={WifiOff} label={t('dev.offline')} checked={flags.simulateOffline} onChange={(v) => setFlag('simulateOffline', v)} />
            <Switch icon={Loader} label={t('dev.loading')} description={t('dev.loadingHint')} checked={flags.forceLoading} onChange={(v) => setFlag('forceLoading', v)} />
            <Switch icon={AlertTriangle} label={t('dev.error')} description={t('dev.errorHint')} checked={flags.forceError} onChange={(v) => setFlag('forceError', v)} />
          </section>

          <section className="flex flex-col">
            <h3 className="mb-1 text-sm font-bold text-ink-muted">{t('dev.sections.display')}</h3>
            <Switch icon={Languages} label={t('styleguide.controls.longText')} checked={flags.pseudoLocale} onChange={(v) => setFlag('pseudoLocale', v)} />
            <LiteModeSwitch />
            <Switch
              icon={Move}
              label={t('settings.motion.label')}
              checked={settings.motion === 'reduce'}
              onChange={(v) => updateSettings({ motion: v ? 'reduce' : 'system' })}
            />
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-bold text-ink-muted">{t('dev.sections.data')}</h3>
            <Button
              size="sm"
              onClick={() => {
                learner
                  .resetDemo()
                  .then(() => done(t('dev.done.amina')))
                  .catch(() => toast.show({ tone: 'danger', message: t('dev.demoUnavailable') }));
              }}
            >
              {t('dev.amina')}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                // A real throwaway account on this server (dev panel only).
                const tag = Math.random().toString(36).slice(2, 10);
                learner
                  .logOut()
                  .then(() => learner.signUp({ name: 'Tunde', email: `tunde.${tag}@example.com`, password: `dev-${tag}-${tag}` }))
                  .then(() => {
                    learner.completeOnboarding({ interests: ['tech-data', 'career'], weeklyGoalHours: 3 });
                    done(t('dev.done.newLearner'));
                  })
                  .catch(() => toast.show({ tone: 'danger', message: t('auth.server.generic') }));
              }}
            >
              {t('dev.newLearner')}
            </Button>
            <Button size="sm" onClick={finishDataCourse}>
              {t('dev.finishCourse')}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                assistant.clear();
                done(t('dev.done.chat'));
              }}
            >
              {t('dev.clearChat')}
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                void learner.logOut().then(() => {
                  setOpen(false);
                  navigate('/');
                });
              }}
            >
              {t('dev.landing')}
            </Button>
          </section>

          <nav aria-label={t('dev.sections.jump')} className="flex flex-col gap-2">
            <h3 className="text-sm font-bold text-ink-muted">{t('dev.sections.jump')}</h3>
            <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {JUMPS.map((j) => (
                <li key={j.id}>
                  <Link
                    to={j.to}
                    onClick={() => setOpen(false)}
                    className="flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-accent-strong hover:bg-accent-soft"
                  >
                    {t(`dev.jump.${j.id}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <Button
            variant="tertiary"
            size="sm"
            onClick={() => {
              setFlag('panel', false);
              setOpen(false);
            }}
          >
            {t('dev.hide')}
          </Button>
        </div>
      </Modal>
    </>
  );
}
