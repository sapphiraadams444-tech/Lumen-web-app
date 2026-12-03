import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, CloudOff, SearchX } from '../../components/ui/icons';
import { EmptyState } from '../../components/ui/EmptyState';
import { ButtonLink } from '../../components/ui/Button';
import { useFormat } from '../../i18n/format';
import { api, ApiError } from '../../lib/api';

interface Verified {
  valid: true;
  id: string;
  recipientName: string;
  courseTitle: string;
  issuedAt: string;
}

/** Public certificate check (the link learners share). Shows only name, course, date and number. */
export default function VerifyPage() {
  const { certId = '' } = useParams();
  const { t } = useTranslation();
  const f = useFormat();
  const [result, setResult] = useState<{ for: string; value: Verified | 'missing' | 'offline' } | null>(null);

  useEffect(() => {
    let live = true;
    api<Verified>(`/certificates/${encodeURIComponent(certId)}`)
      .then((v) => live && setResult({ for: certId, value: v }))
      .catch((e: unknown) => live && setResult({ for: certId, value: e instanceof ApiError && e.status === 404 ? 'missing' : 'offline' }));
    return () => {
      live = false;
    };
  }, [certId]);

  const value = result?.for === certId ? result.value : null;
  return (
    <main id="main" tabIndex={-1} className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 px-4 py-10 focus:outline-none">
      {!value && (
        <p role="status" className="text-center text-ink-muted">
          {t('verify.checking')}
        </p>
      )}
      {value === 'missing' && <EmptyState framed icon={SearchX} headingLevel="h1" title={t('verify.missing.title')} body={t('verify.missing.body', { id: certId })} />}
      {value === 'offline' && <EmptyState framed icon={CloudOff} headingLevel="h1" title={t('verify.offline.title')} body={t('verify.offline.body')} />}
      {value && typeof value === 'object' && (
        <section className="flex flex-col gap-4 rounded-xl border-2 border-ink bg-surface p-6 shadow-hard">
          <p className="flex items-center gap-2 font-bold text-success-strong">
            <BadgeCheck aria-hidden className="h-6 w-6" filled />
            {t('verify.valid')}
          </p>
          <h1 className="text-2xl">{value.courseTitle}</h1>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <dt className="text-xs font-semibold text-ink-muted">{t('verify.recipient')}</dt>
              <dd className="font-bold">{value.recipientName}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-ink-muted">{t('verify.issued')}</dt>
              <dd className="font-bold">{f.date(value.issuedAt, 'long')}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-ink-muted">{t('verify.number')}</dt>
              <dd className="font-mono font-bold">{value.id}</dd>
            </div>
          </dl>
        </section>
      )}
      <ButtonLink to="/" variant="tertiary" className="self-center">
        {t('verify.about')}
      </ButtonLink>
    </main>
  );
}
