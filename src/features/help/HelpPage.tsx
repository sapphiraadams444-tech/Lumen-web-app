import { useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import { CheckCircle2, Clock, Headset, Sparkles } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Select, Textarea } from '../../components/ui/Field';
import { Chip } from '../../components/ui/Chip';
import { useAssistant } from '../../state/assistant';
import { useLearner } from '../../state/learner';
import { useOnline } from '../../state/network';

const TOPICS = ['course', 'payment', 'technical', 'certificate', 'other'] as const;
const CONTACT = ['whatsapp', 'email', 'call'] as const;
const FAQ = ['offline', 'instalments', 'certificate'] as const;

/**
 * Help & advisor (ASU / Miva: support is always one tap away). A mock advisor
 * request form; arriving from the AI handoff pre-fills the learner's question.
 */
export default function HelpPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const online = useOnline();
  const { state } = useLearner();
  const { setOpen } = useAssistant();
  const fromChat = (location.state as { question?: string } | null)?.question ?? '';
  const [topic, setTopic] = useState<(typeof TOPICS)[number]>('course');
  const [contact, setContact] = useState<(typeof CONTACT)[number]>('whatsapp');
  const [message, setMessage] = useState(fromChat);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sentRef, setSentRef] = useState<string | null>(null);
  const error = submitted && message.trim().length < 10 ? t('help.form.messageError') : undefined;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (message.trim().length < 10) {
      document.getElementById('advisor-message')?.focus();
      return;
    }
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      setSentRef(`ADV-${Math.floor(1000 + Math.random() * 9000)}`);
    }, 900);
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl md:text-3xl">{t('help.title')}</h1>
        <p className="text-ink-muted">{t('help.subtitle')}</p>
      </header>

      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Sparkles aria-hidden className="h-6 w-6 shrink-0 text-accent-strong" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{t('help.assistant.title')}</p>
          <p className="text-sm text-ink-muted">{t('help.assistant.body')}</p>
        </div>
        <Button onClick={() => setOpen(true)}>{t('help.assistant.action')}</Button>
      </Card>

      <Card as="section" aria-labelledby="advisor-title" id="advisor" className="scroll-mt-20">
        <div className="mb-4 flex items-start gap-3">
          <Headset aria-hidden className="mt-0.5 h-6 w-6 shrink-0 text-accent-strong" />
          <div>
            <h2 id="advisor-title" className="text-lg font-bold">
              {t('help.advisor.title')}
            </h2>
            <p className="flex items-center gap-1 text-sm text-ink-muted">
              <Clock aria-hidden className="h-4 w-4" />
              {t('help.advisor.hours')}
            </p>
          </div>
        </div>

        {sentRef ? (
          <div role="status" className="flex flex-col items-start gap-2 rounded-lg bg-success-soft p-4">
            <p className="flex items-center gap-2 font-bold text-success-strong">
              <CheckCircle2 aria-hidden className="h-5 w-5" />
              {t('help.sent.title')}
            </p>
            <p className="text-sm text-ink-secondary">
              {t(`help.sent.body.${contact}`, { ref: sentRef, email: state.account?.email ?? '' })}
            </p>
          </div>
        ) : (
          <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
            {fromChat && <p className="rounded-md bg-accent-soft p-3 text-sm">{t('help.form.fromChat')}</p>}
            <Select
              label={t('help.form.topic')}
              value={topic}
              onChange={(e) => setTopic(e.target.value as (typeof TOPICS)[number])}
              options={TOPICS.map((id) => ({ value: id, label: t(`help.topics.${id}`) }))}
            />
            <Textarea
              id="advisor-message"
              label={t('help.form.message')}
              hint={t('help.form.messageHint')}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              error={error}
            />
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-semibold">{t('help.form.contact')}</legend>
              <div className="flex flex-wrap gap-2">
                {CONTACT.map((c) => (
                  <Chip key={c} selected={contact === c} onClick={() => setContact(c)}>
                    {t(`help.contact.${c}`)}
                  </Chip>
                ))}
              </div>
            </fieldset>
            <Button type="submit" variant="primary" loading={busy} disabled={!online}>
              {t('help.form.submit')}
            </Button>
            {!online && <p className="text-sm text-ink-muted">{t('help.form.offline')}</p>}
          </form>
        )}
      </Card>

      <section aria-labelledby="faq" className="flex flex-col gap-3">
        <h2 id="faq" className="text-lg font-bold">
          {t('help.faq.title')}
        </h2>
        {FAQ.map((id) => (
          <details key={id} className="rounded-lg border border-line bg-surface">
            <summary className="flex min-h-12 cursor-pointer list-none items-center px-4 font-semibold">{t(`help.faq.${id}.q`)}</summary>
            <p className="border-t border-line px-4 py-3 text-ink-secondary">{t(`help.faq.${id}.a`)}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
