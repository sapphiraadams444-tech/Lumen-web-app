import { useTranslation } from 'react-i18next';
import { categoryColors, colors, borderRadius, boxShadow } from '../../design/tokens';
import { CATEGORIES } from '../../data/categories';
import { contrastRatio } from '../../lib/contrast';
import { useFormat } from '../../i18n/format';
import { cn } from '../../lib/cn';
import { Badge } from '../../components/ui/Badge';
import { Section, Sub } from './Section';

/** Which pair the contrast ratio is measured on (shown under each swatch). */
type Pair = 'whiteOn' | 'inkOn' | 'onWhite' | 'ownInk' | 'strongOnSoft' | 'onSidebar' | 'onPaper';
type RoleKey =
  | 'accent'
  | 'ink'
  | 'inkMuted'
  | 'paper'
  | 'white'
  | 'celebrate'
  | 'success'
  | 'danger'
  | 'warning'
  | 'accentStrong'
  | 'accentSoft'
  | 'accentTrack'
  | 'line'
  | 'lineOutline'
  | 'lineStrong'
  | 'sidebar';

interface SwatchSpec {
  name: string;
  hex: string;
  /** Text colour on the tile itself. */
  on: string;
  role: RoleKey;
  pair: Pair;
  /** [foreground, background] for the ratio. */
  check: [string, string];
  outlined?: boolean;
}

const W = colors.white;
const INK = colors.ink.DEFAULT;

const ACTION: SwatchSpec[] = [
  { name: 'accent', hex: colors.accent.DEFAULT, on: W, role: 'accent', pair: 'whiteOn', check: [W, colors.accent.DEFAULT] },
  { name: 'ink', hex: INK, on: W, role: 'ink', pair: 'onWhite', check: [INK, W] },
  { name: 'ink-muted', hex: colors.ink.muted, on: W, role: 'inkMuted', pair: 'onPaper', check: [colors.ink.muted, colors.surface.canvas] },
  { name: 'surface-canvas', hex: colors.surface.canvas, on: INK, role: 'paper', pair: 'inkOn', check: [INK, colors.surface.canvas], outlined: true },
  { name: 'surface', hex: W, on: INK, role: 'white', pair: 'inkOn', check: [INK, W], outlined: true },
];

const CELEBRATE: SwatchSpec[] = [
  { name: 'celebrate', hex: colors.celebrate.DEFAULT, on: INK, role: 'celebrate', pair: 'inkOn', check: [INK, colors.celebrate.DEFAULT] },
  { name: 'success', hex: colors.success.DEFAULT, on: W, role: 'success', pair: 'whiteOn', check: [W, colors.success.DEFAULT] },
  { name: 'danger', hex: colors.danger.DEFAULT, on: W, role: 'danger', pair: 'whiteOn', check: [W, colors.danger.DEFAULT] },
  { name: 'warning', hex: colors.warning.DEFAULT, on: W, role: 'warning', pair: 'whiteOn', check: [W, colors.warning.DEFAULT] },
];

const SUPPORT: SwatchSpec[] = [
  { name: 'accent-strong', hex: colors.accent.strong, on: W, role: 'accentStrong', pair: 'strongOnSoft', check: [colors.accent.strong, colors.accent.soft] },
  { name: 'accent-soft', hex: colors.accent.soft, on: colors.accent.strong, role: 'accentSoft', pair: 'strongOnSoft', check: [colors.accent.strong, colors.accent.soft] },
  { name: 'accent-track', hex: colors.accent.track, on: INK, role: 'accentTrack', pair: 'inkOn', check: [INK, colors.accent.track] },
  { name: 'line', hex: colors.line.DEFAULT, on: INK, role: 'line', pair: 'inkOn', check: [INK, colors.line.DEFAULT] },
  { name: 'line-outline', hex: colors.line.outline, on: INK, role: 'lineOutline', pair: 'onWhite', check: [colors.line.outline, W] },
  { name: 'line-strong', hex: colors.line.strong, on: W, role: 'lineStrong', pair: 'onWhite', check: [colors.line.strong, W] },
  { name: 'sidebar', hex: colors.sidebar.DEFAULT, on: colors.sidebar.text, role: 'sidebar', pair: 'onSidebar', check: [colors.sidebar.text, colors.sidebar.DEFAULT] },
];

