import { useTranslation } from 'react-i18next';
import { Chip } from '../../components/ui/Chip';
import { useFormat } from '../../i18n/format';
import type { ActiveFilters } from '../../lib/search';
import { FILTER_GROUPS } from './filters.config';

interface FilterPanelProps {
  active: ActiveFilters;
  onToggle: (groupId: string, optionId: string) => void;
  /** Phone bottom sheet: short category names ("Money") so chips fit two to a row. */
  compact?: boolean;
}

/**
 * Every group in FILTER_GROUPS as a labelled set of toggle chips (selected = ink + check).
 * A group with a single yes/no option ("Gives a certificate") is a checkbox row instead.
 */
export function FilterPanel({ active, onToggle, compact }: FilterPanelProps) {
  const { t } = useTranslation();
  const f = useFormat();
  return (
    <div className="flex flex-col divide-y divide-line">
      {FILTER_GROUPS.map((group) => {
        const selected = active[group.id] ?? [];
        if (group.options.length === 1) {
          const option = group.options[0];
          return (
            <div key={group.id} className="py-5 first:pt-0 last:pb-0">
              <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 font-bold text-ink">
                <span>{option.label(t, f.naira)}</span>
                <input
                  type="checkbox"
                  checked={selected.includes(option.id)}
                  onChange={() => onToggle(group.id, option.id)}
                  className="h-5 w-5 shrink-0 accent-accent"
                />
              </label>
            </div>
          );
        }
        return (
          <div key={group.id} className="py-5 first:pt-0 last:pb-0">
            <fieldset className="flex flex-col">
              <legend className="mb-3 text-base font-bold text-ink">{group.title(t)}</legend>
              <div className="flex flex-wrap gap-2">
                {group.options.map((option) => (
                  <Chip key={option.id} selected={selected.includes(option.id)} onClick={() => onToggle(group.id, option.id)}>
                    {compact && option.shortLabel ? option.shortLabel(t, f.naira) : option.label(t, f.naira)}
                  </Chip>
                ))}
              </div>
            </fieldset>
          </div>
        );
      })}
    </div>
  );
}
