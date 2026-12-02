import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Eye, EyeOff, Lock, Mail, UserRound } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Banner } from '../../components/ui/Banner';
import { useToast } from '../../components/ui/Toast';
import { useLearner } from '../../state/learner';
import { safeNext } from '../../components/layout/guards';
import { validateEmail, validateName, validatePassword, type AuthErrorKey } from './validation';

const MOCK_LATENCY = 700;
const DEMO = { email: 'amina.yusuf@example.com', password: 'lumen-demo' };

function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-8 md:py-12">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl">{title}</h1>
        <p className="text-ink-muted">{subtitle}</p>
      </div>
      <div className="rounded-lg border border-line bg-surface p-4 shadow-card md:p-6">{children}</div>
      <p className="text-center text-sm text-ink-secondary">{footer}</p>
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
  const [busy, setBusy] = useState(false);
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
    window.setTimeout(() => {
      logIn();
      toast.show({ tone: 'success', message: t('auth.login.welcome', { name: 'Amina' }) });
      navigate(safeNext(params.get('next')), { replace: true });
    }, MOCK_LATENCY);
  };

  return (
    <AuthCard
      title={t('auth.login.title')}
      subtitle={t('auth.login.subtitle')}
      footer={
        <>
          {t('auth.login.noAccount')}{' '}
          <Link to="/signup" className="font-semibold text-accent-strong underline-offset-2 hover:underline">
            {t('auth.signup.link')}
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <Banner tone="info" live="none" title={t('auth.demo.title')}>
          <p>{t('auth.demo.body')}</p>
          <Button
            variant="tertiary"
            size="sm"
            className="-ml-4 mt-1"
            onClick={() => form.setValues({ name: '', email: DEMO.email, password: DEMO.password })}
          >
            {t('auth.demo.fill')}
          </Button>
        </Banner>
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
        <Button type="submit" variant="primary" fullWidth loading={busy}>
          {busy ? t('auth.login.submitting') : t('auth.login.submit')}
        </Button>
      </form>
    </AuthCard>
  );
}

export function SignupPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { signUp } = useLearner();
  const [busy, setBusy] = useState(false);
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
    window.setTimeout(() => {
      signUp({ name: form.values.name.trim().split(/\s+/)[0], email: form.values.email.trim() });
      navigate('/onboarding', { replace: true });
    }, MOCK_LATENCY);
  };

  return (
    <AuthCard
      title={t('auth.signup.title')}
      subtitle={t('auth.signup.subtitle')}
      footer={
        <>
          {t('auth.signup.haveAccount')}{' '}
          <Link to="/login" className="font-semibold text-accent-strong underline-offset-2 hover:underline">
            {t('auth.login.link')}
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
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
        <Button type="submit" variant="primary" fullWidth loading={busy}>
          {busy ? t('auth.signup.submitting') : t('auth.signup.submit')}
        </Button>
        <p className="text-xs text-ink-muted">{t('auth.signup.terms')}</p>
      </form>
    </AuthCard>
  );
}
