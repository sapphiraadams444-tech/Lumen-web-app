import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Brain, ChevronRight, CloudCheck, CloudOff, CloudUpload, FileDown, RefreshCw, ShieldCheck, Trash2 } from '../../components/ui/icons';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Dialog';
import { Switch } from '../../components/ui/Switch';
import { Input } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { useFormat } from '../../i18n/format';
import { api, apiFetch } from '../../lib/api';
import { useLearner } from '../../state/learner';
import { useOnline } from '../../state/network';

/** Sync status in words: what is on this device vs. the server. */
export function SyncStatusRow() {
  const { t } = useTranslation();
  const f = useFormat();
  const online = useOnline();
  const { sync, syncNow } = useLearner();
  const Icon = !online ? CloudOff : sync.pending > 0 ? CloudUpload : CloudCheck;
  const line = !online
    ? t('sync.offline', { count: sync.pending })
    : sync.sessionExpired
      ? t('sync.expired')
      : sync.status === 'syncing'
        ? t('sync.syncing')
        : sync.pending > 0
          ? t('sync.pending', { count: sync.pending })
          : sync.status === 'error'
            ? t('sync.error')
            : t('sync.upToDate');
  return (
    <div className="flex min-h-12 flex-wrap items-center gap-4 py-2" role="status">
      <Icon aria-hidden className="h-5 w-5 shrink-0 text-ink-secondary" />
      <span className="min-w-0 flex-1 basis-40">
        <span className="block font-semibold">{line}</span>
        {sync.lastSyncedAt && <span className="block text-sm text-ink-muted">{t('sync.last', { date: f.date(sync.lastSyncedAt, 'dayMonth'), time: new Date(sync.lastSyncedAt).toLocaleTimeString(f.locale, { hour: 'numeric', minute: '2-digit' }) })}</span>}
      </span>
      {sync.sessionExpired ? (
        <Link to="/login" className="font-bold text-accent underline-offset-4 hover:underline">
          {t('auth.login.link')}
        </Link>
      ) : (
        <Button size="sm" icon={RefreshCw} disabled={!online || sync.status === 'syncing'} onClick={() => void syncNow()}>
          {t('sync.now')}
        </Button>
      )}
    </div>
  );
}

/** Privacy controls: AI personalisation, the learning profile, export and delete. */
export function PrivacyControls() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const online = useOnline();
  const { state, refresh, logOut } = useLearner();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  const setPersonalisation = (v: boolean) => {
    api('/me/profile', { method: 'PATCH', body: { aiPersonalisation: v } })
      .then(() => refresh())
      .catch(() => toast.show({ tone: 'danger', message: t('privacy.needsInternet') }));
  };

  const exportData = async () => {
    try {
      const res = await apiFetch('/me/export');
      if (!res.ok) throw new Error(String(res.status));
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = 'lumen-my-data.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      toast.show({ tone: 'danger', message: t('privacy.needsInternet') });
    }
  };

  const deleteAccount = () => {
    setBusy(true);
    api('/me', { method: 'DELETE', body: { confirm: 'DELETE' } })
      .then(() => logOut())
      .then(() => {
        toast.show({ tone: 'success', message: t('privacy.delete.done') });
        navigate('/', { replace: true });
      })
      .catch(() => {
        setBusy(false);
        toast.show({ tone: 'danger', message: t('privacy.needsInternet') });
      });
  };

  return (
    <>
      <Switch
        compact
        icon={Brain}
        label={t('privacy.personalise.label')}
        description={t('privacy.personalise.hint')}
        checked={state.aiPersonalisation !== false}
        disabled={!online}
        onChange={setPersonalisation}
      />
      <Link to="/learning-profile" className="flex min-h-12 items-center gap-4 rounded-md py-2 transition-colors duration-fast hover:bg-surface-sunken">
        <ShieldCheck aria-hidden className="h-5 w-5 shrink-0 text-ink-secondary" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{t('privacy.memory.label')}</span>
          <span className="block text-sm text-ink-muted">{t('privacy.memory.hint')}</span>
        </span>
        <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-ink-muted" />
      </Link>
      <div className="flex flex-wrap gap-2 pt-2">
        <Button size="sm" icon={FileDown} disabled={!online} onClick={() => void exportData()}>
          {t('privacy.export')}
        </Button>
        <Button size="sm" variant="danger" icon={Trash2} disabled={!online} onClick={() => setConfirmDelete(true)}>
          {t('privacy.delete.button')}
        </Button>
      </div>
      {!online && <p className="pt-1 text-xs text-ink-muted">{t('privacy.needsInternet')}</p>}

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={t('privacy.delete.title')}
        footer={
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button onClick={() => setConfirmDelete(false)}>{t('profile.resetConfirm.cancel')}</Button>
            <Button variant="danger" loading={busy} disabled={typed.trim().toUpperCase() !== 'DELETE'} onClick={deleteAccount}>
              {t('privacy.delete.confirm')}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="text-ink-secondary">{t('privacy.delete.body')}</p>
          <Input id="confirm-delete" label={t('privacy.delete.typeLabel')} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </div>
      </Modal>
    </>
  );
}
