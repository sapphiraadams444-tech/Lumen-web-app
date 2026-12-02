import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { LogoMark } from '../layout/Logo';
import { useSettings } from '../../state/settings';
import { cn } from '../../lib/cn';
import { colors } from '../../design/tokens';

export interface CertificateData {
  id: string;
  learnerName: string;
  courseTitle: string;
  instructorName: string;
  issuedLabel: string; // formatted date
  detailLabel: string; // e.g. "6 hours · Beginner"
}

/**
 * The designed certificate (reference: Certificate): white sheet, indigo frame, a pale indigo
 * corner with a light adire dot texture (decoration, off in Lite mode), left-aligned type.
 * Sizes use container units (cqi), so the same layout scales from a gallery thumbnail to full width.
 */
export function CertificateArt({ data, className }: { data: CertificateData; className?: string }) {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const fs = (cqi: number): CSSProperties => ({ fontSize: `${cqi}cqi`, lineHeight: 1.2 });

  return (
    <div
      className={cn('relative aspect-[1.414/1] w-full overflow-hidden rounded-xl bg-surface text-ink', className)}
      style={{ containerType: 'inline-size', padding: '2cqi' }}
      role="img"
      aria-label={t('certificate.artLabel', { name: data.learnerName, course: data.courseTitle, date: data.issuedLabel, id: data.id })}
    >
      <div aria-hidden className="relative flex h-full flex-col overflow-hidden rounded-lg border-accent" style={{ borderWidth: '0.3cqi', padding: '5cqi 6cqi 4cqi' }}>
        <div
          data-decorative
          className="absolute right-0 top-0 bg-accent-soft"
          style={{
            width: '26cqi',
            height: '26cqi',
            borderBottomLeftRadius: '26cqi',
            backgroundImage: settings.liteMode ? undefined : `radial-gradient(color-mix(in srgb, ${colors.accent.strong} 12%, transparent) 0.26cqi, transparent 0.33cqi)`,
            backgroundSize: '2.6cqi 2.6cqi',
          }}
        />
        <div className="relative flex items-center" style={{ gap: '1.2cqi' }}>
          <LogoMark className="!h-[4.5cqi] !w-[4.5cqi]" />
          <span className="font-display font-extrabold" style={{ ...fs(3), letterSpacing: '-0.02em' }}>
            {t('app.name')}
          </span>
        </div>

        <div className="relative flex flex-1 flex-col justify-center" style={{ gap: '1.4cqi' }}>
          <p className="font-bold uppercase text-accent" style={{ ...fs(1.6), letterSpacing: '0.15em' }}>
            {t('certificate.heading')}
          </p>
          <p className="text-ink-muted" style={fs(1.9)}>
            {t('certificate.certifies')}
          </p>
          <p className="font-display font-extrabold" style={{ ...fs(6.2), letterSpacing: '-0.03em', lineHeight: 1 }}>
            {data.learnerName}
          </p>
          <p className="text-ink-muted" style={fs(1.9)}>
            {t('certificate.completed')}
          </p>
          <p className="font-display font-extrabold text-accent" style={{ ...fs(3.4), letterSpacing: '-0.02em' }}>
            {data.courseTitle}
          </p>
          <p className="text-ink-muted" style={fs(1.6)}>
            {data.detailLabel}
          </p>
        </div>

        <div className="relative flex flex-wrap border-t border-line" style={{ gap: '1.5cqi 4cqi', paddingTop: '2cqi', ...fs(1.6) }}>
          <p className="flex flex-col">
            <span className="text-ink-muted">{t('certificate.instructor')}</span>
            <b>{data.instructorName}</b>
          </p>
          <p className="flex flex-col">
            <span className="text-ink-muted">{t('certificate.dateLabel')}</span>
            <b>{data.issuedLabel}</b>
          </p>
          <p className="flex flex-col">
            <span className="text-ink-muted">{t('certificate.idLabel')}</span>
            <b>{data.id}</b>
          </p>
        </div>
      </div>
    </div>
  );
}
