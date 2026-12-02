import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useLearner } from '../../state/learner';
import { useToast } from '../ui/Toast';
import { evaluateBadges } from '../../lib/badges';

/**
 * Announces a badge the moment it unlocks ("Badge unlocked: Night Owl").
 * The first evaluation after sign-in is the baseline, so seeded badges stay quiet.
 */
export function BadgeWatcher() {
  const { t } = useTranslation();
  const toast = useToast();
  const { state } = useLearner();
  const known = useRef<Set<string> | null>(null);
  const account = state.account?.email ?? null;
  const lastAccount = useRef<string | null>(account);

  useEffect(() => {
    const unlocked = evaluateBadges(state).filter((b) => b.unlocked).map((b) => b.id);
    if (known.current === null || lastAccount.current !== account) {
      known.current = new Set(unlocked);
      lastAccount.current = account;
      return;
    }
    for (const id of unlocked) {
      if (!known.current.has(id)) {
        known.current.add(id);
        toast.show({ tone: 'success', message: t('badges.unlockedToast', { name: t(`badges.${id}.name`) }) });
      }
    }
  }, [state, account, t, toast]);

  return null;
}
