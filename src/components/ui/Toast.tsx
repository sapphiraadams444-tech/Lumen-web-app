import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, Info, X, XCircle, type IconComponent } from './icons';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/cn';

type ToastTone = 'info' | 'success' | 'danger';

export interface ToastOptions {
  message: string;
  tone?: ToastTone;
  action?: { label: string; onClick: () => void };
  /** ms; default 5000. Toasts with an action stay 8s so there's time to tap. */
  duration?: number;
}

interface ToastItem extends ToastOptions {
  id: number;
}

const DEFAULT_TONE: ToastTone = 'info';

const ToastContext = createContext<{ show: (t: ToastOptions) => void } | null>(null);

const icons: Record<ToastTone, { icon: IconComponent; color: string }> = {
  info: { icon: Info, color: 'text-accent-soft' },
  success: { icon: CheckCircle2, color: 'text-success-soft' },
  danger: { icon: XCircle, color: 'text-danger-soft' },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((x) => x.id !== id)), []);

  const show = useCallback(
    (opts: ToastOptions) => {
      const id = nextId.current++;
      // Keep at most 3 on screen.
      setToasts((list) => [...list.slice(-2), { ...opts, id }]);
      window.setTimeout(() => dismiss(id), opts.duration ?? (opts.action ? 8000 : 5000));
    },
    [dismiss],
  );

  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Always mounted so screen readers pick up new messages. Sits above the mobile bottom nav. */}
      <div
        aria-live="polite"
        aria-relevant="additions"
        className="pointer-events-none fixed inset-x-0 bottom-24 z-toast flex flex-col items-center gap-2 px-4 md:bottom-6 md:left-auto md:right-6 md:items-end"
      >
        {toasts.map((toast) => {
          const conf = icons[toast.tone ?? DEFAULT_TONE];
          const Icon = conf.icon;
          return (
            <div
              key={toast.id}
              className="pointer-events-auto flex w-full max-w-sm animate-toast-in items-start gap-3 rounded-lg bg-ink p-4 text-ink-inverse shadow-raised"
            >
              <Icon aria-hidden className={cn('mt-0.5 h-5 w-5 shrink-0', conf.color)} />
              <p className="min-w-0 flex-1 text-sm font-medium">{toast.message}</p>
              {toast.action && (
                <button
                  type="button"
                  onClick={() => {
                    toast.action?.onClick();
                    dismiss(toast.id);
                  }}
                  className="-my-2 min-h-11 shrink-0 rounded-md px-3 text-sm font-bold text-accent-soft underline-offset-2 hover:underline"
                >
                  {toast.action.label}
                </button>
              )}
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label={t('common.dismiss')}
                className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-sidebar-hover"
              >
                <X aria-hidden className="h-5 w-5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
