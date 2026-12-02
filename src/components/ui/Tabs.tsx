import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
}

interface TabsProps<T extends string> {
  /** Unique prefix that links tabs to their panels. */
  idBase: string;
  label: string;
  tabs: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}

export const tabId = (base: string, id: string) => `${base}-tab-${id}`;
export const panelId = (base: string, id: string) => `${base}-panel-${id}`;

/**
 * Quiet pill tabs. Selected = pale indigo fill + deep indigo stroke and text; the rest are plain
 * muted text until hovered. Arrow keys move between tabs; labels scroll instead of truncating.
 */
export function Tabs<T extends string>({ idBase, label, tabs, value, onChange, className }: TabsProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const onKeyDown = (e: KeyboardEvent, index: number) => {
    let next = -1;
    if (e.key === 'ArrowRight') next = (index + 1) % tabs.length;
    if (e.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = tabs.length - 1;
    if (next >= 0) {
      e.preventDefault();
      onChange(tabs[next].id);
      refs.current[next]?.focus();
    }
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn('scrollbar-none -m-1 flex gap-2 overflow-x-auto p-1', className)}
    >
      {tabs.map((tab, i) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={tabId(idBase, tab.id)}
            aria-selected={selected}
            aria-controls={panelId(idBase, tab.id)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border-1.5 px-4 text-sm transition-colors duration-fast',
              selected ? 'border-accent-strong bg-accent-soft font-bold text-accent-strong' : 'border-transparent font-semibold text-ink-muted hover:bg-surface hover:text-ink',
            )}
          >
            <span className="whitespace-nowrap">{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={cn(
                  'rounded-full px-2 text-xs font-bold',
                  selected ? 'bg-surface text-accent-strong' : 'bg-line text-ink-muted',
                )}
              >
                {tab.count}
              </span>
            )}
            {/* Selected state = fill + stroke + weight, never colour alone */}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({ idBase, id, active, children }: { idBase: string; id: string; active: boolean; children: ReactNode }) {
  return (
    <div role="tabpanel" id={panelId(idBase, id)} aria-labelledby={tabId(idBase, id)} hidden={!active} tabIndex={0}>
      {active && children}
    </div>
  );
}
