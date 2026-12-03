import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Eye, EyeOff, Info, Lock, Mail, UserRound } from '../../components/ui/icons';
import { AuthShowcase, ProofRow } from '../../components/brand/AuthShowcase';
import { useTranslation } from 'react-i18next';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Logo } from '../../components/layout/Logo';
import { LiteModePill } from '../../components/layout/LiteModeToggle';
import { LanguageSwitcher } from '../../components/layout/LanguageSwitcher';
import { useToast } from '../../components/ui/Toast';
import { Banner } from '../../components/ui/Banner';
import { useLearner } from '../../state/learner';
import { safeNext } from '../../components/layout/guards';
import { api, ApiError, isNetworkError } from '../../lib/api';
import { useServerConfig } from '../../lib/config';
import { validateEmail, validateName, validatePassword, type AuthErrorKey } from './validation';

/** Server error → message key under auth.server.*. Never echoes raw server text. */
type AuthServerKey = 'offline' | 'rateLimited' | 'invalid_credentials' | 'email_taken' | 'reset_invalid' | 'passwordCommon' | 'passwordDigits' | 'invalid' | 'generic';

export function authErrorKey(e: unknown): AuthServerKey {
  if (isNetworkError(e)) return 'offline';
  if (e instanceof ApiError) {
    if (e.status === 429) return 'rateLimited';
    if (e.code === 'invalid_credentials' || e.code === 'email_taken' || e.code === 'reset_invalid') return e.code;
    if (e.status === 422) {
      const issues = JSON.stringify(e.details ?? '');
      if (issues.includes('password_too_common')) return 'passwordCommon';
      if (issues.includes('password_only_digits')) return 'passwordDigits';
      return 'invalid';
    }
  }
  return 'generic';
}

/**
 * Split auth layout (references: Login, Signup). The indigo panel follows one focal visual →
 * one benefit headline → one row of proof (a product collage, then the promise, then real facts).
 * Phones keep a slim logo band so the form stays near the top.
 */
function AuthShell({
  variant,
  pitch,
  pitchBody,
  title,
  subtitle,
  children,
  footer,
}: {
  variant: 'login' | 'signup';
  pitch: string;
  pitchBody: string;
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="grid flex-1 grid-cols-1 gap-4 p-3 md:p-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="adire flex flex-col justify-between gap-8 rounded-xl bg-accent p-5 text-ink-inverse md:p-10">
        <Logo inverse onAccent to="/" />
        {/* The focal visual: it takes the room between logo and headline (the upper half). */}
        <div className="hidden flex-1 items-center lg:flex">
          <AuthShowcase variant={variant} size="lg" className="mx-auto w-full max-w-xl" />
        </div>
        <div className="hidden flex-col gap-4 lg:flex">
          <h2 className="text-3xl text-ink-inverse">{pitch}</h2>
          <p className="max-w-prose text-lg text-accent-soft">{pitchBody}</p>
          <ProofRow className="mt-2" />
        </div>
      </aside>
      <section className="flex flex-col">
        <div className="flex justify-end gap-2">
          <LanguageSwitcher variant="pill" />
          <LiteModePill />
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 py-8">
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl">{title}</h1>
            <p className="text-ink-muted">{subtitle}</p>
          </div>
          <div className="rounded-xl bg-surface p-5 md:p-6">{children}</div>
          <p className="flex flex-wrap justify-center gap-x-1 text-center text-sm text-ink-secondary">{footer}</p>
        </div>
      </section>
    </div>
  );
}

function PasswordInput({
  value,
  onChange,
  error,
  hint,
  autoComplete,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  autoComplete: string;
  id: string;
}) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <Input
      id={id}
      label={t('auth.fields.password')}
      type={visible ? 'text' : 'password'}
      leadingIcon={Lock}
      autoComplete={autoComplete}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      error={error}
      hint={hint}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
          aria-label={t('auth.fields.showPassword')}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-sunken"
        >
          {visible ? <EyeOff aria-hidden className="h-5 w-5" /> : <Eye aria-hidden className="h-5 w-5" />}
        </button>
      }
    />
  );
}

type Field = 'name' | 'email' | 'password';
const fieldId = (f: Field) => `auth-${f}`;

