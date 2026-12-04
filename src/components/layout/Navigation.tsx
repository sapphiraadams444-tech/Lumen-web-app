import { useState } from 'react';
import { NavLink, useLocation, useMatch } from 'react-router';
import { ChevronRight, LifeBuoy, Settings, SquaresFour } from '../ui/icons';
import type { IconComponent } from '../ui/icons';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/cn';
import { usePublishHeight } from '../../hooks/usePublishHeight';
import { useLearner } from '../../state/learner';
import { BOTTOM_ITEMS, HELP_PATH, MORE_ITEMS, SIDE_ITEMS } from './nav.config';
import { BottomSheet } from '../ui/Dialog';
import { Logo, LogoMark } from './Logo';
import { Avatar } from '../ui/Avatar';

/*
 * Navigation by width, all driven by nav.config:
 *   < 768    BottomNav: white, four labelled tabs in thumb reach (Amina, Tunde) + More (a sheet with the rest).
 *   768–1023 NavRail: 72px dark icon rail floating in the page gutter.
 *   ≥ 1024   Sidebar: 236px dark tile with Downloads top level, Settings and the profile row.
 * Support lives in Ask Lumen (always one tap away) and Help, reached from Profile and Settings.
 * Active = indigo pill + filled icon + bold label + aria-current, never colour alone.
 */

/** Bottom nav: white bar, pale indigo pill behind the active icon. */
const tabClass = (isActive: boolean) =>
  cn(
    'flex min-h-16 w-full flex-col items-center justify-start gap-1 px-1 pb-2 pt-2 text-center text-xs leading-4',
    isActive ? 'font-bold text-accent' : 'font-normal text-ink-muted',
  );
const pill = (isActive: boolean) => cn('flex h-8 w-full max-w-14 items-center justify-center rounded-full transition-colors duration-fast', isActive && 'bg-accent-soft');

