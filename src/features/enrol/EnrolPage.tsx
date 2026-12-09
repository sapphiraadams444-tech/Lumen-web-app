import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Info,
  Landmark,
  Lock,
  PartyPopper,
  RefreshCw,
  X,
} from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { Button, ButtonLink } from '../../components/ui/Button';
import { Banner } from '../../components/ui/Banner';
import { Input } from '../../components/ui/Input';
import { StepIndicator } from '../../components/ui/StepIndicator';
import { useToast } from '../../components/ui/Toast';
import { Logo } from '../../components/layout/Logo';
import { OfflineBanner } from '../../components/layout/OfflineBanner';
import { CourseThumbnail } from '../../components/course/CourseThumbnail';
import { NotFound } from '../errors/pages';
import { getCategory } from '../../data/categories';
import { getCourse, lessonCount } from '../../data/courses';
import { isCourseComingSoon } from '../../shared/courseAvailability';
import type { Course } from '../../data/types';
import type { PaymentMethod } from '../../data/seed';
import { splitInstalments, useFormat } from '../../i18n/format';
import { newId, useLearner } from '../../state/learner';
import { ApiError, isNetworkError } from '../../lib/api';
import { useServerConfig } from '../../lib/config';
import { useDownloads } from '../../state/downloads';
import { useDev } from '../../state/dev';
import { useOnline } from '../../state/network';
import { allLessons, lessonKey } from '../../lib/progress';
import { lessonPath } from '../../lib/recommend';
import { cn } from '../../lib/cn';
import { useNow } from '../../hooks/useNow';
import { usePublishHeight } from '../../hooks/usePublishHeight';

type Step = 'confirm' | 'pay' | 'success';
const DEMO_CARD = { number: '4242 4242 4242 4242', expiry: '12/28', cvc: '123' };
/** Test mode: this card number asks the test payment provider for a decline. Card details never leave the device. */
const FAILING_CARD = '4000000000000002';
const PAY_FORM = 'pay-form';
const MONTH_MS = 30 * 86_400_000;

function useSteps(course: Course) {
  const { t } = useTranslation();
  const free = course.priceNaira === 0;
  const ids: Step[] = free ? ['confirm', 'success'] : ['confirm', 'pay', 'success'];
  const labels = ids.map((id) => t(`enrol.steps.${id === 'success' ? 'done' : id}`));
  return { ids, labels };
}

/** The flow header: logo, "Enrol", the steps and a way out (references: EnrolConfirm, MobileEnrolConfirm). */
function FlowHeader({ course, step }: { course: Course; step: Step }) {
  const { t } = useTranslation();
  const { ids, labels } = useSteps(course);
  const current = ids.indexOf(step);
  const leave =
    step === 'success' ? null : (
      <Link
        to={`/courses/${course.id}`}
        aria-label={t('enrol.leave')}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-1.5 border-line-outline text-ink hover:border-ink"
      >
        <X aria-hidden className="h-5 w-5" />
      </Link>
    );
  return (
    <div className="sticky top-0 z-nav bg-surface-canvas px-3 pt-3 md:px-5 md:pt-5">
      <header className="mx-auto flex min-h-16 max-w-content items-center gap-4 rounded-lg bg-surface px-3 py-2 md:px-5">
        {/* Phones: way out on the left, "Step 1 of 3 · Confirm" and segments. */}
        <div className="flex min-w-0 flex-1 items-center gap-3 md:hidden">
          {leave}
          <StepIndicator steps={labels} current={current} variant="compact" className="flex-1" />
        </div>
        <div className="hidden min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-2 md:flex">
          <span className="flex items-center gap-3">
            <Logo to={null} />
            <span className="text-ink-muted">{t('enrol.headerTitle')}</span>
          </span>
          <StepIndicator steps={labels} current={current} className="ml-auto" />
          {leave}
        </div>
      </header>
    </div>
  );
}

