import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from './icons';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/cn';

/**
 * One native <dialog> powers Modal and BottomSheet: focus trapping, Esc to close,
 * inert background and focus return all come from the browser, at zero bundle cost.
 */
interface BaseDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Visually hide the title (it still names the dialog). */
  hideTitle?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

function BaseDialog({ open, onClose, title, hideTitle, children, footer, className }: BaseDialogProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(); // backdrop click
      }}
      className={cn('fixed m-0 animate-toast-in bg-surface p-0 shadow-raised', className)}
    >
      <div className="flex h-full max-h-[inherit] flex-col">
        <header className="flex items-start gap-4 border-b border-line px-4 py-3 md:px-6">
          <h2 id={titleId} className={cn('min-w-0 flex-1 py-2 text-lg font-bold', hideTitle && 'sr-only')}>
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="-mr-2 ml-auto inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-sunken"
          >
            <X aria-hidden className="h-6 w-6" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-6">{children}</div>
        {footer && <footer className="border-t border-line px-4 py-3 pb-safe md:px-6">{footer}</footer>}
      </div>
    </dialog>
  );
}

export function Modal(props: BaseDialogProps) {
  return (
    <BaseDialog
      {...props}
      className={cn('inset-0 m-auto h-fit max-h-[90dvh] w-[calc(100%-32px)] max-w-lg rounded-lg', props.className)}
    />
  );
}

interface BottomSheetProps extends BaseDialogProps {
  /** Mobile: "sheet" slides from the bottom; "full" covers the screen (AI assistant). */
  mobile?: 'sheet' | 'full';
  /** Tablet/desktop: centred modal or right-hand side panel. */
  desktop?: 'center' | 'side';
}

export function BottomSheet({ mobile = 'sheet', desktop = 'center', className, ...props }: BottomSheetProps) {
  return (
    <BaseDialog
      {...props}
      className={cn(
        // mobile
        'inset-x-0 bottom-0 w-full max-w-full',
        mobile === 'sheet' ? 'top-auto max-h-[90dvh] rounded-t-xl' : 'top-0 h-dvh max-h-dvh',
        // md+
        desktop === 'center'
          ? 'md:inset-0 md:m-auto md:h-fit md:max-h-[85dvh] md:w-[calc(100%-48px)] md:max-w-lg md:rounded-lg'
          : 'md:inset-y-0 md:left-auto md:right-0 md:top-0 md:h-dvh md:max-h-dvh md:w-96 md:rounded-none md:rounded-l-xl lg:w-[420px]',
        className,
      )}
    />
  );
}
