import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown } from './icons';
import { cn } from '../../lib/cn';

export interface SelectMenuOption<T extends string> {
  value: T;
  label: string;
  /** Shown but not choosable (e.g. "Best match" with no search). */
  disabled?: boolean;
}

interface SelectMenuProps<T extends string> {
  /** Visible label beside the pill ("Sort"). Hidden visually on small phones, still read out. */
  label: string;
  value: T;
  options: SelectMenuOption<T>[];
  onChange: (value: T) => void;
  className?: string;
}

/**
 * Lumen's own select: a pill trigger that opens a white floating card (same look as the
 * language menu), with a check on the current option and a pale indigo highlight.
 * Listbox semantics: arrows / Home / End move, Enter or Space chooses, Escape closes.
 */
export function SelectMenu<T extends string>({ label, value, options, onChange, className }: SelectMenuProps<T>) {
  const [open, setOpen] = useState(false);
  const baseId = useId();
  const labelId = `${baseId}-label`;
  const listId = `${baseId}-list`;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLLIElement | null>>([]);
  const current = options.find((o) => o.value === value);
  const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  // Opening moves focus to the selected option.
  useEffect(() => {
    if (open) optionRefs.current[Math.max(0, options.findIndex((o) => o.value === value))]?.focus();
  }, [open, options, value]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };
  const choose = (o: SelectMenuOption<T>) => {
    if (o.disabled) return;
    onChange(o.value);
    close();
  };

  const onListKey = (e: KeyboardEvent) => {
    const i = optionRefs.current.findIndex((el) => el === document.activeElement);
    const pos = enabled.indexOf(i);
    let next = -1;
    if (e.key === 'ArrowDown') next = enabled[Math.min(enabled.length - 1, pos + 1)];
    if (e.key === 'ArrowUp') next = enabled[Math.max(0, pos - 1)];
    if (e.key === 'Home') next = enabled[0];
    if (e.key === 'End') next = enabled[enabled.length - 1];
    if (next !== undefined && next >= 0) {
      e.preventDefault();
      optionRefs.current[next]?.focus();
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && i >= 0) {
      e.preventDefault();
      choose(options[i]);
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
    if (e.key === 'Tab') setOpen(false);
  };

  return (
    <div ref={rootRef} className={cn('relative flex items-center gap-2', className)}>
      <span id={labelId} className="text-sm font-semibold text-ink-muted max-sm:sr-only">
        {label}
      </span>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-labelledby={`${labelId} ${baseId}-value`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          'inline-flex min-h-11 items-center gap-2 rounded-full border-1.5 bg-surface py-2 pl-4 pr-3 text-sm font-semibold text-ink transition-colors duration-fast',
          open ? 'border-ink' : 'border-line-outline hover:border-ink-muted',
        )}
      >
        <span id={`${baseId}-value`}>{current?.label}</span>
        <ChevronDown aria-hidden className={cn('h-4 w-4 text-ink-muted transition-transform duration-fast', open && 'rotate-180')} />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-labelledby={labelId}
          onKeyDown={onListKey}
          className="absolute right-0 top-full z-overlay mt-2 flex w-56 flex-col gap-1 rounded-lg border border-line bg-surface p-2 shadow-raised motion-safe:animate-pop"
        >
          {options.map((o, i) => {
            const selected = o.value === value;
            return (
              <li
                key={o.value}
                ref={(el) => {
                  optionRefs.current[i] = el;
                }}
                role="option"
                aria-selected={selected}
                aria-disabled={o.disabled || undefined}
                tabIndex={selected ? 0 : -1}
                onClick={() => choose(o)}
                className={cn(
                  'flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-md px-3 text-sm outline-none transition-colors duration-fast',
                  'focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-accent',
                  selected ? 'bg-accent-soft font-bold text-accent-strong' : 'font-semibold text-ink hover:bg-surface-sunken focus:bg-surface-sunken',
                  o.disabled && 'cursor-not-allowed text-ink-subtle hover:bg-transparent',
                )}
              >
                {o.label}
                <span className="flex h-5 w-5 shrink-0 items-center justify-center">{selected && <Check aria-hidden className="h-4 w-4" strokeWidth={3} />}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