export function BottomNav() {
  const { t } = useTranslation();
  const ref = usePublishHeight<HTMLElement>('--bottom-nav-h');
  const { pathname } = useLocation();
  // The sheet is open only on the page it was opened from, so following a link in it closes it.
  const [moreOn, setMoreOn] = useState<string | null>(null);
  const more = moreOn === pathname;
  const setMore = (open: boolean) => setMoreOn(open ? pathname : null);
  // Course details on phones swaps the nav for its sticky fee + Enrol bar (reference: MobileCourse).
  const onCourse = useMatch('/courses/:courseId');
  if (onCourse) return null;
  const inMore = MORE_ITEMS.some(({ to }) => pathname === to || pathname.startsWith(`${to}/`));
  return (
    <nav ref={ref} aria-label={t('nav.label')} className="fixed inset-x-0 bottom-0 z-nav border-t border-line bg-surface pb-safe md:hidden">
      <ul className="flex px-1">
        {BOTTOM_ITEMS.map(({ id, to, icon: Icon }) => (
          <li key={id} className="min-w-0 flex-1">
            <NavLink to={to} data-focus-inset className={({ isActive }) => tabClass(isActive)}>
              {({ isActive }) => (
                <>
                  <span className={pill(isActive)}>
                    <Icon aria-hidden className="h-6 w-6" filled={isActive} />
                  </span>
                  <span className="max-w-full [overflow-wrap:normal]">{t(`nav.short.${id}`)}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
        <li className="min-w-0 flex-1">
          <button
            type="button"
            data-focus-inset
            aria-haspopup="dialog"
            aria-expanded={more}
            aria-current={inMore ? 'page' : undefined}
            onClick={() => setMore(true)}
            className={tabClass(inMore)}
          >
            <span className={pill(inMore)}>
              <SquaresFour aria-hidden className="h-6 w-6" filled={inMore} />
            </span>
            <span className="max-w-full [overflow-wrap:normal]">{t('nav.short.more')}</span>
          </button>
        </li>
      </ul>
      <BottomSheet open={more} onClose={() => setMore(false)} title={t('nav.moreTitle')}>
        <ul className="-mx-2 flex flex-col pb-safe">
          {MORE_ITEMS.map(({ labelKey, to, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                onClick={() => setMore(false)}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-14 items-center gap-4 rounded-md px-3 text-base',
                    isActive ? 'bg-accent-soft font-bold text-accent' : 'font-semibold text-ink hover:bg-surface-sunken',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon aria-hidden className="h-6 w-6 shrink-0" filled={isActive} />
                    <span className="min-w-0 flex-1">{t(`nav.${labelKey}`)}</span>
                    <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-ink-muted" />
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </BottomSheet>
    </nav>
  );
}

const sideItem = 'flex min-h-12 items-center gap-3 rounded-md px-3.5 text-base transition-colors duration-fast';
const sideState = ({ isActive }: { isActive: boolean }) =>
  cn(sideItem, isActive ? 'bg-accent font-bold text-ink-inverse' : 'font-semibold text-sidebar-text hover:bg-sidebar-hover hover:text-ink-inverse');

function SideLink({ to, label, icon: Icon, end }: { to: string; label: string; icon: IconComponent; end?: boolean }) {
  return (
    <NavLink to={to} end={end} className={sideState}>
      {({ isActive }) => (
        <>
          <Icon aria-hidden className="h-5 w-5 shrink-0" filled={isActive} />
          <span className="min-w-0">{label}</span>
        </>
      )}
    </NavLink>
  );
}

/** Desktop: a dark tile floating in the page gutter (reference: Main.dc.html). */
export function Sidebar() {
  const { t } = useTranslation();
  const { state } = useLearner();
  const name = state.account?.name ?? '';

  return (
    <nav
      aria-label={t('nav.label')}
      className="scrollbar-none fixed bottom-5 left-5 top-5 z-nav hidden w-sidebar [&_a:focus-visible]:outline-accent-muted flex-col gap-1 overflow-y-auto rounded-xl bg-sidebar px-3.5 py-5 lg:flex"
    >
      <Logo inverse className="mb-5 px-3" />
      <ul className="flex flex-col gap-1">
        {SIDE_ITEMS.map(({ id, to, icon }) => (
          <li key={id}>
            <SideLink to={to} label={t(`nav.${id}`)} icon={icon} />
          </li>
        ))}
      </ul>

      <div className="flex-1" />

      <ul className="flex flex-col gap-1">
        <li>
          <SideLink to={HELP_PATH} label={t('nav.advisor')} icon={LifeBuoy} />
        </li>
        <li>
          <SideLink to="/settings" label={t('nav.settings')} icon={Settings} end />
        </li>
      </ul>

      {name && (
        <NavLink
          to="/profile"
          aria-label={t('nav.profileCard', { name })}
          className={({ isActive }) =>
            cn(
              'mt-2 flex min-h-12 items-center gap-3 border-t border-sidebar-line px-3 pt-3.5 text-sm font-semibold text-ink-inverse hover:underline',
              isActive && 'font-bold underline underline-offset-4',
            )
          }
        >
          <Avatar name={name} tone="sidebar" size="nav" />
          <span className="min-w-0 truncate">{name}</span>
        </NavLink>
      )}
    </nav>
  );
}

const railItem = 'flex h-12 w-12 items-center justify-center rounded-lg transition-colors duration-fast';
const railState = ({ isActive }: { isActive: boolean }) =>
  cn(railItem, isActive ? 'bg-accent text-ink-inverse' : 'text-sidebar-text hover:bg-sidebar-hover hover:text-ink-inverse');

/** Tablet: the 72px icon-only dark rail (reference: TabletLearning.dc.html). Names are accessible labels and tooltips. */
export function NavRail() {
  const { t } = useTranslation();
  const { state } = useLearner();
  const name = state.account?.name ?? '';

  return (
    <nav
      aria-label={t('nav.label')}
      className="scrollbar-none fixed bottom-4 left-4 top-4 z-nav hidden w-rail [&_a:focus-visible]:outline-accent-muted flex-col items-center gap-1 overflow-y-auto rounded-xl bg-sidebar py-4 md:flex lg:hidden"
    >
      <NavLink to="/home" aria-label={t('nav.homeLink')} className="mb-3 rounded-md">
        <LogoMark className="h-10 w-10" />
      </NavLink>
      <ul className="flex flex-col items-center gap-1">
        {SIDE_ITEMS.map(({ id, to, icon: Icon }) => {
          const label = t(`nav.${id}`);
          return (
            <li key={id}>
              <NavLink to={to} aria-label={label} title={label} className={railState}>
                {({ isActive }) => <Icon aria-hidden className="h-6 w-6" filled={isActive} />}
              </NavLink>
            </li>
          );
        })}
      </ul>

      <div className="flex-1" />

      <NavLink to={HELP_PATH} aria-label={t('nav.advisor')} title={t('nav.advisor')} className={railState}>
        {({ isActive }) => <LifeBuoy aria-hidden className="h-6 w-6" filled={isActive} />}
      </NavLink>
      <NavLink to="/settings" aria-label={t('nav.settings')} title={t('nav.settings')} className={railState} end>
        {({ isActive }) => <Settings aria-hidden className="h-6 w-6" filled={isActive} />}
      </NavLink>
      {name && (
        <NavLink
          to="/profile"
          aria-label={t('nav.profileCard', { name })}
          title={name}
          className={({ isActive }) => cn('mt-1 rounded-full', isActive && 'ring-2 ring-accent-muted ring-offset-2 ring-offset-sidebar')}
        >
          <Avatar name={name} tone="sidebar" size="nav" />
        </NavLink>
      )}
    </nav>
  );
}
