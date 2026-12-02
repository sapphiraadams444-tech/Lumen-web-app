import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import { Loader2, type IconComponent } from './icons';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/cn';

/**
 * primary: the ONE filled indigo action per screen.
 * secondary: light outline that turns ink on hover, so only the indigo primary leads.
 * dark: ink fill, only on indigo or tinted surfaces where indigo would vanish.
 * inverse: white fill with ink text, the primary action on an indigo hero tile.
 * tertiary: text link. danger: destructive, outlined.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'dark' | 'inverse' | 'tertiary' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface StyleProps {
  /** Defaults to "secondary": a screen opts in to its ONE primary action deliberately. */
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const base =
  'inline-flex items-center justify-center gap-2 rounded-full font-bold text-center whitespace-normal select-none ' +
  'transition-[transform,background-color,border-color,color] duration-fast ease-lumen active:scale-[0.98] ' +
  'disabled:cursor-not-allowed disabled:active:scale-100 aria-disabled:cursor-not-allowed';

const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-11 px-4 py-2 text-sm',
  md: 'min-h-12 px-6 py-2 text-base',
  lg: 'min-h-14 px-8 py-3 text-base',
};

const disabled = 'disabled:border-transparent disabled:bg-line disabled:text-ink-subtle';
const variants: Record<ButtonVariant, string> = {
  primary: `bg-accent text-ink-inverse hover:bg-accent-hover active:bg-accent-press ${disabled}`,
  secondary: `border-1.5 border-line-outline bg-surface text-ink hover:border-ink ${disabled}`,
  dark: `bg-ink text-ink-inverse hover:bg-sidebar-hover ${disabled}`,
  inverse: `bg-surface text-ink hover:bg-accent-soft focus-visible:outline-white ${disabled}`,
  tertiary: 'text-accent hover:text-accent-strong hover:underline underline-offset-4 disabled:text-ink-subtle disabled:no-underline',
  danger: `border-1.5 border-danger bg-surface text-danger hover:bg-danger-soft ${disabled}`,
};

export function buttonClasses({ variant = 'secondary', size = 'md', fullWidth }: StyleProps = {}) {
  return cn(base, sizes[size], variants[variant], fullWidth && 'w-full');
}

interface ContentProps {
  icon?: IconComponent;
  iconEnd?: IconComponent;
  children: ReactNode;
}

function Content({ icon: Icon, iconEnd: IconEnd, children }: ContentProps) {
  return (
    <>
      {Icon && <Icon aria-hidden className="h-5 w-5 shrink-0" />}
      <span className="min-w-0">{children}</span>
      {IconEnd && <IconEnd aria-hidden className="h-5 w-5 shrink-0" />}
    </>
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, StyleProps {
  icon?: IconComponent;
  iconEnd?: IconComponent;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, size, fullWidth, icon, iconEnd, loading, className, children, disabled, type = 'button', onClick, ...rest },
  ref,
) {
  const { t } = useTranslation();
  return (
    <button
      ref={ref}
      type={type}
      className={cn(buttonClasses({ variant, size, fullWidth }), loading && 'cursor-wait active:scale-100', className)}
      disabled={disabled}
      // Loading keeps its look (it's progress, not "unavailable") but ignores repeat taps.
      aria-disabled={loading || undefined}
      aria-busy={loading || undefined}
      onClick={loading ? (e) => e.preventDefault() : onClick}
      {...rest}
    >
      {loading ? (
        <>
          <Loader2 aria-hidden className="h-5 w-5 shrink-0 animate-spin" />
          <span className="min-w-0">{children}</span>
          <span className="sr-only">{t('common.loading')}</span>
        </>
      ) : (
        <Content icon={icon} iconEnd={iconEnd}>
          {children}
        </Content>
      )}
    </button>
  );
});

export interface ButtonLinkProps extends LinkProps, StyleProps {
  icon?: IconComponent;
  iconEnd?: IconComponent;
}

/** A link that looks like a button (navigation, not an action). */
export function ButtonLink({ variant, size, fullWidth, icon, iconEnd, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link className={cn(buttonClasses({ variant, size, fullWidth }), className)} {...rest}>
      <Content icon={icon} iconEnd={iconEnd}>
        {children as ReactNode}
      </Content>
    </Link>
  );
}
