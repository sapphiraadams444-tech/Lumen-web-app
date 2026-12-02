import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Check, X, type IconComponent } from './icons';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/cn';

const base =
  'inline-flex min-h-11 items-center gap-2 rounded-full border-1.5 px-4 py-2 text-sm text-left ' +
  'transition-[background-color,border-color,transform] duration-fast ease-lumen';

interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  children: ReactNode;
  icon?: IconComponent;
  /**
 * Toggle chip (filters, interests). Unselected chips are quiet (soft fill, no border) so a long
 * list doesn't shout; selected = ink fill + check icon, never colour alone.
 */
  selected?: boolean;
}

export function Chip({ children, icon: Icon, selected, className, type = 'button', ...rest }: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        base,
        'active:scale-[0.97]',
        selected
          ? 'border-ink bg-ink font-bold text-ink-inverse'
          : 'border-transparent bg-surface-sunken font-medium text-ink-secondary hover:border-line-strong hover:text-ink',
        className,
      )}
      {...rest}
    >
      {selected ? (
        <Check aria-hidden className="h-4 w-4 shrink-0" />
      ) : (
        Icon && <Icon aria-hidden className="h-4 w-4 shrink-0" />
      )}
      <span>{children}</span>
    </button>
  );
}

interface RemovableChipProps {
  label: string;
  onRemove: () => void;
  className?: string;
}

/** Active-filter chip (pale indigo): the whole chip is the remove button (bigger target). */
export function RemovableChip({ label, onRemove, className }: RemovableChipProps) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label={t('common.removeFilter', { label })}
      className={cn(base, 'border-transparent bg-accent-soft pr-3 font-bold text-accent-strong hover:border-accent-strong', className)}
    >
      <span>{label}</span>
      <X aria-hidden className="h-4 w-4 shrink-0" />
    </button>
  );
}

/** Non-interactive tag. */
export function StaticChip({ children, icon: Icon, className }: { children: ReactNode; icon?: IconComponent; className?: string }) {
  return (
    <span className={cn(base, 'border-transparent bg-surface-sunken font-semibold text-ink-secondary', className)}>
      {Icon && <Icon aria-hidden className="h-4 w-4 shrink-0" />}
      <span>{children}</span>
    </span>
  );
}
