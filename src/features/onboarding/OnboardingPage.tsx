import { useEffect, useId, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { ArrowLeft, ArrowRight } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/Button';
import { StepIndicator } from '../../components/ui/StepIndicator';
import { Logo } from '../../components/layout/Logo';
import { LiteModePill } from '../../components/layout/LiteModeToggle';
import { useToast } from '../../components/ui/Toast';
import { useLearner } from '../../state/learner';
import { readJSON, removeKey, writeJSON } from '../../state/storage';
import { ONBOARDING_STEPS, type OnboardingDraft } from './steps.config';

const DRAFT_KEY = 'onboarding-draft';

/** Renders whichever step the URL names; everything comes from ONBOARDING_STEPS. */
export default function OnboardingPage() {
  const { t } = useTranslation();
  const { stepId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { state, completeOnboarding } = useLearner();
  const headingId = useId();
  const [draft, setDraftState] = useState<OnboardingDraft>(() =>
    readJSON(DRAFT_KEY, { interests: [], weeklyGoalHours: null }, 'session'),
  );
  useEffect(() => writeJSON(DRAFT_KEY, draft, 'session'), [draft]);

  const index = ONBOARDING_STEPS.findIndex((s) => s.id === stepId);
  if (index === -1) return <Navigate to={`/onboarding/${ONBOARDING_STEPS[0].id}`} replace />;

  const step = ONBOARDING_STEPS[index];
  const isLast = index === ONBOARDING_STEPS.length - 1;
  const setDraft = (fn: (d: OnboardingDraft) => OnboardingDraft) => setDraftState(fn);

  const finish = (skipped: boolean) => {
    completeOnboarding(draft);
    removeKey(DRAFT_KEY, 'session');
    toast.show({
      tone: 'success',
      message: skipped ? t('onboarding.toastSkipped') : t('onboarding.toastDone', { name: state.account?.name ?? '' }),
    });
    navigate('/home', { replace: true });
  };

  return (
    <div className="flex flex-1 flex-col">
      {/* Slim header (references: OnboardingInterests, OnboardingGoal): where you are, and a way to skip. */}
      <div className="px-3 pt-3 md:px-5 md:pt-5">
        <header className="mx-auto flex min-h-16 max-w-content flex-wrap items-center gap-x-6 gap-y-2 rounded-lg bg-surface px-4 py-2">
          <Logo to={null} />
          <StepIndicator
            variant="compact"
            steps={ONBOARDING_STEPS.map((s) => t(`onboarding.steps.${s.id}`))}
            current={index}
            className="order-last w-full sm:order-none sm:w-56"
          />
          <div className="ml-auto flex items-center gap-2">
            <Button variant="tertiary" size="sm" onClick={() => finish(true)}>
              {t('onboarding.skip')}
            </Button>
            <LiteModePill className="hidden md:inline-flex" />
          </div>
        </header>
      </div>
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-8 md:py-12">

      <form
        aria-labelledby={headingId}
        onSubmit={(e) => {
          e.preventDefault();
          if (isLast) finish(false);
          else navigate(`/onboarding/${ONBOARDING_STEPS[index + 1].id}`);
        }}
        className="flex flex-col gap-8"
      >
        <step.Component draft={draft} setDraft={setDraft} headingId={headingId} />

        <div className="flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:items-center">
          {index > 0 && (
            <Button variant="tertiary" icon={ArrowLeft} onClick={() => navigate(`/onboarding/${ONBOARDING_STEPS[index - 1].id}`)}>
              {t('onboarding.back')}
            </Button>
          )}
          <Button type="submit" variant="primary" size="lg" iconEnd={ArrowRight} className="sm:ml-auto">
            {isLast ? t('onboarding.finish') : t('onboarding.next')}
          </Button>
        </div>
      </form>
    </div>
    </div>
  );
}