/** Shared form behaviour: validate on submit, then live; focus the first invalid field. */
function useAuthForm(fields: Field[], validators: Record<Field, (v: string) => AuthErrorKey | null>) {
  const [values, setValues] = useState<Record<Field, string>>({ name: '', email: '', password: '' });
  const [submitted, setSubmitted] = useState(false);

  const errors = Object.fromEntries(fields.map((f) => [f, validators[f](values[f])])) as Record<Field, AuthErrorKey | null>;
  const set = (f: Field) => (v: string) => setValues((s) => ({ ...s, [f]: v }));

  /** Returns true when valid; otherwise focuses the first problem. */
  const check = () => {
    setSubmitted(true);
    const firstBad = fields.find((f) => errors[f]);
    if (firstBad) document.getElementById(fieldId(firstBad))?.focus();
    return !firstBad;
  };
  return { values, setValues, set, errors: submitted ? errors : ({} as Record<Field, AuthErrorKey | null>), check };
}

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { logIn } = useLearner();
  const toast = useToast();
  const config = useServerConfig();
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<AuthServerKey | null>(null);
  const form = useAuthForm(['email', 'password'], {
    name: () => null,
    email: validateEmail,
    password: (v) => validatePassword(v),
  });
  const err = (f: Field) => (form.errors[f] ? t(`auth.errors.${form.errors[f]}`) : undefined);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.check()) return;
    setBusy(true);
    setServerError(null);
    logIn(form.values.email.trim(), form.values.password)
      .then(() => {
        toast.show({ tone: 'success', message: t('auth.login.welcomeBack') });
        navigate(safeNext(params.get('next')), { replace: true });
      })
      .catch((err: unknown) => {
        setServerError(authErrorKey(err));
        setBusy(false);
      });
  };

  return (
    <AuthShell
      variant="login"
      pitch={t('auth.login.pitch')}
      pitchBody={t('auth.login.pitchBody')}
      title={t('auth.login.title')}
      subtitle={t('auth.login.subtitle')}
      footer={
        <>
          <span>{t('auth.login.noAccount')}</span>
          <Link to="/signup" className="font-bold text-accent underline-offset-4 hover:underline">
            {t('auth.signup.link')}
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {serverError && <Banner tone="danger" live="alert" title={t(`auth.server.${serverError}`)} />}
        {config.demo && (
        <div className="flex items-start gap-3 rounded-lg bg-accent-soft/60 p-4">
          <Info aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-bold">{t('auth.demo.title')}</p>
            <p className="text-ink-secondary">{t('auth.demo.body')}</p>
            <Button
              variant="tertiary"
              size="sm"
              className="-ml-4 mt-1"
              onClick={() => config.demo && form.setValues({ name: '', email: config.demo.email, password: config.demo.password })}
            >
              {t('auth.demo.fill')}
            </Button>
          </div>
        </div>
        )}
        <Input
          id={fieldId('email')}
          label={t('auth.fields.email')}
          type="email"
          inputMode="email"
          autoComplete="email"
          leadingIcon={Mail}
          value={form.values.email}
          onChange={(e) => form.set('email')(e.target.value)}
          error={err('email')}
        />
        <PasswordInput
          id={fieldId('password')}
          value={form.values.password}
          onChange={form.set('password')}
          error={err('password')}
          autoComplete="current-password"
        />
        <Link to="/forgot-password" className="-mt-2 self-end text-sm font-bold text-accent underline-offset-4 hover:underline">
          {t('auth.forgot.link')}
        </Link>
        <Button type="submit" variant="primary" size="lg" fullWidth loading={busy}>
          {busy ? t('auth.login.submitting') : t('auth.login.submit')}
        </Button>
      </form>
    </AuthShell>
  );
}

export function SignupPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { signUp } = useLearner();
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<AuthServerKey | null>(null);
  const form = useAuthForm(['name', 'email', 'password'], {
    name: validateName,
    email: validateEmail,
    password: (v) => validatePassword(v, { minLength: 8 }),
  });
  const err = (f: Field) => (form.errors[f] ? t(`auth.errors.${form.errors[f]}`, { min: 8 }) : undefined);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.check()) return;
    setBusy(true);
    setServerError(null);
    signUp({ name: form.values.name.trim().split(/\s+/)[0], email: form.values.email.trim(), password: form.values.password })
      .then(() => navigate('/onboarding', { replace: true }))
      .catch((err: unknown) => {
        setServerError(authErrorKey(err));
        setBusy(false);
      });
  };

  return (
    <AuthShell
      variant="signup"
      pitch={t('auth.signup.pitch')}
      pitchBody={t('auth.signup.pitchBody')}
      title={t('auth.signup.title')}
      subtitle={t('auth.signup.subtitle')}
      footer={
        <>
          <span>{t('auth.signup.haveAccount')}</span>
          <Link to="/login" className="font-bold text-accent underline-offset-4 hover:underline">
            {t('auth.login.link')}
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {serverError && <Banner tone="danger" live="alert" title={t(`auth.server.${serverError}`)} />}
        <Input
          id={fieldId('name')}
          label={t('auth.fields.name')}
          autoComplete="name"
          leadingIcon={UserRound}
          value={form.values.name}
          onChange={(e) => form.set('name')(e.target.value)}
          error={err('name')}
        />
        <Input
          id={fieldId('email')}
          label={t('auth.fields.email')}
          type="email"
          inputMode="email"
          autoComplete="email"
          leadingIcon={Mail}
          value={form.values.email}
          onChange={(e) => form.set('email')(e.target.value)}
          error={err('email')}
          hint={t('auth.fields.emailHint')}
        />
        <PasswordInput
          id={fieldId('password')}
          value={form.values.password}
          onChange={form.set('password')}
          error={err('password')}
          hint={t('auth.fields.passwordHint', { min: 8 })}
          autoComplete="new-password"
        />
        <p className="text-xs text-ink-muted">{t('auth.signup.terms')}</p>
        <Button type="submit" variant="primary" size="lg" fullWidth loading={busy}>
          {busy ? t('auth.signup.submitting') : t('auth.signup.submit')}
        </Button>
      </form>
    </AuthShell>
  );
}

