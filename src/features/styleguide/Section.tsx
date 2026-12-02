import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

/** One styleguide section = one flat white tile (24px radius) on paper. */
export function Section({ id, title, intro, children, className }: { id: string; title: string; intro?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn('scroll-mt-20 rounded-xl bg-surface p-5 md:p-8', className)}>
      <h2 id={`${id}-title`} className="text-xl">
        {title}
      </h2>
      {intro && <p className="mt-1 max-w-prose text-ink-muted">{intro}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

/** Group label inside a section, e.g. "Action and neutrals". */
export function Sub({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('mt-8 first:mt-0', className)}>
      <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-ink-muted">{title}</h3>
      {children}
    </div>
  );
}

export function Row({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-wrap items-center gap-3', className)}>{children}</div>;
}
