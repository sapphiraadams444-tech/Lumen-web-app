import { cn } from '../../lib/cn';

/** Initials avatar: no image download, works in Lite mode. */
const sizes = {
  sm: 'h-8 w-8 text-xs',
  nav: 'h-10 w-10 text-sm', // sidebar and rail
  bar: 'h-11 w-11 text-sm', // mobile top bar (44px target)
  md: 'h-12 w-12 text-sm',
  lg: 'h-16 w-16 text-lg',
};

const tones = {
  accent: 'bg-accent-soft text-accent-strong',
  sidebar: 'bg-sidebar-line text-ink-inverse', // on the dark nav
  paper: 'bg-line text-ink', // mobile top bar
};

export function Avatar({
  name,
  size = 'md',
  tone = 'accent',
  className,
}: {
  name: string;
  size?: keyof typeof sizes;
  tone?: keyof typeof tones;
  className?: string;
}) {
  const initials = name
    .replace(/^(dr\.?|mr\.?|mrs\.?|ms\.?)\s+/i, '')
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-bold',
        tones[tone],
        sizes[size],
        className,
      )}
    >
      {initials}
    </span>
  );
}
