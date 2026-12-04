import { Award, BookOpen, Compass, Download, Flask, Home, LifeBuoy, Settings, UserRound, type IconComponent } from '../ui/icons';

export type NavId = 'home' | 'explore' | 'learning' | 'achievements' | 'downloads' | 'labs' | 'profile';

interface NavItem {
  id: NavId;
  to: string;
  icon: IconComponent;
}

const HOME: NavItem = { id: 'home', to: '/home', icon: Home };
const EXPLORE: NavItem = { id: 'explore', to: '/explore', icon: Compass };
const LEARNING: NavItem = { id: 'learning', to: '/learning', icon: BookOpen };
const ACHIEVEMENTS: NavItem = { id: 'achievements', to: '/achievements', icon: Award };

const LABS: NavItem = { id: 'labs', to: '/labs', icon: Flask };
const DOWNLOADS: NavItem = { id: 'downloads', to: '/downloads', icon: Download };

export const HELP_PATH = '/help';

/** Desktop sidebar and tablet rail: Downloads is top level; the profile row sits at the bottom. */
export const SIDE_ITEMS: ReadonlyArray<NavItem> = [HOME, EXPLORE, LEARNING, ACHIEVEMENTS, LABS, DOWNLOADS];

/** Mobile bottom nav: four thumb-reach tabs with short labels (nav.short.*), then "More". */
export const BOTTOM_ITEMS: ReadonlyArray<NavItem> = [HOME, EXPLORE, LEARNING, LABS];

/** Mobile "More" sheet: everything else the sidebar offers, so phones reach every section. Labels: nav.<labelKey>. */
export const MORE_ITEMS: ReadonlyArray<{ labelKey: 'profile' | 'achievements' | 'downloads' | 'advisor' | 'settings'; to: string; icon: IconComponent; end?: boolean }> = [
  { labelKey: 'profile', to: '/profile', icon: UserRound },
  { labelKey: 'achievements', to: '/achievements', icon: Award },
  { labelKey: 'downloads', to: '/downloads', icon: Download },
  { labelKey: 'advisor', to: HELP_PATH, icon: LifeBuoy },
  { labelKey: 'settings', to: '/settings', icon: Settings, end: true },
];
