import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, WifiOff, X, XCircle, type IconComponent } from './icons';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/cn';

export type BannerTone = 'info' | 'success' | 'warning' | 'danger' | 'offline';

const tones: Record<BannerTone, { box: string; icon: IconComponent; iconColor: string }> = {
  info: { box: 'border-accent/30 bg-accent-soft', icon: Info, iconColor: 'text-accent-strong' },
  success: { box: 'border-success/30 bg-success-soft', icon: CheckCircle2, iconColor: 'text-success-strong' },
  warning: { box: 'border-warning/30 bg-warning-soft', icon: AlertTriangle, iconColor: 'text-warning-strong' },
  danger: { box: 'border-danger/30 bg-danger-soft', icon: XCircle, iconColor: 'text-danger-strong' },
  // Dark ink tile (reference: Downloads offline): calm and unmistakable, never red.
  offline: { box: 'border-transparent bg-ink text-ink-inverse', icon: WifiOff, iconColor: 'text-ink-inverse' },
};

interface BannerProps {
  tone?: BannerTone;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
  icon?: IconComponent;
  /** "alert" interrupts screen readers; use only for errors that need attention now. */
  live?: 'status' | 'alert' | 'none';
  className?: string;
}

export function Banner({ tone = 'info', title, children, action, onDismiss, icon, live = 'status', className }: BannerProps) {
  const { t } = useTranslation();
  const conf = tones[tone];
  const Icon = icon ?? conf.icon;
  const dark = tone === 'offline';
  return (
    <div
      role={live === 'none' ? undefined : live}
      className={cn('flex flex-wrap items-center gap-3 rounded-lg border p-4', dark ? '' : 'text-ink', conf.box, className)}
    >
      <span className={cn('flex shrink-0 items-center justify-center', dark && 'h-11 w-11 rounded-full bg-sidebar-line')}>
        <Icon aria-hidden className={cn('h-5 w-5 shrink-0', conf.iconColor)} />
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-bold">{title}</p>
        {children && <div className={cn('mt-1 text-sm', dark ? 'text-sidebar-text' : 'text-ink-secondary')}>{children}</div>}
      </div>
      {action && <div className="flex shrink-0 items-center">{action}</div>}
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t('common.dismiss')}
          className={cn('-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full', dark ? 'text-ink-inverse hover:bg-sidebar-hover' : 'text-ink-secondary hover:bg-surface/60')}
        >
          <X aria-hidden className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}
