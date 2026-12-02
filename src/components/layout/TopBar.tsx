import { Link, useMatch } from 'react-router';
import { LanguageSwitcher } from './LanguageSwitcher';
import { useTranslation } from 'react-i18next';
import { Logo } from './Logo';
import { LiteModeIconButton } from './LiteModeToggle';
import { Avatar } from '../ui/Avatar';
import { useLearner } from '../../state/learner';

/** Mobile header (reference: MobileHome): logo on paper, Lite mode and the learner on the right. Scrolls away. */
export function TopBar() {
  const { t } = useTranslation();
  const { state } = useLearner();
  const name = state.account?.name ?? '';
  // Home gets a globe button so a first-time learner can switch language straight away.
  const onHome = useMatch('/home');
  return (
    <header className="md:hidden">
      <div className="flex min-h-16 items-center justify-between gap-2 px-4 pt-3">
        <Logo />
        <div className="flex items-center gap-2">
          {onHome && <LanguageSwitcher variant="icon" />}
          <LiteModeIconButton />
          {name && (
            <Link to="/profile" aria-label={t('nav.profileCard', { name })} className="rounded-full">
              <Avatar name={name} tone="paper" size="bar" />
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
