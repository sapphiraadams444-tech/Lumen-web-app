import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Cpu, Lightbulb, Plug, Wifi, CloudOff, ShieldCheck } from '../../components/ui/icons';
import { Tabs, panelId, tabId } from '../../components/ui/Tabs';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import type { LessonBlock, LessonCapabilities, LessonSection, LessonTab } from '../../shared/lessonPackage';
import { LessonDiagram } from '../arduino/Diagrams';
import { ArduinoSimulator } from '../arduino/Simulator';
import { cn } from '../../lib/cn';

/** What works where, on every structured lesson: offline, simulator, internet, hardware. */
export function CapabilityBadges({ caps }: { caps: LessonCapabilities }) {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-wrap gap-2" aria-label={t('lesson.capabilities.label')}>
      {caps.worksOffline && (
        <li>
          <Badge tone="success" icon={CloudOff}>
            {t('lesson.capabilities.offline')}
          </Badge>
        </li>
      )}
      {caps.simulatorOffline && (
        <li>
          <Badge tone="accent" icon={Cpu}>
            {t('lesson.capabilities.simulator')}
          </Badge>
        </li>
      )}
      {(caps.needsInternet ?? []).length > 0 && (
        <li>
          <Badge tone="neutral" icon={Wifi}>
            {t('lesson.capabilities.internet', { what: caps.needsInternet!.join(', ') })}
          </Badge>
        </li>
      )}
      {(caps.needsHardware ?? []).length > 0 && (
        <li>
          <Badge tone="neutral" icon={Plug}>
            {t('lesson.capabilities.hardware', { what: caps.needsHardware!.join(', ') })}
          </Badge>
        </li>
      )}
    </ul>
  );
}

function Exercise({ prompt, hint, solution }: { prompt: string; hint?: string; solution?: string }) {
  const { t } = useTranslation();
  const [shown, setShown] = useState<'none' | 'hint' | 'solution'>('none');
  return (
    <div className="flex flex-col gap-3 rounded-xl border-2 border-ink bg-surface p-5 shadow-hard">
      <p className="text-sm font-bold text-ink-muted">{t('lesson.exercise.title')}</p>
      <p className="text-lg text-ink">{prompt}</p>
      <div className="flex flex-wrap gap-2">
        {hint && shown === 'none' && (
          <Button size="sm" variant="secondary" icon={Lightbulb} onClick={() => setShown('hint')}>
            {t('lesson.exercise.hint')}
          </Button>
        )}
        {solution && shown !== 'solution' && (
          <Button size="sm" variant="tertiary" onClick={() => setShown('solution')}>
            {t('lesson.exercise.solution')}
          </Button>
        )}
      </div>
      {shown !== 'none' && hint && <p className="rounded-lg bg-accent-soft p-3 text-ink">{hint}</p>}
      {shown === 'solution' && solution && <pre className="overflow-x-auto rounded-lg bg-ink p-3 font-mono text-sm text-ink-inverse">{solution}</pre>}
    </div>
  );
}

export function Block({ block, onRun, savedCode }: { block: LessonBlock; onRun?: (code: string) => void; savedCode?: string }) {
  const { t } = useTranslation();
  switch (block.type) {
    case 'p':
      return <p>{block.text}</p>;
    case 'h':
      return <h2 className="pt-2 text-xl font-bold text-ink">{block.text}</h2>;
    case 'list': {
      const List = block.ordered ? 'ol' : 'ul';
      return (
        <List className={cn('flex flex-col gap-2 pl-6', block.ordered ? 'list-decimal' : 'list-disc')}>
          {block.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </List>
      );
    }
    case 'code':
      return (
        <figure className="flex flex-col gap-2">
          <pre className="overflow-x-auto rounded-lg bg-ink p-4 font-mono text-sm leading-6 text-ink-inverse">
            <code>{block.code}</code>
          </pre>
          {block.caption && <figcaption className="text-sm text-ink-muted">{block.caption}</figcaption>}
        </figure>
      );
    case 'callout': {
      const Icon = block.tone === 'tip' ? Lightbulb : block.tone === 'safety' ? ShieldCheck : AlertTriangle;
      return (
        <p className={cn('flex items-start gap-3 rounded-lg p-4 text-base text-ink', block.tone === 'tip' ? 'bg-accent-soft' : 'bg-warning-soft')}>
          <Icon aria-hidden className="mt-1 h-5 w-5 shrink-0" />
          <span>
            {block.tone === 'safety' && <strong className="mr-1">{t('lesson.safety')}</strong>}
            {block.text}
          </span>
        </p>
      );
    }
    case 'table':
      return (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-base">
            {block.caption && <caption className="pb-2 text-left text-sm text-ink-muted">{block.caption}</caption>}
            <thead>
              <tr>
                {block.head.map((h) => (
                  <th key={h} scope="col" className="border-b-2 border-line px-3 py-2 font-bold text-ink">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j} className="border-b border-line px-3 py-2">
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'diagram':
      return <LessonDiagram id={block.diagram} caption={block.caption} />;
    case 'simulator':
      return <ArduinoSimulator sketch={block.sketch} parts={block.parts} onRun={onRun} initialCode={savedCode} />;
    case 'exercise':
      return <Exercise prompt={block.prompt} hint={block.hint} solution={block.solution} />;
  }
}

/** Tabbed lessons (Overview · Wiring · Code · Specs · Practice). */
export function StructuredLesson({ sections, caps, onRun, savedCode }: { sections: LessonSection[]; caps: LessonCapabilities; onRun?: (code: string) => void; savedCode?: string }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<LessonTab>(sections[0]?.id ?? 'overview');
  const current = sections.find((s) => s.id === tab) ?? sections[0];
  const base = 'lesson-tabs';
  return (
    <div className="flex flex-col gap-4">
      <CapabilityBadges caps={caps} />
      {sections.length > 1 && <Tabs idBase={base} label={t('lesson.tabs.label')} tabs={sections.map((s) => ({ id: s.id, label: t(`lesson.tabs.${s.id}`) }))} value={tab} onChange={setTab} />}
      <article
        id={panelId(base, current.id)}
        role={sections.length > 1 ? 'tabpanel' : undefined}
        aria-labelledby={sections.length > 1 ? tabId(base, current.id) : undefined}
        className="flex flex-col gap-5 rounded-xl bg-surface p-5 text-lg leading-8 text-ink-secondary md:p-8"
      >
        {current.blocks.map((b, i) => (
          <Block key={`${current.id}-${i}`} block={b} onRun={onRun} savedCode={savedCode} />
        ))}
      </article>
    </div>
  );
}