function Shell({ course, step, aside, bar, children }: { course: Course; step: Step; aside?: ReactNode; bar?: ReactNode; children: ReactNode }) {
  return (
    <>
      <FlowHeader course={course} step={step} />
      <OfflineBanner />
      <main
        id="main"
        tabIndex={-1}
        className={cn(
          'mx-auto grid w-full flex-1 grid-cols-1 gap-6 px-4 py-6 focus:outline-none md:px-5 md:py-8',
          aside ? 'max-w-content items-start lg:grid-cols-[minmax(0,1fr)_22rem]' : 'max-w-2xl',
          !!bar && 'pb-32 md:pb-8',
        )}
      >
        <section className="flex min-w-0 flex-col gap-5">{children}</section>
        {aside && <aside className="hidden md:block lg:sticky lg:top-28">{aside}</aside>}
      </main>
      {bar}
    </>
  );
}

/** Phones: the amount and the one primary action stay in thumb reach (reference: MobileEnrolPay). */
function StickyBar({ label, amount, children }: { label: string; amount: string; children: ReactNode }) {
  const ref = usePublishHeight<HTMLDivElement>('--action-bar-h');
  return (
    <div ref={ref} className="fixed inset-x-0 bottom-0 z-nav border-t border-line bg-surface px-4 pb-safe pt-3 md:hidden">
      <div className="flex items-center gap-4 pb-3">
        <p className="flex min-w-0 flex-1 flex-col">
          <span className="text-xs font-semibold text-ink-muted">{label}</span>
          <span className="whitespace-nowrap font-display text-xl font-extrabold">{amount}</span>
        </p>
        {children}
      </div>
    </div>
  );
}

/** The course in its category tint: what you're about to join. */
function CourseBox({ course }: { course: Course }) {
  const { t } = useTranslation();
  const tint = getCategory(course.category).color;
  return (
    <div className="flex items-center gap-4 rounded-xl p-4 md:p-5" style={{ background: tint.bg }}>
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-surface">
        <CourseThumbnail category={course.category} iconSize="sm" className="h-14 w-14 rounded-lg" />
      </span>
      <div className="min-w-0">
        <p className="font-display text-lg font-extrabold leading-6">{course.title}</p>
        <p className="text-sm font-semibold text-ink-secondary">
          {t('enrol.summaryMetaFull', {
            level: t(`course.level.${course.level}`),
            weeks: t('course.weeks', { count: course.durationWeeks }),
            lessons: t('courseDetails.lessons', { count: lessonCount(course) }),
            instructor: course.instructor.name,
          })}
        </p>
      </div>
    </div>
  );
}

