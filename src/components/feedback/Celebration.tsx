import type { CSSProperties } from 'react';
import type { IconComponent } from '../ui/icons';
import { useSettings } from '../../state/settings';
import { cn } from '../../lib/cn';

/** 10 dots burst outward once. CSS only, under 1 KB, skipped in Lite mode and with reduced motion. */
const DOTS = Array.from({ length: 10 }, (_, i) => {
  const angle = (i / 10) * Math.PI * 2;
  const distance = 72 + (i % 3) * 12;
  return {
    x: Math.round(Math.cos(angle) * distance),
    y: Math.round(Math.sin(angle) * distance),
    color: ['bg-accent', 'bg-success', 'bg-warning', 'bg-accent-hover'][i % 4],
    size: i % 2 ? 'h-2 w-2' : 'h-3 w-3',
  };
});

export function Celebration({ icon: Icon, className }: { icon: IconComponent; className?: string }) {
  const { settings } = useSettings();
  return (
    <div aria-hidden className={cn('relative mx-auto flex h-40 w-40 items-center justify-center', className)}>
      {!settings.liteMode &&
        DOTS.map((d, i) => (
          <span
            key={i}
            data-decorative
            className={cn('absolute left-1/2 top-1/2 -ml-1 -mt-1 animate-burst rounded-full opacity-0', d.color, d.size)}
            style={{ '--x': `${d.x}px`, '--y': `${d.y}px`, animationDelay: `${120 + (i % 4) * 40}ms` } as CSSProperties}
          />
        ))}
      <span className="flex h-24 w-24 animate-pop items-center justify-center rounded-full bg-success-soft text-success-strong">
        <Icon className="h-12 w-12" filled />
      </span>
    </div>
  );
}
