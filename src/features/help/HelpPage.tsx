import { ArrowRight, ChevronDown, Sparkles } from '../../components/ui/icons';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/layout/PageHeader';
import { useAssistant } from '../../state/assistant';

const FAQ = ['offline', 'liteMode', 'language', 'instalments', 'certificate', 'profilePicture'] as const;

/**
 * Help centre: Ask Lumen first (it answers questions about courses, the learner's progress, how Lumen works and
 * anything else), then quick answers that work without internet. Lumen has no human advisors: help is the AI.
 */
export default function HelpPage() {
  const { t } = useTranslation();
  const { setOpen } = useAssistant();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('help.title')} subtitle={t('help.subtitle')} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-start">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="adire group flex flex-col items-start gap-3 rounded-xl bg-accent p-6 text-left text-ink-inverse focus-visible:outline-accent-muted md:p-8"
        >
          <span className="flex items-center gap-2 text-lg font-bold">
            <Sparkles aria-hidden filled className="h-6 w-6" />
            {t('help.assistant.title')}
          </span>
          <span className="text-accent-soft">{t('help.assistant.body')}</span>
          <span className="mt-2 inline-flex items-center gap-1 font-bold underline-offset-4 group-hover:underline">
            {t('help.assistant.action')}
            <ArrowRight aria-hidden className="h-4 w-4" />
          </span>
        </button>

        <section aria-labelledby="faq" className="flex flex-col gap-2 rounded-xl bg-surface p-5 md:p-6">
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
      </div>
    </div>
  );
}
