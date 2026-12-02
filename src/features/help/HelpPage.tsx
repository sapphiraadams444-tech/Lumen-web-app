import { useState, type FormEvent } from 'react';
import { useLocation } from 'react-router';
import { ArrowRight, CheckCircle2, ChevronDown, Clock, Headset, Mail, MessageCircle, Smartphone, Sparkles } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/Button';
import { Textarea } from '../../components/ui/Field';
import { Chip } from '../../components/ui/Chip';
import { PageHeader } from '../../components/layout/PageHeader';
import { useAssistant } from '../../state/assistant';
import { useLearner } from '../../state/learner';
import { useOnline } from '../../state/network';
import { cn } from '../../lib/cn';

const TOPICS = ['course', 'payment', 'technical', 'certificate', 'other'] as const;
const CONTACT = [
  { id: 'whatsapp', icon: MessageCircle },
  { id: 'email', icon: Mail },
  { id: 'call', icon: Smartphone },
] as const;
const FAQ = ['offline', 'instalments', 'certificate'] as const;
type ContactId = (typeof CONTACT)[number]['id'];

/**
 * Help centre (reference: Help): a mock advisor request on the left; instant help (Ask Lumen) and
 * quick answers on the right. Arriving from Ask Lumen's handoff pre-fills the learner's question.
 */
export default function HelpPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const online = useOnline();
  const { state } = useLearner();
  const { setOpen } = useAssistant();
  const fromChat = (location.state as { question?: string } | null)?.question ?? '';
  const [topic, setTopic] = useState<(typeof TOPICS)[number]>('course');
  const [contact, setContact] = useState<ContactId>('whatsapp');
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
    <div className="flex flex-col gap-6">
      <PageHeader title={t('help.title')} subtitle={t('help.subtitle')} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <section aria-labelledby="advisor-title" id="advisor" className="flex scroll-mt-20 flex-col gap-5 rounded-xl bg-surface p-5 md:p-8">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
              <Headset aria-hidden className="h-5 w-5" />
            </span>
            <div>
              <h2 id="advisor-title" className="text-xl">
                {t('help.advisor.title')}
              </h2>
              <p className="flex items-center gap-1 text-sm text-ink-muted">
                <Clock aria-hidden className="h-4 w-4 shrink-0" />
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
              <p className="text-sm text-ink-secondary">{t(`help.sent.body.${contact}`, { ref: sentRef, email: state.account?.email ?? '' })}</p>
            </div>
          ) : (
            <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
              {fromChat && <p className="rounded-lg bg-accent-soft/60 p-3 text-sm">{t('help.form.fromChat')}</p>}
              <fieldset className="flex flex-col">
                <legend className="mb-3 text-sm font-bold">{t('help.form.topic')}</legend>
                <div className="flex flex-wrap gap-2">
                  {TOPICS.map((id) => (
                    <Chip key={id} selected={topic === id} onClick={() => setTopic(id)}>
                      {t(`help.topics.${id}`)}
                    </Chip>
                  ))}
                </div>
              </fieldset>
              <Textarea
                id="advisor-message"
                label={t('help.form.message')}
                hint={t('help.form.messageHint')}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                error={error}
              />
              <fieldset className="flex flex-col">
                <legend className="mb-3 text-sm font-bold">{t('help.form.contact')}</legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {CONTACT.map(({ id, icon: Icon }) => {
                    const checked = contact === id;
                    return (
                      <label
                        key={id}
                        className={cn(
                          'flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-1.5 px-4 font-semibold transition-colors duration-fast',
                          'has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
                          checked ? 'border-accent bg-accent-soft/60 text-accent-strong' : 'border-line-outline hover:border-ink',
                        )}
                      >
                        <input type="radio" name="reply" value={id} checked={checked} onChange={() => setContact(id)} className="h-4 w-4 accent-accent" />
                        <Icon aria-hidden className="h-5 w-5 shrink-0" />
                        {t(`help.contact.${id}`)}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <Button type="submit" variant="primary" size="lg" iconEnd={ArrowRight} loading={busy} disabled={!online} className="self-start">
                {t('help.form.submit')}
              </Button>
              {!online && <p className="text-sm text-ink-muted">{t('help.form.offline')}</p>}
            </form>
          )}
        </section>

        <aside className="flex flex-col gap-4">
          {/* Instant help first: Ask Lumen works offline and answers straight away. */}
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="adire group flex flex-col items-start gap-2 rounded-xl bg-accent p-5 text-left text-ink-inverse focus-visible:outline-accent-muted"
          >
            <span className="flex items-center gap-2 font-bold">
              <Sparkles aria-hidden filled className="h-5 w-5" />
              {t('help.assistant.title')}
            </span>
            <span className="text-sm text-accent-soft">{t('help.assistant.body')}</span>
            <span className="mt-1 inline-flex items-center gap-1 font-bold underline-offset-4 group-hover:underline">
              {t('help.assistant.action')}
              <ArrowRight aria-hidden className="h-4 w-4" />
            </span>
          </button>

          <section aria-labelledby="faq" className="flex flex-col gap-2 rounded-xl bg-surface p-5">
            <h2 id="faq" className="pb-1 text-lg">
              {t('help.faq.title')}
            </h2>
            {FAQ.map((id, i) => (
              <details key={id} open={i === 0} className="group border-t border-line">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-2 font-bold marker:hidden">
                  {t(`help.faq.${id}.q`)}
                  <ChevronDown aria-hidden className="h-5 w-5 shrink-0 text-ink-muted transition-transform duration-fast group-open:rotate-180" />
                </summary>
                <p className="pb-3 text-sm text-ink-secondary">{t(`help.faq.${id}.a`)}</p>
              </details>
            ))}
          </section>
        </aside>
      </div>
    </div>
  );
}
