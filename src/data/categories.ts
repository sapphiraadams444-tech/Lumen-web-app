import { BarChart3, Briefcase, Circuitry, Coin, MessageSquareText, Palette, Target, type IconComponent } from '../components/ui/icons';
import { categoryColors } from '../design/tokens';
import type { CategoryId } from './types';

/** Category config. Labels come from `categories.<id>` in the locale files. */
export interface Category {
  id: CategoryId;
  icon: IconComponent;
  /** Pale tint (thumbnail background) and its darkest shade (icon, tag text). */
  color: { bg: string; ink: string };
}

export const CATEGORIES: Category[] = [
  { id: 'tech-data', icon: BarChart3, color: categoryColors['tech-data'] },
  { id: 'design', icon: Palette, color: categoryColors.design },
  { id: 'business', icon: Briefcase, color: categoryColors.business },
  { id: 'communication', icon: MessageSquareText, color: categoryColors.communication },
  { id: 'career', icon: Target, color: categoryColors.career },
  { id: 'finance', icon: Coin, color: categoryColors.finance },
  { id: 'engineering', icon: Circuitry, color: categoryColors.engineering },
];

const BY_ID = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<CategoryId, Category>;

export function getCategory(id: CategoryId): Category {
  return BY_ID[id];
}
