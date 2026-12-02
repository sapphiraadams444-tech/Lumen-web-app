import { getCategory } from '../../data/categories';
import type { CategoryId } from '../../data/types';
import { cn } from '../../lib/cn';

interface CourseThumbnailProps {
  category: CategoryId;
  className?: string;
  /** Icon size scales with the block. */
  iconSize?: 'sm' | 'md' | 'lg';
}

const glyph = { sm: 'h-8 w-8', md: 'h-10 w-10', lg: 'h-16 w-16' };

/**
 * The category system: one pale tint per category and one centred icon in that
 * tint's darkest shade. No photos, patterns or decoration, so it is identical in
 * Lite mode (already a few hundred bytes of SVG, zero downloads). The card's
 * category tag names it, so it never relies on colour alone.
 */
export function CourseThumbnail({ category, className, iconSize = 'md' }: CourseThumbnailProps) {
  const cat = getCategory(category);
  const Icon = cat.icon;
  return (
    <div aria-hidden className={cn('flex items-center justify-center', className)} style={{ background: cat.color.bg }}>
      <Icon className={glyph[iconSize]} style={{ color: cat.color.ink }} />
    </div>
  );
}