/** Password recovery, step 1: the same answer whether or not the email has an account. */
export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState<AuthServerKey | null>(null);
  const form = useAuthForm(['email'], { name: () => null, email: validateEmail, password: () => null });
  const err = form.errors.email ? t(`auth.errors.${form.errors.email}`) : undefined;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.check()) return;
    setBusy(true);
    setServerError(null);
    api('/auth/forgot', { method: 'POST', body: { email: form.values.email.trim() } })
      .then(() => setSent(true))
      .catch((x: unknown) => setServerError(authErrorKey(x)))
      .finally(() => setBusy(false));
  };

  return (
    <AuthShell
      variant="login"
      pitch={t('auth.login.pitch')}
      pitchBody={t('auth.login.pitchBody')}
      title={t('auth.forgot.title')}
      subtitle={t('auth.forgot.subtitle')}
      footer={
        <Link to="/login" className="font-bold text-accent underline-offset-4 hover:underline">
          {t('auth.forgot.back')}
        </Link>
      }
    >
      {sent ? (
        <Banner tone="success" title={t('auth.forgot.sentTitle')}>
          {t('auth.forgot.sentBody')}
        </Banner>
      ) : (
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
          {serverError && <Banner tone="danger" live="alert" title={t(`auth.server.${serverError}`)} />}
          <Input
            id={fieldId('email')}
            label={t('auth.fields.email')}
            type="email"
            inputMode="email"
            autoComplete="email"
            leadingIcon={Mail}
            value={form.values.email}
            onChange={(e) => form.set('email')(e.target.value)}
            error={err}
          />
          <Button type="submit" variant="primary" size="lg" fullWidth loading={busy}>
            {t('auth.forgot.submit')}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}

/** Password recovery, step 2: the link from the email. Signs in on success. */
export function ResetPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { refresh } = useLearner();
  const token = params.get('token') ?? '';
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<AuthServerKey | null>(token.length < 20 ? 'reset_invalid' : null);
  const form = useAuthForm(['password'], { name: () => null, email: () => null, password: (v) => validatePassword(v, { minLength: 8 }) });
  const err = form.errors.password ? t(`auth.errors.${form.errors.password}`, { min: 8 }) : undefined;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.check()) return;
    setBusy(true);
    setServerError(null);
    api('/auth/reset', { method: 'POST', body: { token, password: form.values.password } })
      .then(() => refresh())
      .then(() => navigate('/home', { replace: true }))
      .catch((x: unknown) => {
        setServerError(authErrorKey(x));
        setBusy(false);
      });
  };

  return (
    <AuthShell
      variant="login"
      pitch={t('auth.login.pitch')}
      pitchBody={t('auth.login.pitchBody')}
      title={t('auth.reset.title')}
      subtitle={t('auth.reset.subtitle')}
      footer={
        <Link to="/forgot-password" className="font-bold text-accent underline-offset-4 hover:underline">
          {t('auth.reset.newLink')}
        </Link>
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        {serverError && <Banner tone="danger" live="alert" title={t(`auth.server.${serverError}`)} />}
        <PasswordInput
          id={fieldId('password')}
          value={form.values.password}
          onChange={form.set('password')}
          error={err}
          hint={t('auth.fields.passwordHint', { min: 8 })}
          autoComplete="new-password"
        />
        <Button type="submit" variant="primary" size="lg" fullWidth loading={busy}>
          {t('auth.reset.submit')}
        </Button>
      </form>
    </AuthShell>
  );
}
