import { useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  CloudOff,
  Download,
  Flame,
  Sparkles,
  Mail,
  PlayCircle,
  Search,
  SearchX,
  SlidersHorizontal,
  Trash2,
  WifiOff,
} from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { Input } from '../../components/ui/Input';
import { Chip, RemovableChip, StaticChip } from '../../components/ui/Chip';
import { Badge } from '../../components/ui/Badge';
import { ProgressRing } from '../../components/ui/ProgressRing';
import { ProgressBar, SegmentedProgress } from '../../components/ui/ProgressBar';
import { LoadingRegion, SkeletonCourseCard, SkeletonText } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Banner } from '../../components/ui/Banner';
import { StepIndicator } from '../../components/ui/StepIndicator';
import { TabPanel, Tabs } from '../../components/ui/Tabs';
import { Switch } from '../../components/ui/Switch';
import { Modal, BottomSheet } from '../../components/ui/Dialog';
import { useToast } from '../../components/ui/Toast';
import { Card } from '../../components/ui/Card';
import { CourseCard } from '../../components/course/CourseCard';
import { CourseThumbnail } from '../../components/course/CourseThumbnail';
import { CategoryTag } from '../../components/course/CategoryTag';
import { CATEGORIES } from '../../data/categories';
import { COURSES } from '../../data/courses';
import { useFormat } from '../../i18n/format';
import { Row, Section, Sub } from './Section';

export function ButtonSection() {
  const { t } = useTranslation();
  const f = useFormat();
  return (
    <Section id="buttons" title={t('styleguide.buttons.title')} intro={t('styleguide.buttons.intro')}>
      <Sub title={t('styleguide.buttons.variants')}>
        <Row>
          <Button variant="primary" icon={PlayCircle}>{t('styleguide.buttons.primary')}</Button>
          <Button variant="secondary">{t('styleguide.buttons.secondary')}</Button>
          <Button variant="tertiary" iconEnd={ArrowRight}>{t('styleguide.buttons.tertiary')}</Button>
          <Button variant="danger" icon={Trash2}>{t('styleguide.buttons.danger')}</Button>
        </Row>
      </Sub>
      <Sub title={t('styleguide.buttons.special')}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card tone="hero" className="flex flex-col items-start gap-3">
            <p className="text-sm text-accent-muted">{t('styleguide.buttons.onIndigoHint')}</p>
            <Button variant="dark">{t('styleguide.buttons.onIndigo')}</Button>
          </Card>
          <Card tone="inner" className="flex flex-col items-start gap-3">
            <p className="text-sm text-ink-muted">{t('styleguide.buttons.askHint')}</p>
            <Button variant="secondary" icon={Sparkles} className="bg-surface shadow-raised">
              {t('assistant.fabLabel')}
            </Button>
          </Card>
        </div>
      </Sub>
      <Sub title={t('styleguide.buttons.sizes')}>
        <Row>
          <Button variant="primary" size="sm">{t('styleguide.buttons.small')}</Button>
          <Button variant="primary" size="md">{t('styleguide.buttons.medium')}</Button>
          <Button variant="primary" size="lg">{t('styleguide.buttons.large')}</Button>
          <IconButton icon={SlidersHorizontal} label={t('styleguide.buttons.iconOnly')} variant="secondary" />
        </Row>
      </Sub>
      <Sub title={t('styleguide.buttons.states')}>
        <Row>
          <Button variant="primary" disabled>{t('styleguide.buttons.disabled', { amount: f.naira(15000) })}</Button>
          <Button variant="primary" loading>{t('styleguide.buttons.loading')}</Button>
          <Button variant="secondary" icon={Download}>{t('styleguide.buttons.withIcon')}</Button>
        </Row>
      </Sub>
      <Sub title={t('styleguide.buttons.wrapping')}>
        <div className="grid grid-cols-1 max-w-md gap-3">
          <Button variant="primary" size="lg" fullWidth>{t('styleguide.buttons.long')}</Button>
        </div>
      </Sub>
    </Section>
  );
}

export function InputSection() {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  return (
    <Section id="inputs" title={t('styleguide.inputs.title')} intro={t('styleguide.inputs.intro')}>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Input
          label={t('styleguide.inputs.email')}
          type="email"
          leadingIcon={Mail}
          placeholder={t('styleguide.inputs.emailPlaceholder')}
          hint={t('styleguide.inputs.emailHint')}
          autoComplete="email"
        />
        <Input
          label={t('styleguide.inputs.email')}
          type="email"
          defaultValue="amina@"
          error={t('styleguide.inputs.emailError')}
        />
        <Input label={t('styleguide.inputs.disabled')} disabled defaultValue={t('styleguide.inputs.disabledValue')} />
        <div />
        <Input
          className="md:col-span-2"
          size="lg"
          type="search"
          label={t('styleguide.inputs.search')}
          hideLabel
          leadingIcon={Search}
          placeholder={t('styleguide.inputs.searchPlaceholder')}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </div>
    </Section>
  );
}

