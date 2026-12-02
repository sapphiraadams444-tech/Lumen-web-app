import type { ComponentType } from 'react';
import type { CategoryId } from '../../data/types';
import { GoalStep, InterestsStep, LanguageStep } from './steps';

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

export type OnboardingStepId = 'language' | 'interests' | 'goal';

/**
 * Onboarding is a config array: order here = order on screen = "Step X of Y".
 * Language comes first so everything after it is already in the learner's language.
 */
export const ONBOARDING_STEPS: ReadonlyArray<{ id: OnboardingStepId; Component: ComponentType<StepProps> }> = [
  { id: 'language', Component: LanguageStep },
  { id: 'interests', Component: InterestsStep },
  { id: 'goal', Component: GoalStep },
];
