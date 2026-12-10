import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Sparkles, Sun, World, XCircle } from '../../components/ui/icons';
import { Button } from '../../components/ui/Button';
import { Banner } from '../../components/ui/Banner';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { StepIndicator } from '../../components/ui/StepIndicator';
import { PageHeader } from '../../components/layout/PageHeader';
import { useLearner, newId } from '../../state/learner';
import { useOnline } from '../../state/network';
import { useServerConfig } from '../../lib/config';
import { api } from '../../lib/api';
import { idb } from '../../offline/idb';
import { useFormat } from '../../i18n/format';
import { cn } from '../../lib/cn';
import { contentText } from '../../i18n/content';
import { dailyLoadWh, LOADS, PANEL_WATTS, PEAK_SUN_HOURS, SYSTEM_EFFICIENCY, USABLE_FRACTION, loadAt, simulate, STAGES, type Stage } from './solarModel';

const WORLD_ID = 'solar-clinic';
const BUDGET = 1_300_000;
const STAT_KEYS = ['generation', 'usable', 'fridgeDown', 'cost'] as const;
const MINUS = '−';
const PLUS = '+';
const UNIT_PANELS = '×';
const UNIT_WH = 'Wh';
const LOAD = dailyLoadWh();
const PER_PANEL = PANEL_WATTS * PEAK_SUN_HOURS * SYSTEM_EFFICIENCY;
const MIN_PANELS = Math.ceil(LOAD / PER_PANEL);
/** Energy used from 18:00 to 07:00, when there is no sun. */
const NIGHT_WH = [...Array.from({ length: 6 }, (_, i) => 18 + i), ...Array.from({ length: 7 }, (_, i) => i)].reduce((n, h) => n + loadAt(h), 0);
const MIN_BATTERY = Math.ceil(NIGHT_WH / USABLE_FRACTION);

interface WorldSave {
  key: string;
  sessionId: string;
  stage: Stage;
  load: string;
  panels: number;
  battery: number;
}

type Feedback = { ok: boolean; text: string } | null;

interface ServerWorld {
  id: string;
  title: string;
  subject: string;
  summary: string;
  status: string;
}

/** Battery charge over the two simulated days, as bars (sunny day, then cloudy day). */
function SocChart({ soc, usable, label }: { soc: number[]; usable: number; label: string }) {
  const w = 480;
  const h = 120;
  const bw = w / soc.length;
  return (
    <svg viewBox={`0 0 ${w} ${h + 16}`} role="img" aria-label={label} className="h-auto w-full">
      <rect x={w / 2} y={0} width={w / 2} height={h} className="fill-surface-sunken" />
      {soc.map((v, i) => {
        const bh = usable > 0 ? (v / usable) * h : 0;
        return <rect key={i} x={i * bw + 1} y={h - bh} width={bw - 2} height={bh} className={v <= 1 ? 'fill-danger' : 'fill-accent'} />;
      })}
      <line x1={0} x2={w} y1={h} y2={h} stroke="currentColor" strokeWidth={1} />
    </svg>
  );
}

