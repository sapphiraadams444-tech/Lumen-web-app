import { Award, BookOpen, Compass, Download, Home, UserRound, type IconComponent } from '../ui/icons';

export type NavId = 'home' | 'explore' | 'learning' | 'achievements' | 'downloads' | 'profile';

interface NavItem {
  id: NavId;
  to: string;
  icon: IconComponent;
}

const HOME: NavItem = { id: 'home', to: '/home', icon: Home };
const EXPLORE: NavItem = { id: 'explore', to: '/explore', icon: Compass };
const LEARNING: NavItem = { id: 'learning', to: '/learning', icon: BookOpen };
const ACHIEVEMENTS: NavItem = { id: 'achievements', to: '/achievements', icon: Award };

/** Desktop sidebar and tablet rail: Downloads is top level; the profile row sits at the bottom. */
export const SIDE_ITEMS: ReadonlyArray<NavItem> = [HOME, EXPLORE, LEARNING, ACHIEVEMENTS, { id: 'downloads', to: '/downloads', icon: Download }];

/** Mobile bottom nav: five thumb-reach tabs with short labels (nav.short.*). */
export const BOTTOM_ITEMS: ReadonlyArray<NavItem> = [HOME, EXPLORE, LEARNING, ACHIEVEMENTS, { id: 'profile', to: '/profile', icon: UserRound }];

export const HELP_PATH = '/help';
