import type { TFunction } from 'i18next';
import type { IconComponent } from '../../components/ui/icons';
import { CATEGORIES } from '../../data/categories';
import { LANGUAGE_NAMES, SUPPORTED_LANGUAGES } from '../../i18n/languages';
import type { Course } from '../../data/types';

/**
 * Discovery filters are pure config: each group becomes a URL param
 * (?level=beginner,intermediate) and a set of chips. Options inside a group are
 * OR-ed; groups are AND-ed.
 */
type Label = (t: TFunction, naira: (n: number) => string) => string;

export interface FilterOption {
  id: string;
  label: Label;
  /** Shorter label for the phone filter sheet. */
  shortLabel?: Label;
  icon?: IconComponent;
  match: (course: Course) => boolean;
}

export interface FilterGroup {
  id: string;
  title: (t: TFunction) => string;
  options: FilterOption[];
}

export const FILTER_GROUPS: FilterGroup[] = [
  {
    id: 'category',
    title: (t) => t('explore.filters.category'),
    options: CATEGORIES.map((c) => ({
      id: c.id,
      icon: c.icon,
      label: (t) => t(`categories.${c.id}`),
      shortLabel: (t) => t(`categoriesShort.${c.id}`),
      match: (course) => course.category === c.id,
    })),
  },
  {
    id: 'level',
    title: (t) => t('explore.filters.level'),
    options: (['beginner', 'intermediate', 'advanced'] as const).map((level) => ({
      id: level,
      label: (t) => t(`course.level.${level}`),
      match: (course) => course.level === level,
    })),
  },
  {
    id: 'duration',
    title: (t) => t('explore.filters.duration'),
    options: [
      { id: 'short', label: (t) => t('explore.filters.durationShort'), match: (c) => c.durationWeeks <= 2 },
      { id: 'medium', label: (t) => t('explore.filters.durationMedium'), match: (c) => c.durationWeeks >= 3 && c.durationWeeks <= 4 },
      { id: 'long', label: (t) => t('explore.filters.durationLong'), match: (c) => c.durationWeeks >= 5 },
    ],
  },
  {
    // One Price group (reference: Explore): Free, Paid, Under 10,000. Options are OR-ed.
    id: 'cost',
    title: (t) => t('explore.filters.price'),
    options: [
      { id: 'free', label: (t) => t('explore.filters.free'), match: (c) => c.priceNaira === 0 },
      { id: 'paid', label: (t) => t('explore.filters.paid'), match: (c) => c.priceNaira > 0 },
      {
        id: 'under10k',
        label: (t, naira) => t('explore.filters.priceUnder', { amount: naira(10000) }),
        match: (c) => c.priceNaira > 0 && c.priceNaira < 10000,
      },
    ],
  },
  {
    // Lesson language. Names are always in their own language, so they're not translated.
    id: 'language',
    title: (t) => t('language.filter'),
    options: SUPPORTED_LANGUAGES.map((lng) => ({
      id: lng,
      label: () => LANGUAGE_NAMES[lng].name,
      match: (course) => course.availableLanguages.includes(lng),
    })),
  },
  {
    // A single yes/no option renders as a checkbox row, not a chip.
    id: 'certificate',
    title: (t) => t('explore.filters.certificate'),
    options: [{ id: 'yes', label: (t) => t('explore.filters.withCertificate'), match: (c) => c.certificate }],
  },
];

export const SORTS = ['relevance', 'popular', 'newest', 'price', 'shortest'] as const;
export type SortId = (typeof SORTS)[number];
