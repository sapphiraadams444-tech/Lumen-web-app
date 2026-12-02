import { cn } from '../../lib/cn';

/** Banner decorations only (hero, landing). Course thumbnails use the plain category system. */

/** Playful doodles for banners (reference: triangles, crosses, arcs, squiggles). */
export function Doodles({ color, className }: { color: string; className?: string }) {
  const s = { fill: 'none', stroke: color, strokeWidth: 3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg aria-hidden data-decorative viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" className={cn('pointer-events-none absolute inset-0 h-full w-full', className)}>
      <path d="M212 26 L232 38 L212 50 Z" {...s} />
      <path d="M150 168 l10 10 M160 168 l-10 10" {...s} />
      <rect x="352" y="20" width="14" height="14" rx="2" {...s} />
      <path d="M300 172 a12 12 0 0 1 24 0" {...s} />
      <path d="M250 120 l8 -8 l8 8 l8 -8 l8 8" {...s} />
      <path d="M380 110 l8 8 M388 110 l-8 8" {...s} />
      <circle cx="340" cy="70" r="5" {...s} />
    </svg>
  );
}

/** Small flat illustration for the hero: a checklist card, a play button and a medal. */
export function HeroIllustration({ className }: { className?: string }) {
  return (
    <svg aria-hidden data-decorative viewBox="0 0 220 160" className={cn('pointer-events-none', className)}>
      <circle cx="170" cy="40" r="34" fill="#FFC857" />
      <path d="M150 160 A60 60 0 0 1 210 100 L210 160 Z" fill="#FF8A5B" />
      <rect x="26" y="38" width="128" height="96" rx="14" fill="#FFFFFF" />
      {[62, 88, 114].map((y, i) => (
        <g key={y}>
          <circle cx="48" cy={y} r="8" fill={i < 2 ? '#3446B0' : '#ECEEF5'} />
          {i < 2 && <path d={`M44 ${y} l3 3 l5 -6`} fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
          <rect x="64" y={y - 4} width={i === 1 ? 58 : 72} height="8" rx="4" fill={i < 2 ? '#C9D0F5' : '#ECEEF5'} />
        </g>
      ))}
      <path d="M178 104 L198 116 L178 128 Z" fill="#12162B" />
      <circle cx="18" cy="24" r="6" fill="#FFC857" />
    </svg>
  );
}
