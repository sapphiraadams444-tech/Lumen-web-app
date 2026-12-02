import type { HTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  /**
   * default: flat white tile on paper (24px radius, no shadow).
   * inner: paper panel inside a white card (18px radius).
   * hero: indigo tile with the adire dot texture (texture removed in Lite mode).
   * celebrate: danfo yellow, for streaks, badges, certificates and results only.
   * accent: pale indigo panel. sunken: alias of inner, kept for existing call sites.
   */
  tone?: 'default' | 'inner' | 'hero' | 'celebrate' | 'accent' | 'sunken';
  as?: 'div' | 'section' | 'article' | 'aside';
}

const paddings = { none: '', sm: 'p-4 md:p-5', md: 'p-5 md:p-6', lg: 'p-6 md:p-8' };
const toneClasses = {
  default: 'rounded-xl bg-surface',
  inner: 'rounded-lg bg-surface-sunken',
  sunken: 'rounded-lg bg-surface-sunken',
  hero: 'adire rounded-xl bg-accent text-ink-inverse',
  celebrate: 'rounded-xl bg-celebrate text-celebrate-ink',
  accent: 'rounded-xl bg-accent-soft',
};

export function Card({ padding = 'md', tone = 'default', as: Tag = 'div', className, ...rest }: CardProps) {
  return <Tag className={cn(toneClasses[tone], paddings[padding], className)} {...rest} />;
}
