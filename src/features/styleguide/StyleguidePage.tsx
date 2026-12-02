import { Languages, WifiOff } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/ui/Card';
import { Switch } from '../../components/ui/Switch';
import { LiteModeSwitch } from '../../components/layout/LiteModeToggle';
import { useDev } from '../../state/dev';
import { ColourSection, GlyphSection, SpacingSection, TypeSection } from './FoundationSections';
import {
  ButtonSection,
  CardSection,
  ChipBadgeSection,
  InputSection,
  NavigationSection,
  OverlaySection,
  ProgressSection,
  StatesSection,
} from './ComponentSections';

const SECTIONS = [
  'colours',
  'type',
  'spacing',
  'buttons',
  'inputs',
  'chips',
  'progress',
  'cards',
  'states',
  'navigation',
  'overlays',
  'glyphs',
] as const;

/** /styleguide: the mini design system for the case study, and a live stress-test bench. */
export default function StyleguidePage() {
  const { t } = useTranslation();
  const { flags, setFlag } = useDev();

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-2 pb-3">
        <p className="text-sm font-semibold text-accent-strong">{t('styleguide.eyebrow')}</p>
        <h1 className="text-3xl md:text-4xl">{t('styleguide.title')}</h1>
        <p className="max-w-prose text-ink-muted">{t('styleguide.intro')}</p>
      </header>

      <Card as="section" aria-labelledby="sg-controls" padding="sm" className="flex flex-col gap-1">
        <h2 id="sg-controls" className="px-2 pb-2 text-base font-bold">
          {t('styleguide.controls.title')}
        </h2>
        <Switch
          className="px-2"
          icon={Languages}
          label={t('styleguide.controls.longText')}
          description={t('styleguide.controls.longTextHint')}
          checked={flags.pseudoLocale}
          onChange={(v) => setFlag('pseudoLocale', v)}
        />
        <LiteModeSwitch className="px-2" />
        <Switch
          className="px-2"
          icon={WifiOff}
          label={t('styleguide.controls.offline')}
          description={t('styleguide.controls.offlineHint')}
          checked={flags.simulateOffline}
          onChange={(v) => setFlag('simulateOffline', v)}
        />
      </Card>

      <nav aria-label={t('styleguide.contents')}>
        <ul className="flex flex-wrap gap-2">
          {SECTIONS.map((id) => (
            <li key={id}>
              <a
                href={`#${id}`}
                className="inline-flex min-h-11 items-center rounded-full border-1.5 border-line-outline bg-surface px-4 text-sm font-semibold text-ink hover:border-ink"
              >
                {t(`styleguide.sections.${id}`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <ColourSection />
      <TypeSection />
      <SpacingSection />
      <ButtonSection />
      <InputSection />
      <ChipBadgeSection />
      <ProgressSection />
      <CardSection />
      <StatesSection />
      <NavigationSection />
      <OverlaySection />
      <GlyphSection />
    </div>
  );
}