export function ChipBadgeSection() {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<string[]>(['tech-data']);
  const [active, setActive] = useState(['level', 'free', 'certificate']);
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <Section id="chips" title={t('styleguide.chips.title')} intro={t('styleguide.chips.intro')}>
      <Sub title={t('styleguide.chips.toggle')}>
        <Row>
          {CATEGORIES.map((c) => (
            <Chip key={c.id} icon={c.icon} selected={selected.includes(c.id)} onClick={() => toggle(c.id)}>
              {t(`categories.${c.id}`)}
            </Chip>
          ))}
        </Row>
      </Sub>
      <Sub title={t('styleguide.chips.removable')}>
        <Row>
          {active.map((id) => (
            <RemovableChip
              key={id}
              label={t(`styleguide.chips.filters.${id as 'level' | 'free' | 'certificate'}`)}
              onRemove={() => setActive((a) => a.filter((x) => x !== id))}
            />
          ))}
          {active.length === 0 && (
            <Button variant="tertiary" size="sm" onClick={() => setActive(['level', 'free', 'certificate'])}>
              {t('styleguide.chips.reset')}
            </Button>
          )}
          <StaticChip icon={Flame}>{t('styleguide.chips.static')}</StaticChip>
        </Row>
      </Sub>
      <Sub title={t('styleguide.badges.title')}>
        <Row>
          <CategoryTag category="tech-data" />
          <Badge tone="ink" icon={null}>{t('course.free')}</Badge>
          <Badge tone="accent" icon={null}>{t('progress.upNext')}</Badge>
          <Badge tone="celebrate" icon={Award}>{t('course.certificate')}</Badge>
          <Badge>{t('styleguide.badges.neutral')}</Badge>
          <Badge tone="success">{t('styleguide.badges.success')}</Badge>
          <Badge tone="warning">{t('styleguide.badges.warning')}</Badge>
          <Badge tone="danger">{t('styleguide.badges.danger')}</Badge>
        </Row>
        <p className="mt-3 text-sm text-ink-muted">{t('styleguide.badges.note')}</p>
      </Sub>
    </Section>
  );
}

function RingExample({ done, total, minutesLeft }: { done: number; total: number; minutesLeft: number }) {
  const { t } = useTranslation();
  const complete = done === total;
  const left = total - done;
  return (
    <Card tone="inner" padding="sm" className="flex flex-col items-center gap-3 text-center">
      <ProgressRing
        value={(done / total) * 100}
        size={112}
        stroke={12}
        tone={complete ? 'success' : 'accent'}
        label={t('styleguide.progress.ringLabel')}
        valueText={t('progress.modulesDone', { done, total })}
      >
        {complete ? (
          <CheckCircle2 aria-hidden className="h-10 w-10 text-success" />
        ) : (
          <>
            <span aria-hidden className="text-xl font-bold">{t('progress.fraction', { done, total })}</span>
            <span aria-hidden className="text-xs text-ink-muted">{t('progress.modulesUnit', { count: total })}</span>
          </>
        )}
      </ProgressRing>
      <p className="text-sm font-semibold">{t('progress.modulesDone', { done, total })}</p>
      <p className="text-sm text-ink-muted">
        {complete ? t('progress.complete') : t('progress.leftWithTime', { count: left, minutes: minutesLeft })}
      </p>
    </Card>
  );
}

export function ProgressSection() {
  const { t } = useTranslation();
  const f = useFormat();
  const done = 3;
  const total = 5;
  const modules = t('progress.modulesDone', { done, total });
  return (
    <Section id="progress" title={t('styleguide.progress.title')} intro={t('styleguide.progress.intro')}>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card tone="hero" className="flex flex-col gap-3">
          <p className="text-sm text-accent-muted">{t('styleguide.progress.heroHint')}</p>
          <p className="font-display text-xl font-extrabold tracking-tight">{t('progress.toCertificate', { count: total - done })}</p>
          <SegmentedProgress total={total} done={done} size="lg" tone="inverse" label={t('styleguide.progress.ringLabel')} valueText={modules} />
        </Card>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-ink-muted">{t('styleguide.progress.segmented')}</p>
          <SegmentedProgress total={total} done={done} label={t('styleguide.progress.ringLabel')} valueText={modules} />
          <p className="text-sm font-semibold">{modules}</p>
          <p className="mt-2 text-sm text-ink-muted">{t('styleguide.progress.bars')}</p>
          <ProgressBar size="sm" value={50} label={t('styleguide.progress.weeklyGoal')} valueText={t('progress.hoursOf', { done: f.decimal(1.5), total: 3 })} />
          <p className="text-sm font-semibold">{t('progress.hoursOf', { done: f.decimal(1.5), total: 3 })}</p>
        </div>
        <Card tone="celebrate" className="flex flex-col gap-1">
          <p className="text-sm font-bold">{t('styleguide.progress.celebrate')}</p>
          <p className="inline-flex items-center gap-2 font-display text-2xl font-extrabold tracking-tight text-ink">
            <Flame aria-hidden filled className="h-6 w-6 shrink-0" />
            {t('dashboard.streak.days', { count: 4 })}
          </p>
        </Card>
      </div>
      <Sub title={t('styleguide.progress.rings')} className="mt-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <RingExample done={0} total={9} minutesLeft={180} />
          <RingExample done={3} total={9} minutesLeft={120} />
          <RingExample done={7} total={9} minutesLeft={40} />
          <RingExample done={9} total={9} minutesLeft={0} />
        </div>
      </Sub>
    </Section>
  );
}

