import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { ArrowLeft, ArrowRight, Award, Copy, FileDown, ImageDown, Linkedin, Share2, Whatsapp } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { Button, ButtonLink, buttonClasses } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Banner } from '../../components/ui/Banner';
import { isPendingCertificate } from '../../data/seed';
import { EmptyState } from '../../components/ui/EmptyState';
import { useToast } from '../../components/ui/Toast';
import { PageHeader } from '../../components/layout/PageHeader';
import { CertificateArt } from '../../components/certificate/CertificateArt';
import { certificateUrl, useCertificate } from '../../components/certificate/useCertificate';
import { getCategory } from '../../data/categories';
import { useFormat } from '../../i18n/format';
import { useLearner } from '../../state/learner';
import { recommendedFor } from '../../lib/recommend';
import { renderCertificatePng, saveBlob } from '../../lib/certificateImage';

/**
 * Certificate detail (references: Certificate, MobileCertificate). Primary action = Share on
 * WhatsApp (how Nigerian learners actually share wins). Download as a real PNG (canvas) or a PDF
 * (print to PDF). Then a gentle "keep the momentum" next course.
 */
export default function CertificatePage() {
  const { certId = '' } = useParams();
  const { t } = useTranslation();
  const f = useFormat();
  const toast = useToast();
  const { state } = useLearner();
  const cert = state.certificates.find((c) => c.id === certId);
  const c = useCertificate(cert);
  const [busy, setBusy] = useState(false);
  // An offline completion showed a provisional certificate; once synced, it has its real number.
  if (!cert && isPendingCertificate(certId)) {
    const real = state.certificates.find((x) => `PENDING-${x.courseId}` === certId);
    if (real) return <Navigate to={`/certificates/${real.id}`} replace />;
  }

  if (!cert || !c) {
    return (
      <EmptyState
        icon={Award}
        headingLevel="h1"
        title={t('certificate.notFound.title')}
        body={t('certificate.notFound.body')}
        action={
          <ButtonLink to="/achievements" variant="primary">
            {t('certificate.notFound.action')}
          </ButtonLink>
        }
      />
    );
  }

  const url = certificateUrl(cert.id);
  const shareText = t('certificate.share.message', { course: c.course.title, url });
  const issued = new Date(cert.issuedAt);
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  // LinkedIn's official "Add certification to profile" link.
  const linkedin =
    'https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME' +
    `&name=${encodeURIComponent(c.course.title)}&organizationName=${encodeURIComponent(t('app.name'))}` +
    `&issueYear=${issued.getFullYear()}&issueMonth=${issued.getMonth() + 1}` +
    `&certUrl=${encodeURIComponent(url)}&certId=${encodeURIComponent(cert.id)}`;
  const next = recommendedFor(state).find((course) => !state.enrolments[course.id] && course.id !== c.course.id);
  const nextTint = next ? getCategory(next.category).color : null;

  const downloadPng = async () => {
    setBusy(true);
    try {
      const blob = await renderCertificatePng(c.data, c.labels);
      saveBlob(blob, `Lumen-certificate-${cert.id}.png`);
      toast.show({ tone: 'success', message: t('certificate.downloaded', { size: Math.max(1, Math.round(blob.size / 1024)) }) });
    } catch {
      toast.show({ tone: 'danger', message: t('certificate.downloadFailed') });
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.show({ tone: 'success', message: t('certificate.copied') });
    } catch {
      toast.show({ tone: 'danger', message: t('certificate.copyFailed', { url }) });
    }
  };

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const pending = isPendingCertificate(cert.id);

  return (
    <div className="flex flex-col gap-6">
      <Link to="/achievements" className="-ml-2 inline-flex min-h-11 w-fit items-center gap-2 rounded-md px-2 font-bold text-ink hover:text-accent print:hidden">
        <ArrowLeft aria-hidden className="h-5 w-5" />
        {t('nav.achievements')}
      </Link>

      <PageHeader
        className="print:hidden"
        eyebrow={
          <Badge tone="celebrate" icon={Award} className="w-fit">
            {t('certificate.earned', { date: f.date(cert.issuedAt, 'medium') })}
          </Badge>
        }
        title={t('certificate.title')}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start">
        {/* Only this block prints, so "Download PDF" = a clean one-page certificate. */}
        <div className="print-area">
          <CertificateArt data={c.data} className="shadow-raised" />
        </div>

        <aside className="flex flex-col gap-4 print:hidden">
          {pending && (
            <Banner tone="info" title={t('certificate.pending.title')}>
              {t('certificate.pending.body')}
            </Banner>
          )}
          {!pending && (
          <>
          <section aria-labelledby="share-title" className="flex flex-col gap-3 rounded-xl bg-surface p-5 md:p-6">
            <h2 id="share-title" className="text-xl">
              {t('certificate.shareTitle')}
            </h2>
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: 'primary', size: 'lg', fullWidth: true })}>
              <Whatsapp aria-hidden className="h-5 w-5 shrink-0" />
              <span>{t('certificate.whatsapp')}</span>
            </a>
            <a href={linkedin} target="_blank" rel="noopener noreferrer" className={buttonClasses({ fullWidth: true })}>
              <Linkedin aria-hidden className="h-5 w-5 shrink-0" />
              <span>{t('certificate.linkedin')}</span>
            </a>
            <Button icon={Copy} fullWidth onClick={copyLink}>
              {t('certificate.copy')}
            </Button>
            {canNativeShare && (
              <Button icon={Share2} variant="tertiary" fullWidth onClick={() => navigator.share({ title: c.course.title, text: shareText, url }).catch(() => undefined)}>
                {t('certificate.more')}
              </Button>
            )}
          </section>

          <section aria-labelledby="download-title" className="flex flex-col gap-3 rounded-xl bg-surface p-5 md:p-6">
            <h2 id="download-title" className="text-xl">
              {t('certificate.downloadTitle')}
            </h2>
            {/* Two equal buttons with short labels, so neither ever wraps. */}
            <div className="grid grid-cols-2 gap-3">
              <Button icon={ImageDown} onClick={downloadPng} loading={busy} fullWidth className="whitespace-nowrap px-4">
                {t('certificate.png')}
              </Button>
              <Button icon={FileDown} onClick={() => window.print()} fullWidth className="whitespace-nowrap px-4">
                {t('certificate.pdf')}
              </Button>
            </div>
            <p className="text-sm text-ink-muted">{t('certificate.pdfHint')}</p>
          </section>
          </>
          )}

          {next && nextTint && (
            <Link to={`/courses/${next.id}`} className="group flex flex-col gap-1 rounded-xl p-5" style={{ background: nextTint.bg }}>
              <span className="text-sm font-bold" style={{ color: nextTint.ink }}>
                {t('certificate.momentum')}
              </span>
              <span className="flex items-center gap-2 font-bold group-hover:underline">
                {t('certificate.nextUp', { course: next.title })}
                <ArrowRight aria-hidden className="h-4 w-4 shrink-0" />
              </span>
              <span className="text-sm text-ink-secondary">{t('certificate.nextMeta', { weeks: t('course.weeks', { count: next.durationWeeks }) })}</span>
            </Link>
          )}
        </aside>
      </div>
    </div>
  );
}
