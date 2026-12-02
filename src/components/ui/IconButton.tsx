import { forwardRef, type ButtonHTMLAttributes } from 'react';
import type { IconComponent } from './icons';
import { cn } from '../../lib/cn';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: IconComponent;
  /** Required: icon-only controls always have an accessible name. */
  label: string;
  variant?: 'ghost' | 'secondary';
  size?: 'md' | 'lg';
}

/** 44×44 minimum (48 by default) icon-only button. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon: Icon, label, variant = 'ghost', size = 'lg', className, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full transition-[transform,background-color] duration-fast ease-lumen active:scale-95',
        size === 'lg' ? 'h-12 w-12' : 'h-11 w-11',
        variant === 'ghost' ? 'text-ink hover:bg-ink/5' : 'border-1.5 border-line-outline bg-surface text-ink hover:border-ink',
        className,
      )}
      {...rest}
    >
      <Icon aria-hidden className="h-6 w-6" />
    </button>
  );
});
