import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/Button';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { CloudCheck, Download, PencilSimple, WifiOff } from '../../components/ui/icons';

// Mathematical notation, shared across interface languages.
const PREVIEW = ['3x + 5 = 20', '3x = 15', 'x = 5'];

export type Pack = {
  state: 'checking' | 'missing' | 'cached' | 'downloading' | 'initializing' | 'ready' | 'error';
  size?: number | null;
  done?: number;
  total?: number;
};

/** An inert board preview: no canvas, pen controls or recognition run behind the gate. */
export function HandwritingPackGate({ pack, online, onDownload, onType }: {
  pack: Pack;
  online: boolean;
  onDownload: () => void;
  onType: () => void;
}) {
  const { t } = useTranslation();
  const downloading = pack.state === 'downloading';
  const preparing = pack.state === 'initializing' || pack.state === 'cached';
  const checking = pack.state === 'checking';
  const busy = downloading || preparing || checking;
  const progress = pack.total ? Math.min(100, ((pack.done ?? 0) / pack.total) * 100) : 0;
  const progressText = pack.total ? t('studio.pack.downloading', {
    done: Math.round((pack.done ?? 0) / 1e6), total: Math.max(1, Math.round((pack.total ?? 0) / 1e6)),
  }) : t('studio.pack.downloadingLabel');

  return (
    <section data-handwriting-gate aria-labelledby="handwriting-pack-title" className="relative isolate overflow-hidden rounded-lg bg-[#1F2A24]">
      <div aria-hidden className="pointer-events-none absolute inset-0 select-none overflow-hidden p-8 opacity-40 blur-sm sm:p-12">
        <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.2)_1px,transparent_1px)] [background-size:40px_40px]" />
        <div className="relative flex -rotate-3 flex-col gap-6 font-mono text-2xl text-white sm:text-3xl">
          {PREVIEW.map((line) => <span key={line}>{line}</span>)}
        </div>
        <div className="absolute inset-x-12 bottom-6 h-12 rounded-full bg-black/50" />
      </div>
      <div className="relative flex min-h-[420px] items-center justify-center bg-black/20 p-4 backdrop-blur-sm sm:min-h-[480px] sm:p-8">
        <div className="flex w-full max-w-md flex-col items-center gap-5 rounded-xl border border-line bg-surface p-5 text-center shadow-raised sm:p-8">
          <span className="grid h-14 w-14 place-items-center rounded-lg bg-accent-soft text-accent-strong">
            {online || preparing ? <PencilSimple aria-hidden className="h-6 w-6" /> : <WifiOff aria-hidden className="h-6 w-6" />}
          </span>
          <div className="flex flex-col gap-2">
            <h3 id="handwriting-pack-title" className="font-display text-xl font-extrabold">{t('studio.pack.gateTitle')}</h3>
            <p className="text-sm text-ink-secondary">{t('studio.pack.gateBody')}</p>
          </div>
          <div className="flex w-full flex-col gap-3" role="status" aria-live="polite" aria-atomic="true">
            {downloading ? (
              <>
                <p className="text-sm font-semibold text-ink">{progressText}</p>
                {pack.total != null && <ProgressBar label={t('studio.pack.progress')} value={progress} valueText={progressText} />}
              </>
            ) : preparing ? (
              <p className="text-sm text-ink-secondary">{t('studio.pack.preparingBody')}</p>
            ) : pack.state === 'error' ? (
              <p className="rounded-md bg-warning-soft p-3 text-sm text-warning-strong">{t('studio.pack.failed')}</p>
            ) : !online ? (
              <p className="rounded-md bg-surface-sunken p-3 text-sm text-ink-secondary">{t('studio.pack.offline')}</p>
            ) : null}
            <Button
              variant="primary" fullWidth icon={Download} loading={busy}
              disabled={!online && !busy}
              onClick={onDownload}
            >
              {downloading ? t('studio.pack.downloadingLabel') : preparing ? t('studio.pack.preparing') : checking ? t('studio.pack.checking') : pack.state === 'error' ? t('studio.pack.retry') : t('studio.pack.downloadPack')}
            </Button>
            {!busy && pack.size != null && <p className="text-xs text-ink-muted">{t('studio.pack.once', { size: Math.max(1, Math.round(pack.size / 1e6)) })}</p>}
            <Button variant="tertiary" fullWidth onClick={onType}>{t('studio.pack.keepTyping')}</Button>
          </div>
          <p className="flex items-center justify-center gap-2 text-xs text-ink-muted">
            <CloudCheck aria-hidden className="h-4 w-4 shrink-0" />{t('studio.pack.onDevice')}
          </p>
        </div>
      </div>
    </section>
  );
}