function RatioBadge({ fg, bg }: { fg: string; bg: string }) {
  const { t } = useTranslation();
  const f = useFormat();
  const ratio = contrastRatio(fg, bg);
  const level = ratio >= 4.5 ? 'aa' : ratio >= 3 ? 'ui' : 'decorative';
  return (
    <Badge tone={level === 'aa' ? 'success' : level === 'ui' ? 'warning' : 'neutral'} icon={level === 'decorative' ? null : undefined}>
      {t(`styleguide.colors.level.${level}`, { ratio: f.decimal(ratio) })}
    </Badge>
  );
}

function Tile({ hex, on, outlined }: { hex: string; on: string; outlined?: boolean }) {
  return (
    <span
      className={cn('flex h-20 items-end rounded-lg px-3 py-2 text-xs font-bold', outlined && 'border-1.5 border-line')}
      style={{ background: hex, color: on }}
    >
      {hex}
    </span>
  );
}

function Swatch({ spec }: { spec: SwatchSpec }) {
  const { t } = useTranslation();
  return (
    <li className="flex flex-col gap-2">
      <Tile hex={spec.hex} on={spec.on} outlined={spec.outlined} />
      <span className="text-sm font-bold">{t(`styleguide.colors.roles.${spec.role}.name`)}</span>
      <code className="text-xs text-ink-muted">{spec.name}</code>
      <span className="text-sm text-ink-muted">{t(`styleguide.colors.roles.${spec.role}.use`)}</span>
      <span className="text-xs text-ink-muted">{t(`styleguide.colors.pair.${spec.pair}`)}</span>
      <RatioBadge fg={spec.check[0]} bg={spec.check[1]} />
    </li>
  );
}

const grid = 'grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5';

export function ColourSection() {
  const { t } = useTranslation();
  return (
    <Section id="colours" title={t('styleguide.colors.title')} intro={t('styleguide.colors.intro')}>
      <Sub title={t('styleguide.colors.groups.action')}>
        <ul className={grid}>
          {ACTION.map((s) => (
            <Swatch key={s.name} spec={s} />
          ))}
        </ul>
      </Sub>
      <Sub title={t('styleguide.colors.groups.categories')}>
        <ul className={cn(grid, 'lg:grid-cols-6')}>
          {CATEGORIES.map((c) => {
            const tint = categoryColors[c.id];
            return (
              <li key={c.id} className="flex flex-col gap-2">
                <Tile hex={tint.bg} on={tint.ink} />
                <span className="text-sm font-bold">{t(`categories.${c.id}`)}</span>
                <span className="text-sm text-ink-muted">{t('styleguide.colors.categoryInk', { hex: tint.ink })}</span>
                <span className="text-xs text-ink-muted">{t('styleguide.colors.pair.ownInk')}</span>
                <RatioBadge fg={tint.ink} bg={tint.bg} />
              </li>
            );
          })}
        </ul>
      </Sub>
      <Sub title={t('styleguide.colors.groups.celebrate')}>
        <ul className={grid}>
          {CELEBRATE.map((s) => (
            <Swatch key={s.name} spec={s} />
          ))}
        </ul>
      </Sub>
      <Sub title={t('styleguide.colors.groups.support')}>
        <ul className={cn(grid, 'lg:grid-cols-7')}>
          {SUPPORT.map((s) => (
            <Swatch key={s.name} spec={s} />
          ))}
        </ul>
      </Sub>
    </Section>
  );
}

const TYPE_ROLES = [
  { id: 'display', className: 'font-display text-4xl font-extrabold md:text-5xl' },
  { id: 'h1', className: 'font-display text-3xl font-extrabold tracking-tight' },
  { id: 'h2', className: 'font-display text-xl font-extrabold tracking-tight' },
  { id: 'bodyLarge', className: 'text-lg' },
  { id: 'body', className: 'text-base' },
  { id: 'small', className: 'text-sm font-semibold' },
  { id: 'caption', className: 'text-xs' },
] as const;