export function CardSection() {
  const { t } = useTranslation();
  return (
    <Section id="cards" title={t('styleguide.cards.title')} intro={t('styleguide.cards.intro')}>
      <Sub title={t('styleguide.cards.thumbnails')}>
        <ul className="flex flex-wrap gap-3">
          {CATEGORIES.map((c) => (
            <li key={c.id} className="flex flex-col items-center gap-2">
              <CourseThumbnail category={c.id} iconSize="sm" className="h-16 w-16 rounded-lg" />
              <span className="w-20 text-center text-xs font-semibold text-ink-muted">{t(`categories.${c.id}`)}</span>
            </li>
          ))}
        </ul>
      </Sub>
      <Sub title={t('styleguide.cards.grid')}>
        {/* Cards sit on paper in the app, so the demo grid does too. */}
        <div className="grid grid-cols-1 gap-4 rounded-lg bg-surface-canvas p-4 sm:grid-cols-2 xl:grid-cols-3">
          {COURSES.slice(0, 6).map((c) => (
            <CourseCard key={c.id} course={c} />
          ))}
        </div>
      </Sub>
      <Sub title={t('styleguide.cards.compact')}>
        <div className="grid max-w-xl grid-cols-1 gap-3 rounded-lg bg-surface-canvas p-4">
          {COURSES.slice(0, 2).map((c) => (
            <CourseCard key={c.id} course={c} layout="horizontal" />
          ))}
        </div>
      </Sub>
    </Section>
  );
}

export function StatesSection() {
  const { t } = useTranslation();
  return (
    <Section id="states" title={t('styleguide.states.title')} intro={t('styleguide.states.intro')}>
      <Sub title={t('styleguide.states.loading')}>
        <LoadingRegion className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <SkeletonCourseCard />
          <div className="flex flex-col gap-4">
            <SkeletonCourseCard layout="horizontal" />
            <SkeletonText lines={4} />
          </div>
        </LoadingRegion>
      </Sub>
      <Sub title={t('styleguide.states.empty')}>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card tone="inner" padding="none">
            <EmptyState
              icon={SearchX}
              headingLevel="h4"
              title={t('explore.empty.title')}
              body={t('explore.empty.body')}
              action={<Button variant="primary">{t('explore.empty.action')}</Button>}
            />
          </Card>
          <Card tone="inner" padding="none">
            <EmptyState
              icon={WifiOff}
              tone="error"
              headingLevel="h4"
              title={t('errors.network.title')}
              body={t('errors.network.body')}
              action={<Button variant="primary">{t('errors.retry')}</Button>}
            />
          </Card>
          <Card tone="inner" padding="none">
            <EmptyState
              icon={CloudOff}
              headingLevel="h4"
              title={t('offline.nothingDownloaded.title')}
              body={t('offline.nothingDownloaded.body')}
              action={<Button variant="primary">{t('offline.nothingDownloaded.action')}</Button>}
            />
          </Card>
        </div>
      </Sub>
      <Sub title={t('styleguide.states.banners')}>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <Banner tone="info" title={t('styleguide.banners.infoTitle')} live="none">{t('styleguide.banners.infoBody')}</Banner>
          <Banner tone="success" title={t('styleguide.banners.successTitle')} live="none">{t('styleguide.banners.successBody')}</Banner>
          <Banner tone="warning" title={t('styleguide.banners.warningTitle')} live="none">{t('styleguide.banners.warningBody')}</Banner>
          <Banner
            tone="danger"
            title={t('styleguide.banners.dangerTitle')}
            live="none"
            action={<Button size="sm">{t('errors.retry')}</Button>}
          >
            {t('styleguide.banners.dangerBody')}
          </Banner>
          <Banner tone="offline" title={t('offline.title')} live="none" className="lg:col-span-2" onDismiss={() => undefined}>
            {t('offline.body')}
          </Banner>
        </div>
      </Sub>
    </Section>
  );
}

