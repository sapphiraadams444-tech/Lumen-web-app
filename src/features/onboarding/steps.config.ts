import type { ComponentType } from 'react';
import type { CategoryId } from '../../data/types';
import { GoalStep, InterestsStep } from './steps';

export interface OnboardingDraft {
  interests: CategoryId[];
  weeklyGoalHours: number | null;
}

export interface StepProps {
  draft: OnboardingDraft;
  setDraft: (fn: (d: OnboardingDraft) => OnboardingDraft) => void;
  /** id of the heading the step renders, so the page can label the form. */
  headingId: string;
}

export type OnboardingStepId = 'interests' | 'goal';

/**
 * Onboarding is a config array: order here = order on screen = "Step X of Y".
 * PHASE 6: prepend { id: 'language', Component: LanguageStep } and add its
 * label key (onboarding.steps.language.label). No other code changes.
 */
export const ONBOARDING_STEPS: ReadonlyArray<{ id: OnboardingStepId; Component: ComponentType<StepProps> }> = [
  { id: 'interests', Component: InterestsStep },
  { id: 'goal', Component: GoalStep },
];