/** The Enrol / Pay card: 2px ink border and a hard shadow (the only place that shadow is used). */
function HardCard({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-4 rounded-xl border-2 border-ink bg-surface p-6 shadow-hard">{children}</div>;
}

/* ───────── Step 1: confirm ───────── */

function ConfirmStep({ course }: { course: Course }) {
  const { t } = useTranslation();
  const f = useFormat();
  const navigate = useNavigate();
  const { enrol } = useLearner();
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const free = course.priceNaira === 0;
  const [first] = splitInstalments(course.priceNaira, 3);

  const onPrimary = () => {
    if (!free) {
      navigate(`/enrol/${course.id}/pay`);
      return;
    }
    // Free enrolment is saved on the device at once and synced when there is a connection.
    setBusy(true);
    enrol(course.id, 'free');
    navigate(`/enrol/${course.id}/success`, { replace: true });
  };

  const primary = (className?: string) => (
    <Button variant="primary" size="lg" onClick={onPrimary} loading={busy} disabled={!online && !free} iconEnd={ArrowRight} className={className}>
      {free ? t('enrol.confirm.enrolFree') : t('enrol.confirm.toPayment')}
    </Button>
  );
  const asidePrimary = primary('w-full');
  const barPrimary = primary('shrink-0');
  const fee = free ? t('course.free') : f.naira(course.priceNaira);
  const items = [
    { icon: BookOpen, text: t('enrol.confirm.getLessons', { count: lessonCount(course) }) },
    { icon: Download, text: t('courseDetails.included.offline') },
    ...(course.certificate ? [{ icon: Award, text: t('courseDetails.included.certificate') }] : []),
  ];

  return (
    <Shell
      course={course}
      step="confirm"
      aside={
        <HardCard>
          <div className="flex flex-col gap-1">
            <p className="text-sm font-semibold text-ink-muted">{t('courseDetails.fee')}</p>
            <p className="font-display text-3xl font-extrabold tracking-tight">{fee}</p>
            <p className="text-sm font-semibold text-ink-muted">
              {free
                ? t('courseDetails.freeForever')
                : course.instalmentsAvailable
                  ? t('courseDetails.instalmentsShort', { amount: f.naira(first) })
                  : t('enrol.confirm.noExtra')}
            </p>
          </div>
          {asidePrimary}
          <Link to={`/courses/${course.id}`} className="mx-auto inline-flex min-h-11 items-center font-bold text-accent underline-offset-4 hover:underline">
            {t('enrol.backToCourse')}
          </Link>
          {!online && <p className="text-sm text-ink-muted">{t('enrol.needOnline')}</p>}
        </HardCard>
      }
      bar={
        <StickyBar label={t('courseDetails.fee')} amount={fee}>
          {barPrimary}
        </StickyBar>
      }
    >
      <h1 className="text-2xl">{t('enrol.confirm.title')}</h1>
      <CourseBox course={course} />
      <div className="flex flex-col gap-3 rounded-xl bg-surface p-5 md:p-6">
        <h2 className="text-base font-bold">{t('courseDetails.included.title')}</h2>
        <ul className="flex flex-col gap-3">
          {items.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-start gap-3">
              <Icon aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="flex items-start gap-3 rounded-lg bg-surface-sunken p-4 text-sm text-ink-secondary">
        <Info aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
        <span>
          {free
            ? t('enrol.confirm.freeNote')
            : course.instalmentsAvailable
              ? t('enrol.confirm.instalmentNote', { amount: f.naira(first) })
              : t('enrol.confirm.paidNote')}
        </span>
      </p>
      {!online && <p className="text-sm text-ink-muted md:hidden">{t('enrol.needOnline')}</p>}
    </Shell>
  );
}

/* ───────── Step 2: pay ───────── */

const METHOD_ICONS = { card: CreditCard, transfer: Landmark, instalments: CalendarClock } as const;
type PaidMethod = Exclude<PaymentMethod, 'free'>;

function formatCardNumber(v: string) {
  return v.replace(/\D/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ');
}
function formatExpiry(v: string) {
  const d = v.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
}

type CardErrors = Partial<Record<'number' | 'expiry' | 'cvc', 'number' | 'expiry' | 'expired' | 'cvc'>>;

function validateCard(card: { number: string; expiry: string; cvc: string }): CardErrors {
  const errors: CardErrors = {};
  if (card.number.replace(/\D/g, '').length !== 16) errors.number = 'number';
  const m = card.expiry.match(/^(\d{2})\/(\d{2})$/);
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) errors.expiry = 'expiry';
  else {
    const end = new Date(2000 + Number(m[2]), Number(m[1]), 0, 23, 59);
    if (end < new Date()) errors.expiry = 'expired';
  }
  if (!/^\d{3,4}$/.test(card.cvc)) errors.cvc = 'cvc';
  return errors;
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation();
  const toast = useToast();
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <dt className="text-xs text-ink-muted">{label}</dt>
        <dd className="break-all font-semibold">{value}</dd>
      </div>
      <Button
        variant="tertiary"
        size="sm"
        icon={Copy}
        aria-label={t('enrol.pay.transfer.copy', { label })}
        onClick={() => {
          void navigator.clipboard?.writeText(value).catch(() => undefined);
          toast.show({ tone: 'success', message: t('enrol.pay.transfer.copied', { label }) });
        }}
      >
        {t('enrol.pay.transfer.copyShort')}
      </Button>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}

function PayStep({ course }: { course: Course }) {
  const { t } = useTranslation();
  const f = useFormat();
  const navigate = useNavigate();
  const { state, enrolPaid } = useLearner();
  const { flags } = useDev();
  const config = useServerConfig();
  const paymentsOff = config.payments === 'disabled';
  // One key per payment attempt: a retry after a dropped connection can never charge twice.
  const attemptKey = useRef<string | null>(null);
  const [problem, setProblem] = useState<'unavailable' | 'network' | null>(null);
  const online = useOnline();
  const groupId = useId();
  // Instalments first and selected by default: the cheapest way to start today (reference: EnrolPay).
  const methods: PaidMethod[] = course.instalmentsAvailable ? ['instalments', 'card', 'transfer'] : ['card', 'transfer'];
  const [method, setMethod] = useState<PaidMethod>(methods[0]);
  const [card, setCard] = useState({ number: '', expiry: '', cvc: '' });
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  // ?state=failed opens straight into the failed state (dev panel jump, screenshots).
  const [params] = useSearchParams();
  const [failed, setFailed] = useState(params.get('state') === 'failed');
  const now = useNow();

  const [first, second] = splitInstalments(course.priceNaira, 3);
  const dueToday = method === 'instalments' ? first : course.priceNaira;
  const errors = submitted && method !== 'transfer' ? validateCard(card) : {};
  const errorText = (k: keyof CardErrors) => (errors[k] ? t(`enrol.pay.card.errors.${errors[k]!}`) : undefined);
  const reference = `LMN-${course.id.slice(0, 4).toUpperCase()}-${(state.account?.name ?? 'X').slice(0, 3).toUpperCase()}`;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setFailed(false);
    if (method !== 'transfer') {
      const errs = validateCard(card);
      const firstBad = (['number', 'expiry', 'cvc'] as const).find((k) => errs[k]);
      if (firstBad) {
        document.getElementById(`card-${firstBad}`)?.focus();
        return;
      }
    }
    setBusy(true);
    setProblem(null);
    attemptKey.current ??= newId();
    const decline = flags.forceError || (method !== 'transfer' && card.number.replace(/\D/g, '') === FAILING_CARD);
    enrolPaid(course.id, method, attemptKey.current, decline ? 'decline' : undefined)
      .then(() => {
        attemptKey.current = null;
        navigate(`/enrol/${course.id}/success`, { replace: true });
      })
      .catch((err: unknown) => {
        setBusy(false);
        if (isNetworkError(err)) return setProblem('network'); // same key on retry
        attemptKey.current = null;
        if (err instanceof ApiError && err.code === 'payments_unavailable') return setProblem('unavailable');
        setFailed(true);
        document.getElementById('payment-error')?.focus();
      });
  };

  // The button says exactly what is charged today.
  const primaryLabel = busy
    ? method === 'transfer'
      ? t('enrol.pay.confirmingTransfer')
      : t('enrol.pay.paying')
    : failed
      ? t('errors.retry')
      : method === 'transfer'
        ? t('enrol.pay.transfer.sent')
        : method === 'instalments'
          ? t('enrol.pay.payToday', { amount: f.naira(dueToday) })
          : t('enrol.pay.pay', { amount: f.naira(dueToday) });
  const submit = (className?: string) => (
    <Button
      type="submit"
      form={PAY_FORM}
      variant="primary"
      size="lg"
      loading={busy}
      disabled={!online || paymentsOff}
      icon={failed ? RefreshCw : undefined}
      iconEnd={failed || busy ? undefined : ArrowRight}
      className={className}
    >
      {primaryLabel}
    </Button>
  );
  const asideSubmit = submit('w-full');
  const barSubmit = submit('min-w-0 shrink');
  const plan = [
    { when: t('enrol.pay.schedule.today'), amount: first },
    { when: f.date(now + MONTH_MS, 'dayMonth'), amount: second },
    { when: f.date(now + 2 * MONTH_MS, 'dayMonth'), amount: second },
  ];

  return (
    <Shell
      course={course}
      step="pay"
      aside={
        <HardCard>
          <div className="flex items-center gap-3">
            <CourseThumbnail category={course.category} iconSize="sm" className="h-12 w-12 shrink-0 rounded-lg" />
            <div className="min-w-0">
              <p className="font-bold leading-5">{course.title}</p>
              <p className="text-sm text-ink-muted">
                {t('enrol.summaryMeta', { level: t(`course.level.${course.level}`), weeks: t('course.weeks', { count: course.durationWeeks }) })}
              </p>
            </div>
          </div>
          <dl className="flex flex-col border-y border-line py-3 text-sm">
            <SummaryRow label={t('courseDetails.fee')} value={f.naira(course.priceNaira)} />
            <SummaryRow
              label={t('enrol.pay.summary.plan')}
              value={method === 'instalments' ? t('enrol.pay.summary.planInstalments', { amount: f.naira(first) }) : t('enrol.pay.summary.planOnce')}
            />
            <SummaryRow label={t('enrol.pay.summary.extra')} value={f.naira(0)} />
          </dl>
          <p className="flex items-baseline justify-between gap-3">
            <span className="font-bold">{t('enrol.pay.dueToday')}</span>
            <span className="font-display text-3xl font-extrabold tracking-tight">{f.naira(dueToday)}</span>
          </p>
          {asideSubmit}
          <p className="flex items-center justify-center gap-1 text-center text-xs font-semibold text-ink-muted">
            <Lock aria-hidden className="h-3.5 w-3.5 shrink-0" />
            {online ? t('enrol.pay.secure') : t('enrol.needOnline')}
          </p>
          <Link to={`/enrol/${course.id}/confirm`} className="mx-auto inline-flex min-h-11 items-center font-bold text-accent underline-offset-4 hover:underline">
            {t('enrol.backToConfirm')}
          </Link>
        </HardCard>
      }
      bar={
        <StickyBar label={t('enrol.pay.dueToday')} amount={f.naira(dueToday)}>
          {barSubmit}
        </StickyBar>
      }
    >
      <h1 className="text-2xl">{t('enrol.pay.methodTitle')}</h1>

      {(paymentsOff || problem === 'unavailable') && (
        <Banner tone="warning" title={t('enrol.pay.unavailable.title')}>
          {t('enrol.pay.unavailable.body')}
        </Banner>
      )}
      {!paymentsOff && config.payments === 'test' && (
        <Banner tone="info" title={t('enrol.pay.testMode.title')}>
          {t('enrol.pay.testMode.body')}
        </Banner>
      )}
      {problem === 'network' && (
        <Banner tone="warning" live="alert" title={t('enrol.pay.network.title')}>
          {t('enrol.pay.network.body')}
        </Banner>
      )}

      {failed && (
        <div id="payment-error" tabIndex={-1} className="focus:outline-none">
          <Banner tone="danger" live="alert" title={t('enrol.pay.failed.title')}>
            {t('enrol.pay.failed.body')}
          </Banner>
        </div>
      )}

      <form id={PAY_FORM} noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
        <fieldset className="flex flex-col gap-3">
          <legend className="sr-only">{t('enrol.pay.methodLegend')}</legend>
          {methods.map((m) => {
            const Icon = METHOD_ICONS[m];
            const checked = method === m;
            return (
              <label
                key={m}
                className={cn(
                  'flex cursor-pointer items-center gap-4 rounded-lg border-1.5 p-4 transition-colors duration-fast',
                  'has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
                  checked ? 'border-accent bg-accent-soft/60' : 'border-line-outline bg-surface hover:border-ink',
                )}
              >
                <input
                  type="radio"
                  name={groupId}
                  value={m}
                  checked={checked}
                  onChange={() => {
                    setMethod(m);
                    setFailed(false);
                  }}
                  className="sr-only"
                />
                <span
                  aria-hidden
                  className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2', checked ? 'border-accent' : 'border-line-strong')}
                >
                  {checked && <span className="h-3 w-3 rounded-full bg-accent" />}
                </span>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-surface-sunken">
                  <Icon aria-hidden className="h-5 w-5 text-ink" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{t(`enrol.pay.methods.${m}.label`)}</span>
                  <span className="block text-sm text-ink-muted">
                    {m === 'instalments'
                      ? t('enrol.pay.methods.instalments.detail', { first: f.naira(first), rest: f.naira(second) })
                      : t(`enrol.pay.methods.${m}.detail`, { amount: f.naira(course.priceNaira) })}
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>

        {/* Instalment dates before paying: today, then monthly. */}
        {method === 'instalments' && (
          <section aria-labelledby="schedule" className="flex flex-col gap-3 rounded-lg bg-surface-sunken p-4 md:p-5">
            <h2 id="schedule" className="text-sm font-bold">
              {t('enrol.pay.schedule.title')}
            </h2>
            <ol className="grid grid-cols-3 gap-2">
              {plan.map((p, i) => (
                <li key={p.when} className={cn('flex flex-col rounded-md p-3', i === 0 ? 'bg-surface' : 'bg-surface/60')}>
                  <span className="text-xs font-semibold text-ink-muted">{p.when}</span>
                  <span className="whitespace-nowrap font-display text-base font-extrabold md:text-lg">{f.naira(p.amount)}</span>
                </li>
              ))}
            </ol>
            <p className="text-sm text-ink-muted">{t('enrol.pay.schedule.note')}</p>
          </section>
        )}

        {method === 'transfer' ? (
          <section aria-labelledby="transfer" className="rounded-xl bg-surface p-5">
            <h2 id="transfer" className="mb-1 text-sm font-bold">
              {t('enrol.pay.transfer.title', { amount: f.naira(dueToday) })}
            </h2>
            <dl className="flex flex-col divide-y divide-line">
              <CopyRow label={t('enrol.pay.transfer.bank')} value="Wema Bank" />
              <CopyRow label={t('enrol.pay.transfer.account')} value="0123456789" />
              <CopyRow label={t('enrol.pay.transfer.name')} value="Lumen Learning Ltd" />
              <CopyRow label={t('enrol.pay.transfer.reference')} value={reference} />
            </dl>
            <p className="mt-2 text-xs text-ink-muted">{t('enrol.pay.transfer.note')}</p>
          </section>
        ) : (
          <section aria-labelledby="card-title" className="flex flex-col gap-4 rounded-xl bg-surface p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="card-title" className="text-base font-bold">
                {t('enrol.pay.card.title')}
              </h2>
              <Button variant="tertiary" size="sm" onClick={() => setCard(DEMO_CARD)}>
                {t('enrol.pay.card.useTest')}
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
              <Input
                id="card-number"
                className="col-span-2 lg:col-span-1"
                label={t('enrol.pay.card.number')}
                inputMode="numeric"
                autoComplete="cc-number"
                placeholder={t('enrol.pay.card.numberPlaceholder')}
                value={card.number}
                onChange={(e) => setCard((c) => ({ ...c, number: formatCardNumber(e.target.value) }))}
                error={errorText('number')}
              />
              <Input
                id="card-expiry"
                label={t('enrol.pay.card.expiry')}
                inputMode="numeric"
                autoComplete="cc-exp"
                placeholder={t('enrol.pay.card.expiryPlaceholder')}
                value={card.expiry}
                onChange={(e) => setCard((c) => ({ ...c, expiry: formatExpiry(e.target.value) }))}
                error={errorText('expiry')}
              />
              <Input
                id="card-cvc"
                label={t('enrol.pay.card.cvc')}
                inputMode="numeric"
                autoComplete="cc-csc"
                placeholder={t('enrol.pay.card.cvcPlaceholder')}
                value={card.cvc}
                onChange={(e) => setCard((c) => ({ ...c, cvc: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
                error={errorText('cvc')}
                hint={t('enrol.pay.card.cvcHint')}
              />
            </div>
            <p className="flex items-start gap-2 rounded-md bg-accent-soft/60 p-3 text-sm text-ink-secondary">
              <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>{t('enrol.pay.card.demoHint')}</span>
            </p>
          </section>
        )}
      </form>
    </Shell>
  );
}

/* ───────── Step 3: success ───────── */

/** "Download week 1 for offline": saves every lesson in the first week (audio-only in Lite mode). */
function useWeekOneDownload(course: Course) {
  const { t } = useTranslation();
  const downloads = useDownloads();
  const online = useOnline();
  const week = course.modules[0];
  const keys = week ? week.lessons.map((l) => lessonKey(week.id, l.id)) : [];
  const statuses = keys.map((k) => downloads.status(course.id, k));
  const saved = statuses.length > 0 && statuses.every((s) => s.state === 'saved');
  const busy = statuses.some((s) => s.state === 'downloading');
  const sizeMb = keys.reduce((n, k) => n + downloads.plannedSize(course.id, k).sizeMb, 0);
  const start = () => keys.forEach((k) => downloads.status(course.id, k).state === 'none' && downloads.start(course.id, k));
  const label = saved ? t('enrol.success.weekSaved') : busy ? t('enrol.success.weekDownloading') : t('enrol.success.downloadWeek');
  return { saved, busy, online, sizeMb, start, label };
}

function SuccessStep({ course }: { course: Course }) {
  const { t } = useTranslation();
  const f = useFormat();
  const { state } = useLearner();
  const enrolment = state.enrolments[course.id]!;
  const lessons = allLessons(course);
  const firstLesson = lessons[0];
  const [first, second] = splitInstalments(course.priceNaira, 3);
  const nextDate = new Date(new Date(enrolment.enrolledAt).getTime() + MONTH_MS);
  const week = useWeekOneDownload(course);

  const receipt = {
    free: t('enrol.success.receipt.free'),
    card: t('enrol.success.receipt.card', { amount: f.naira(course.priceNaira), email: state.account?.email ?? '' }),
    transfer: t('enrol.success.receipt.transfer', { amount: f.naira(course.priceNaira) }),
    instalments: t('enrol.success.receipt.instalments', { amount: f.naira(first), next: f.naira(second), date: f.date(nextDate, 'medium') }),
  }[enrolment.paidWith];
  const meta = {
    position: t('enrol.success.position', { total: lessons.length }),
    type: t(`course.lessonType.${firstLesson.lesson.type}`),
    minutes: firstLesson.lesson.minutes,
  };

  return (
    <Shell course={course} step="success">
      {/* Celebration yellow: "You're in!" is earned. */}
      <div className="flex flex-col gap-5 rounded-xl bg-celebrate p-6 text-celebrate-ink md:p-8">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ink text-celebrate">
          <PartyPopper aria-hidden className="h-8 w-8" filled />
        </span>
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl">{t('enrol.success.title')}</h1>
          <p className="text-lg text-ink">{t('enrol.success.bodyWithReceipt', { body: t('enrol.success.body', { course: course.title }), receipt })}</p>
        </div>

        <div className="flex flex-col gap-3 rounded-lg bg-surface p-4 text-ink">
          <p className="text-xs font-bold text-ink-muted">{t('enrol.success.firstUp')}</p>
          <div className="flex items-center gap-3">
            <CourseThumbnail category={course.category} iconSize="sm" className="h-12 w-12 shrink-0 rounded-lg" />
            <div className="min-w-0">
              <p className="font-bold">{firstLesson.lesson.title}</p>
              <p className="text-sm text-ink-muted">
                {firstLesson.lesson.audioSizeMb
                  ? t('enrol.success.lessonMetaAudio', { ...meta, size: f.decimal(firstLesson.lesson.audioSizeMb) })
                  : t('enrol.success.lessonMetaFull', meta)}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <ButtonLink to={lessonPath(course.id, firstLesson)} variant="primary" size="lg" iconEnd={ArrowRight}>
            {t('enrol.success.start')}
          </ButtonLink>
          <Button
            variant="secondary"
            size="lg"
            icon={week.saved ? CheckCircle2 : Download}
            onClick={week.start}
            disabled={week.saved || week.busy || !week.online}
            aria-describedby="week-size"
          >
            {week.label}
          </Button>
          <span id="week-size" className="sr-only">
            {t('enrol.success.weekSize', { size: f.decimal(week.sizeMb) })}
          </span>
          {/* Quiet text link: "later" is fine, it's just not the suggested path. */}
          <Link to="/learning" className="inline-flex min-h-11 items-center px-2 font-semibold text-ink underline underline-offset-4">
            {t('enrol.success.later')}
          </Link>
        </div>
      </div>
      <p className="flex items-start gap-2 text-sm text-ink-muted">
        <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
        {t('enrol.success.tip', { weeks: t('course.weeks', { count: course.durationWeeks }) })}
      </p>
    </Shell>
  );
}

/** /enrol/:courseId/:step: confirm → pay (paid only) → success. 3 primary actions at most. */
export default function EnrolPage() {
  const { courseId = '', step = 'confirm' } = useParams();
  const { state } = useLearner();
  const now = useNow();
  const course = getCourse(courseId);
  if (!course) return <NotFound />;
  const enrolment = state.enrolments[course.id];
  const enrolled = !!enrolment;
  const free = course.priceNaira === 0;

  // Direct enrol/payment URLs must respect the same release policy as course cards.
  if (isCourseComingSoon(course)) return <Navigate to={`/courses/${course.id}`} replace />;

  if (step === 'success') {
    return enrolled ? <SuccessStep course={course} /> : <Navigate to={`/enrol/${course.id}/confirm`} replace />;
  }
  if (enrolled) {
    // Just enrolled (this render can land before the navigation to /success does): show success.
    // Enrolled earlier: nothing to pay, go back to the course.
    const justNow = now - new Date(enrolment.enrolledAt).getTime() < 10 * 60_000;
    return <Navigate to={justNow ? `/enrol/${course.id}/success` : `/courses/${course.id}`} replace />;
  }
  if (step === 'pay') return free ? <Navigate to={`/enrol/${course.id}/confirm`} replace /> : <PayStep course={course} />;
  if (step !== 'confirm') return <Navigate to={`/enrol/${course.id}/confirm`} replace />;
  return <ConfirmStep course={course} />;
}