type TabId = 'progress' | 'completed' | 'downloads';
const TAB_IDS: TabId[] = ['progress', 'completed', 'downloads'];

export function NavigationSection() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<TabId>('progress');
  const [notify, setNotify] = useState({ deadlines: true, weeklyGoal: false });
  return (
    <Section id="navigation" title={t('styleguide.navigation.title')} intro={t('styleguide.navigation.intro')}>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <Sub title={t('styleguide.navigation.steps')}>
          <Card tone="inner" padding="sm" className="flex flex-col gap-6">
            <StepIndicator
              steps={[t('enrol.steps.confirm'), t('enrol.steps.pay'), t('enrol.steps.done')]}
              current={1}
            />
            <StepIndicator steps={[t('enrol.steps.confirm'), t('enrol.steps.done')]} current={0} />
          </Card>
        </Sub>
        <Sub title={t('styleguide.navigation.tabs')}>
          <Card tone="inner" padding="sm">
            <Tabs<TabId>
              idBase="sg-tabs"
              label={t('nav.learning')}
              value={tab}
              onChange={setTab}
              tabs={[
                { id: 'progress', label: t('learning.tabs.inProgress'), count: 2 },
                { id: 'completed', label: t('learning.tabs.completed'), count: 1 },
                { id: 'downloads', label: t('learning.tabs.downloads'), count: 0 },
              ]}
            />
            {TAB_IDS.map((id) => (
              <TabPanel key={id} idBase="sg-tabs" id={id} active={tab === id}>
                <p className="py-4 text-sm text-ink-muted">{t('styleguide.navigation.panel', { tab: t(`learning.tabs.${id === 'progress' ? 'inProgress' : id}`) })}</p>
              </TabPanel>
            ))}
          </Card>
        </Sub>
        <Sub title={t('styleguide.navigation.switches')}>
          <Card tone="inner" padding="sm" className="flex flex-col">
            <Switch
              label={t('settings.notifications.deadlines')}
              description={t('settings.notifications.deadlinesHint')}
              checked={notify.deadlines}
              onChange={(v) => setNotify((n) => ({ ...n, deadlines: v }))}
            />
            <Switch
              label={t('settings.notifications.weeklyGoal')}
              checked={notify.weeklyGoal}
              onChange={(v) => setNotify((n) => ({ ...n, weeklyGoal: v }))}
            />
          </Card>
        </Sub>
      </div>
    </Section>
  );
}

export function OverlaySection() {
  const { t } = useTranslation();
  const toast = useToast();
  const f = useFormat();
  const [modal, setModal] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [panel, setPanel] = useState(false);
  return (
    <Section id="overlays" title={t('styleguide.overlays.title')} intro={t('styleguide.overlays.intro')}>
      <Row>
        <Button onClick={() => setModal(true)}>{t('styleguide.overlays.openModal')}</Button>
        <Button onClick={() => setSheet(true)} icon={SlidersHorizontal}>{t('styleguide.overlays.openSheet')}</Button>
        <Button onClick={() => setPanel(true)}>{t('styleguide.overlays.openPanel')}</Button>
        <Button
          onClick={() => toast.show({ tone: 'success', message: t('styleguide.overlays.toastSuccess', { size: f.decimal(4.2) }) })}
        >
          {t('styleguide.overlays.toast')}
        </Button>
        <Button
          onClick={() =>
            toast.show({
              tone: 'danger',
              message: t('styleguide.overlays.toastError'),
              action: { label: t('errors.retry'), onClick: () => undefined },
            })
          }
        >
          {t('styleguide.overlays.toastWithAction')}
        </Button>
      </Row>

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title={t('styleguide.overlays.modalTitle')}
        footer={
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button onClick={() => setModal(false)}>{t('styleguide.overlays.modalCancel')}</Button>
            <Button variant="primary" onClick={() => setModal(false)}>{t('styleguide.overlays.modalConfirm')}</Button>
          </div>
        }
      >
        <p className="text-ink-secondary">{t('styleguide.overlays.modalBody')}</p>
      </Modal>

      <BottomSheet
        open={sheet}
        onClose={() => setSheet(false)}
        title={t('styleguide.overlays.sheetTitle')}
        footer={
          <Button variant="primary" fullWidth onClick={() => setSheet(false)}>
            {t('styleguide.overlays.sheetApply', { count: 12 })}
          </Button>
        }
      >
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <Chip key={c.id} icon={c.icon}>{t(`categories.${c.id}`)}</Chip>
          ))}
        </div>
      </BottomSheet>

      <BottomSheet open={panel} onClose={() => setPanel(false)} title={t('styleguide.overlays.panelTitle')} mobile="full" desktop="side">
        <p className="text-ink-secondary">{t('styleguide.overlays.panelBody')}</p>
      </BottomSheet>
    </Section>
  );
}