export function TypeSection() {
  const { t } = useTranslation();
  return (
    <Section id="type" title={t('styleguide.type.title')} intro={t('styleguide.type.intro')}>
      <ul className="flex flex-col">
        {TYPE_ROLES.map((r) => (
          <li key={r.id} className="flex flex-col gap-2 border-t border-line py-4 sm:flex-row sm:items-baseline sm:gap-6">
            <span className="flex shrink-0 flex-col sm:w-56">
              <span className="text-sm font-bold">{t(`styleguide.type.roles.${r.id}.name`)}</span>
              <span className="text-xs text-ink-muted">{t(`styleguide.type.roles.${r.id}.spec`)}</span>
            </span>
            <span className={cn('min-w-0', r.className)}>{t(`styleguide.type.roles.${r.id}.sample`)}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const SPACING_SAMPLES = [4, 8, 12, 16, 24, 32, 48];
const RADII = [
  { token: 'md', id: 'input' },
  { token: 'lg', id: 'inner' },
  { token: 'xl', id: 'tile' },
  { token: 'full', id: 'pill' },
] as const;

export function SpacingSection() {
  const { t } = useTranslation();
  return (
    <Section id="spacing" title={t('styleguide.spacing.title')} intro={t('styleguide.spacing.intro')}>
      <Sub title={t('styleguide.spacing.scale')}>
        <ul className="flex flex-wrap items-end gap-6">
          {SPACING_SAMPLES.map((px) => (
            <li key={px} className="flex flex-col items-center gap-2">
              <span aria-hidden className="rounded-sm" style={{ width: px, height: px, background: categoryColors['tech-data'].bg }} />
              <code className="text-xs font-bold">{t('styleguide.spacing.px', { px })}</code>
            </li>
          ))}
        </ul>
      </Sub>
      <Sub title={t('styleguide.spacing.radiusTitle')}>
        <ul className="flex flex-wrap gap-6">
          {RADII.map((r) => (
            <li key={r.id} className="flex flex-col items-center gap-2">
              <span aria-hidden className="h-12 w-16 border-1.5 border-line-outline bg-surface-canvas" style={{ borderRadius: borderRadius[r.token] }} />
              <span className="text-xs font-bold">{t(`styleguide.spacing.radius.${r.id}`)}</span>
            </li>
          ))}
        </ul>
      </Sub>
      <Sub title={t('styleguide.spacing.elevation')}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="flex h-24 items-center justify-center rounded-xl bg-surface-canvas p-3 text-center">
            <span className="text-xs font-bold">{t('styleguide.spacing.shadow.flat')}</span>
          </div>
          <div className="flex h-24 items-center justify-center rounded-xl bg-surface p-3 text-center" style={{ boxShadow: boxShadow.raised }}>
            <span className="text-xs font-bold">{t('styleguide.spacing.shadow.raised')}</span>
          </div>
          <div className="flex h-24 items-center justify-center rounded-xl border-2 border-ink bg-surface p-3 text-center shadow-hard">
            <span className="text-xs font-bold">{t('styleguide.spacing.shadow.hard')}</span>
          </div>
        </div>
        <p className="mt-4 text-sm text-ink-muted">{t('styleguide.spacing.tap')}</p>
      </Sub>
    </Section>
  );
}

/** Phase 6 readiness check: test data, not UI copy. Yoruba and Igbo tone marks plus the naira sign. */
const GLYPH_LINE = 'Ẹ kú àárọ̀ · Ọmọ ṣé · Ị̀gbò ụ́mụ̀ ṅ · ₦15,000';

export function GlyphSection() {
  const { t } = useTranslation();
  return (
    <Section id="glyphs" title={t('styleguide.glyphs.title')} intro={t('styleguide.glyphs.intro')}>
      <ul className="flex flex-col">
        <li className="flex flex-col gap-2 border-t border-line py-4">
          <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">{t('styleguide.glyphs.display')}</span>
          <p lang="yo" data-glyph-test="display" className="font-display text-3xl font-extrabold tracking-tight">
            {GLYPH_LINE}
          </p>
        </li>
        <li className="flex flex-col gap-2 border-t border-line py-4">
          <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">{t('styleguide.glyphs.body')}</span>
          <p lang="yo" data-glyph-test="body" className="font-sans text-2xl">
            {GLYPH_LINE}
          </p>
        </li>
      </ul>
      <p className="mt-2 max-w-prose text-sm text-ink-muted">{t('styleguide.glyphs.note')}</p>
    </Section>
  );
}