export default function WorldsPage() {
  const { t, i18n } = useTranslation();
  const f = useFormat();
  const online = useOnline();
  const config = useServerConfig();
  const { queueOp } = useLearner();
  const [stage, setStage] = useState<Stage>('load');
  const [load, setLoad] = useState('');
  const [panels, setPanels] = useState(1);
  const [battery, setBattery] = useState(500);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [supervisor, setSupervisor] = useState<{
    text: string;
    ai: boolean;
  } | null>(null);
  const [asking, setAsking] = useState(false);
  const [others, setOthers] = useState<ServerWorld[]>([]);
  const session = useRef(newId());
  const aiReady = online && config.ai;
  const stageIndex = STAGES.indexOf(stage);

  useEffect(() => {
    let live = true;
    idb
      .get<WorldSave>('kv', `world:${WORLD_ID}`)
      .then((s) => {
        if (!live || !s) return;
        session.current = s.sessionId;
        setStage(s.stage);
        setLoad(s.load);
        setPanels(s.panels);
        setBattery(s.battery);
      })
      .catch(() => undefined);
    if (online)
      api<{ worlds: ServerWorld[] }>('/worlds')
        .then((r) => live && setOthers(r.worlds.filter((w) => w.id !== WORLD_ID)))
        .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [online]);

  const persist = (next: Partial<WorldSave>, status: string) => {
    const s: WorldSave = {
      key: `world:${WORLD_ID}`,
      sessionId: session.current,
      stage,
      load,
      panels,
      battery,
      ...next,
    };
    void idb.put('kv', s).catch(() => undefined);
    queueOp({
      type: 'sim_save',
      sessionId: session.current,
      kind: 'world',
      refKey: WORLD_ID,
      state: {
        stage: s.stage,
        load: s.load,
        panels: s.panels,
        battery: s.battery,
      },
      status,
    });
  };

  const evidence = (skill: string, ok: boolean, miss?: { code: string; detail: string }) =>
    queueOp({
      type: 'evidence',
      skill: `world:solar:${skill}`,
      value: ok ? 1 : 0,
      weight: 0.3,
      ...(miss && !ok ? { observation: { kind: 'misconception' as const, ...miss } } : {}),
    });

  const advance = (to: Stage) => {
    setStage(to);
    setFeedback(null);
    setSupervisor(null);
    persist({ stage: to }, to === 'done' ? 'completed' : 'in_progress');
  };

  const result = simulate(panels, battery);
  const cloudyDown = result.fridgeDownHours;
  const stats: Record<(typeof STAT_KEYS)[number], string> = {
    generation: t('worlds.solar.wh', { n: f.number(result.dailyGenerationWh) }),
    usable: t('worlds.solar.wh', { n: f.number(result.usableWh) }),
    fridgeDown: t('worlds.solar.hoursN', { n: cloudyDown }),
    cost: f.naira(result.costNaira),
  };

  const check = (e?: FormEvent) => {
    e?.preventDefault();
    setSupervisor(null);
    if (stage === 'load') {
      const n = Number(load.replace(/[, ]/g, ''));
      const ok = Number.isFinite(n) && Math.abs(n - LOAD) <= LOAD * 0.03;
      evidence('load_estimate', ok, {
        code: 'energy_vs_power',
        detail: 'Confused watts (power) with watt-hours (energy) when estimating daily load.',
      });
      setFeedback(
        ok
          ? { ok, text: t('worlds.solar.load.ok', { wh: f.number(LOAD) }) }
          : {
              ok,
              text: t(n > 0 && n < 400 ? 'worlds.solar.load.watts' : 'worlds.solar.load.wrong'),
            },
      );
      if (ok) persist({ load }, 'in_progress');
      return;
    }
    if (stage === 'panels') {
      const ok = panels >= MIN_PANELS;
      evidence('panel_sizing', ok, {
        code: 'ignored_losses',
        detail: 'Sized solar panels without allowing for sun hours and system losses.',
      });
      setFeedback(
        ok
          ? {
              ok,
              text: t('worlds.solar.panels.ok', {
                wh: f.number(Math.round(panels * PER_PANEL)),
                load: f.number(LOAD),
              }),
            }
          : {
              ok,
              text: t('worlds.solar.panels.short', {
                wh: f.number(Math.round(panels * PER_PANEL)),
                load: f.number(LOAD),
              }),
            },
      );
      return;
    }
    if (stage === 'battery') {
      const ok = battery >= MIN_BATTERY;
      evidence('battery_sizing', ok, {
        code: 'full_depth_discharge',
        detail: 'Sized the battery assuming 100% of its capacity is usable.',
      });
      setFeedback(
        ok
          ? {
              ok,
              text: t('worlds.solar.battery.ok', {
                night: f.number(NIGHT_WH),
                usable: f.number(Math.round(battery * USABLE_FRACTION)),
              }),
            }
          : {
              ok,
              text: t('worlds.solar.battery.short', {
                night: f.number(NIGHT_WH),
                usable: f.number(Math.round(battery * USABLE_FRACTION)),
              }),
            },
      );
      return;
    }
    if (stage === 'cloudy') {
      const inBudget = result.costNaira <= BUDGET;
      const ok = cloudyDown === 0 && inBudget;
      evidence('resilience', ok, {
        code: 'no_autonomy_margin',
        detail: 'Designed for a sunny day only, with no margin for cloudy weather.',
      });
      setFeedback({
        ok,
        text: ok
          ? t('worlds.solar.cloudy.ok', { cost: f.naira(result.costNaira) })
          : cloudyDown > 0
            ? t('worlds.solar.cloudy.down', { hours: cloudyDown })
            : t('worlds.solar.cloudy.budget', {
                cost: f.naira(result.costNaira),
                budget: f.naira(BUDGET),
              }),
      });
      persist({}, 'in_progress');
    }
  };

  const askSupervisor = async () => {
    setAsking(true);
    try {
      const r = await api<{ message: string }>('/ai/world', {
        method: 'POST',
        body: {
          worldId: WORLD_ID,
          stage,
          decision: stage === 'load' ? `Daily load estimate: ${load} Wh` : `${panels} panels of ${PANEL_WATTS} W, battery ${battery} Wh`,
          simulation: {
            dailyLoadWh: LOAD,
            dailyGenerationWh: result.dailyGenerationWh,
            usableBatteryWh: result.usableWh,
            fridgeDownHoursCloudy: cloudyDown,
            shedHours: result.sheddedHours,
            costNaira: result.costNaira,
            budgetNaira: BUDGET,
          },
          language: i18n.language.slice(0, 2),
        },
      });
      setSupervisor({ text: r.message, ai: true });
    } catch {
      setSupervisor({ text: t('worlds.supervisor.failed'), ai: false });
    } finally {
      setAsking(false);
    }
  };

  const restart = () => {
    session.current = newId();
    setLoad('');
    setPanels(1);
    setBattery(500);
    setFeedback(null);
    setSupervisor(null);
    setStage('load');
    void idb.delete('kv', `world:${WORLD_ID}`).catch(() => undefined);
  };

  const stepper = (label: string, value: number, set: (n: number) => void, step: number, min: number, max: number, unit: string) => (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-bold text-ink">{label}</span>
      <div className="flex items-center gap-2">
        <Button size="sm" onClick={() => set(Math.max(min, value - step))} aria-label={t('worlds.less', { what: label })}>
          {MINUS}
        </Button>
        <output aria-live="polite" className="min-w-24 text-center text-lg font-bold tabular-nums">
          {f.number(value)} {unit}
        </output>
        <Button size="sm" onClick={() => set(Math.min(max, value + step))} aria-label={t('worlds.more', { what: label })}>
          {PLUS}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('worlds.title')} subtitle={t('worlds.subtitle')} />

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Sun aria-hidden className="h-6 w-6 text-warning-strong" />
          <h2 className="text-xl font-bold">{t('worlds.solar.title')}</h2>
          <Badge tone="success">{t('labs.offline')}</Badge>
        </div>
        <p className="text-ink-secondary">{t('worlds.solar.brief')}</p>
        <table className="w-full max-w-lg text-left text-sm">
          <caption className="sr-only">{t('worlds.solar.loadsCaption')}</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="py-1 font-bold">
                {t('worlds.solar.col.device')}
              </th>
              <th scope="col" className="py-1 font-bold">
                {t('worlds.solar.col.watts')}
              </th>
              <th scope="col" className="py-1 font-bold">
                {t('worlds.solar.col.hours')}
              </th>
            </tr>
          </thead>
          <tbody>
            {LOADS.map((l) => (
              <tr key={l.id} className="border-b border-line/60">
                <td className="py-1">{t(`worlds.solar.loads.${l.id}`)}</td>
                <td className="py-1 tabular-nums">{l.watts}</td>
                <td className="py-1 tabular-nums">
                  {t('worlds.solar.hoursRange', {
                    from: String(l.hours[0]).padStart(2, '0'),
                    to: String((l.hours[l.hours.length - 1] + 1) % 24).padStart(2, '0'),
                    n: l.hours.length,
                  })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-sm text-ink-muted">
          {t('worlds.solar.facts', {
            panel: PANEL_WATTS,
            sun: PEAK_SUN_HOURS,
            eff: Math.round(SYSTEM_EFFICIENCY * 100),
            usable: Math.round(USABLE_FRACTION * 100),
          })}
        </p>
      </Card>

      <StepIndicator steps={STAGES.map((s) => t(`worlds.solar.stage.${s}`))} current={stageIndex} variant="compact" />

      <Card as="section" aria-labelledby="stage-title" className="flex flex-col gap-4">
        <h2 id="stage-title" className="text-lg font-bold">
          {t(`worlds.solar.stage.${stage}`)}
        </h2>
        {stage !== 'done' && <p className="text-ink-secondary">{t(`worlds.solar.${stage}.task`, { budget: f.naira(BUDGET) })}</p>}

        {stage === 'load' && (
          <form onSubmit={check} className="flex flex-wrap items-end gap-3">
            <Input label={t('worlds.solar.load.label')} inputMode="numeric" value={load} onChange={(e) => setLoad(e.target.value)} className="max-w-48" />
            <Button type="submit" variant="primary">
              {t('worlds.check')}
            </Button>
          </form>
        )}
        {stage === 'panels' && (
          <div className="flex flex-wrap items-end gap-4">
            {stepper(t('worlds.solar.panelsLabel'), panels, setPanels, 1, 1, 12, UNIT_PANELS)}
            <Button variant="primary" onClick={() => check()}>
              {t('worlds.check')}
            </Button>
          </div>
        )}
        {stage === 'battery' && (
          <div className="flex flex-wrap items-end gap-4">
            {stepper(t('worlds.solar.batteryLabel'), battery, setBattery, 250, 250, 8000, UNIT_WH)}
            <Button variant="primary" onClick={() => check()}>
              {t('worlds.check')}
            </Button>
          </div>
        )}
        {stage === 'cloudy' && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end gap-4">
              {stepper(t('worlds.solar.panelsLabel'), panels, setPanels, 1, 1, 12, UNIT_PANELS)}
              {stepper(t('worlds.solar.batteryLabel'), battery, setBattery, 250, 250, 8000, UNIT_WH)}
            </div>
            <SocChart soc={result.soc} usable={result.usableWh} label={t('worlds.solar.chartLabel', { hours: cloudyDown })} />
            <div className="flex justify-between text-xs text-ink-muted">
              <span>{t('worlds.solar.day1')}</span>
              <span>{t('worlds.solar.day2')}</span>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {STAT_KEYS.map((k) => (
                <div key={k} className="rounded-lg bg-surface-sunken p-3">
                  <dt className="text-ink-muted">{t(`worlds.solar.stat.${k}`)}</dt>
                  <dd className={cn('font-bold tabular-nums', ((k === 'fridgeDown' && cloudyDown > 0) || (k === 'cost' && result.costNaira > BUDGET)) && 'text-danger')}>
                    {stats[k]}
                  </dd>
                </div>
              ))}
            </dl>
            <Button variant="primary" onClick={() => check()} className="self-start">
              {t('worlds.solar.cloudy.submit')}
            </Button>
          </div>
        )}
        {stage === 'done' && (
          <div className="flex flex-col gap-3">
            <Banner tone="success" title={t('worlds.solar.done.title')}>
              {t('worlds.solar.done.body', {
                panels,
                battery: f.number(battery),
                cost: f.naira(result.costNaira),
              })}
            </Banner>
            <Button onClick={restart} className="self-start">
              {t('worlds.restart')}
            </Button>
          </div>
        )}

        {feedback && (
          <div role="status" className={cn('flex items-start gap-2 rounded-lg p-3', feedback.ok ? 'bg-success-soft' : 'bg-danger-soft')}>
            {feedback.ok ? <Check aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-success" /> : <XCircle aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-danger" />}
            <p>{feedback.text}</p>
          </div>
        )}
        {feedback?.ok && stage !== 'done' && (
          <Button variant="primary" className="self-start" onClick={() => advance(STAGES[stageIndex + 1])}>
            {t('worlds.next')}
          </Button>
        )}

        {stage !== 'done' && (
          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <Button size="sm" icon={Sparkles} onClick={askSupervisor} disabled={!aiReady || asking} loading={asking} className="self-start">
              {t('worlds.supervisor.ask')}
            </Button>
            {!aiReady && <p className="text-sm text-ink-muted">{online ? t('worlds.supervisor.unavailable') : t('worlds.supervisor.offline')}</p>}
            {supervisor && (
              <blockquote className="rounded-lg bg-surface-sunken p-3">
                <p className="text-xs font-bold text-ink-muted">{supervisor.ai ? t('worlds.supervisor.aiLabel') : t('worlds.supervisor.errorLabel')}</p>
                <p>{supervisor.text}</p>
              </blockquote>
            )}
          </div>
        )}
      </Card>

      {others.length > 0 && (
        <section aria-labelledby="more-worlds" className="flex flex-col gap-3">
          <h2 id="more-worlds" className="text-lg font-bold">
            {t('worlds.moreTitle')}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {others.map((w) => (
              <li key={w.id}>
                <Card className="flex h-full flex-col gap-2" tone="sunken">
                  <div className="flex items-center gap-2">
                    <World aria-hidden className="h-5 w-5 text-ink-muted" />
                    <h3 className="font-bold">{contentText(w.title, i18n.language)}</h3>
                  </div>
                  <p className="text-sm text-ink-secondary">{contentText(w.summary, i18n.language)}</p>
                  <Badge tone="neutral" className="self-start">
                    {t('labs.comingSoon')}
                  </Badge>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
