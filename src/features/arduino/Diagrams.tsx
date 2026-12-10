import { useTranslation } from 'react-i18next';
import { contentText } from '../../i18n/content';
import type { ReactNode } from 'react';

/**
 * Lesson diagrams drawn as SVG on the device: crisp at any zoom, a few hundred bytes each,
 * and they work offline with no image download. Explanatory labels are translated;
 * printed pin names, electrical identifiers and units remain literal.
 */
const L = {
  gnd: 'GND',
  v5: '5V',
  v33: '3.3V',
  vin: 'Vin',
  usb: 'USB',
  power: 'DC 7–12V',
  digital: 'DIGITAL 0–13 (~ = PWM)',
  analog: 'ANALOG A0–A5',
  chip: 'ATmega328P',
  reset: 'RESET',
  ledL: 'L (pin 13)',
  pin13: 'Pin 13',
  pin2: 'Pin 2',
  r220: '220 Ω',
  r10k: '10 kΩ',
  led: 'LED',
  long: '+ long leg',
  short: '− short leg',
  button: 'Button',
  pullup: 'internal pull-up',
  a0: 'A0',
  pot: 'Knob or LDR',
  vout: 'Vout = 5V × R2 / (R1 + R2)',
  r1: 'R1',
  r2: 'R2',
  d25: '25%',
  d50: '50%',
  d75: '75%',
  trig: 'TRIG',
  echo: 'ECHO',
  vcc: 'VCC',
  sensor: 'HC-SR04',
  out: 'pulse out',
  back: 'echo back',
  object: 'object',
  formula: 'cm = µs × 0.0343 ÷ 2',
};

function Frame({ children, label, viewBox = '0 0 320 180' }: { children: ReactNode; label: string; viewBox?: string }) {
  return (
    <svg viewBox={viewBox} role="img" aria-label={label} className="h-auto w-full max-w-xl text-ink" fontFamily="inherit" fontSize="10">
      {children}
    </svg>
  );
}

function T({ x, y, children, anchor = 'start', bold, light }: { x: number; y: number; children: string; anchor?: 'start' | 'middle' | 'end'; bold?: boolean; light?: boolean }) {
  const { i18n } = useTranslation();
  return (
    <text x={x} y={y} textAnchor={anchor} fontWeight={bold ? 700 : 500} fill={light ? '#fff' : 'currentColor'}>
      {contentText(children, i18n.language)}
    </text>
  );
}

function Uno() {
  return (
    <>
      <rect x="20" y="20" width="280" height="140" rx="10" fill="#0F6E8C" />
      <rect x="6" y="40" width="40" height="30" rx="3" fill="#B8BEC6" />
      <rect x="8" y="110" width="34" height="34" rx="4" fill="#20242B" />
      <rect x="90" y="26" width="200" height="12" rx="2" fill="#20242B" />
      <rect x="150" y="142" width="140" height="12" rx="2" fill="#20242B" />
      <rect x="150" y="80" width="90" height="34" rx="3" fill="#20242B" />
      <circle cx="80" cy="50" r="4" fill="#F5C518" />
      <rect x="250" y="60" width="16" height="12" rx="2" fill="#E5484D" />
      <g fontSize="9">
        <T light x={190} y={52} anchor="middle">{L.digital}</T>
        <T light x={220} y={137} anchor="middle">{L.analog}</T>
        <T light x={195} y={101} anchor="middle">{L.chip}</T>
        <T light x={26} y={58}>{L.usb}</T>
        <T light x={46} y={126}>{L.power}</T>
        <T light x={88} y={53}>{L.ledL}</T>
        <T light x={258} y={84} anchor="middle">{L.reset}</T>
      </g>
    </>
  );
}

function LedCircuit() {
  return (
    <>
      <rect x="20" y="40" width="60" height="100" rx="6" fill="#0F6E8C" />
      <T light x={50} y={66} anchor="middle">{L.pin13}</T>
      <T light x={50} y={124} anchor="middle">{L.gnd}</T>
      <path d="M80 62 H120" stroke="currentColor" strokeWidth="2" fill="none" />
      <path d="M120 62 l5 -8 l10 16 l10 -16 l10 16 l10 -16 l5 8" stroke="currentColor" strokeWidth="2" fill="none" />
      <T x={145} y={48} anchor="middle">{L.r220}</T>
      <path d="M170 62 H210" stroke="currentColor" strokeWidth="2" />
      <path d="M210 48 L238 62 L210 76 Z" fill="#E5484D" />
      <path d="M240 48 V76" stroke="currentColor" strokeWidth="3" />
      <T x={224} y={95} anchor="middle">{L.led}</T>
      <T x={200} y={40} anchor="middle">{L.long}</T>
      <T x={262} y={40} anchor="middle">{L.short}</T>
      <path d="M240 62 H280 V120 H80" stroke="currentColor" strokeWidth="2" fill="none" />
    </>
  );
}

function ButtonPullup() {
  return (
    <>
      <rect x="20" y="30" width="90" height="120" rx="6" fill="#0F6E8C" />
      <T light x={65} y={60} anchor="middle">{L.pin2}</T>
      <T light x={65} y={134} anchor="middle">{L.gnd}</T>
      <path d="M40 40 V52" stroke="#fff" strokeWidth="2" />
      <T light x={65} y={84} anchor="middle">{L.pullup}</T>
      <path d="M110 56 H180" stroke="currentColor" strokeWidth="2" />
      <circle cx="184" cy="56" r="4" fill="currentColor" />
      <path d="M186 50 L226 38" stroke="currentColor" strokeWidth="3" />
      <circle cx="232" cy="56" r="4" fill="currentColor" />
      <T x={208} y={30} anchor="middle">{L.button}</T>
      <path d="M236 56 H280 V130 H110" stroke="currentColor" strokeWidth="2" fill="none" />
    </>
  );
}

function Divider() {
  return (
    <>
      <T x={60} y={24} anchor="middle" bold>{L.v5}</T>
      <path d="M60 30 V50" stroke="currentColor" strokeWidth="2" />
      <rect x="48" y="50" width="24" height="40" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
      <T x={80} y={74}>{L.r1}</T>
      <path d="M60 90 V100 H140" stroke="currentColor" strokeWidth="2" />
      <circle cx="60" cy="100" r="3" fill="currentColor" />
      <T x={146} y={104}>{L.a0}</T>
      <path d="M60 100 V110" stroke="currentColor" strokeWidth="2" />
      <rect x="48" y="110" width="24" height="40" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
      <T x={80} y={134}>{L.r2}</T>
      <path d="M60 150 V166" stroke="currentColor" strokeWidth="2" />
      <T x={60} y={178} anchor="middle" bold>{L.gnd}</T>
      <T x={170} y={60}>{L.pot}</T>
      <T x={170} y={140}>{L.vout}</T>
    </>
  );
}

function Pwm() {
  const row = (y: number, duty: number, label: string) => {
    let d = `M20 ${y + 30}`;
    for (let i = 0; i < 4; i++) {
      const x = 20 + i * 60;
      d += ` V${y} H${x + 60 * duty} V${y + 30} H${x + 60}`;
    }
    return (
      <g key={label}>
        <path d={d} stroke="currentColor" strokeWidth="2" fill="none" />
        <T x={270} y={y + 20}>{label}</T>
      </g>
    );
  };
  return (
    <>
      {row(10, 0.25, L.d25)}
      {row(65, 0.5, L.d50)}
      {row(120, 0.75, L.d75)}
    </>
  );
}

function Ultrasonic() {
  return (
    <>
      <rect x="20" y="50" width="90" height="60" rx="6" fill="#3E63DD" />
      <circle cx="45" cy="80" r="16" fill="#B8BEC6" />
      <circle cx="85" cy="80" r="16" fill="#B8BEC6" />
      <T x={65} y={44} anchor="middle" bold>{L.sensor}</T>
      <g fontSize="9">
        <T x={26} y={124}>{L.vcc}</T>
        <T x={48} y={124}>{L.trig}</T>
        <T x={72} y={124}>{L.echo}</T>
        <T x={96} y={124}>{L.gnd}</T>
      </g>
      <path d="M115 72 H250" stroke="currentColor" strokeWidth="2" strokeDasharray="6 4" markerEnd="url(#arrow)" />
      <path d="M250 90 H115" stroke="currentColor" strokeWidth="2" strokeDasharray="2 4" markerEnd="url(#arrow)" />
      <T x={180} y={66} anchor="middle">{L.out}</T>
      <T x={180} y={104} anchor="middle">{L.back}</T>
      <rect x="256" y="40" width="14" height="80" fill="#8B8D98" />
      <T x={263} y={134} anchor="middle">{L.object}</T>
      <T x={160} y={160} anchor="middle" bold>{L.formula}</T>
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="currentColor" />
        </marker>
      </defs>
    </>
  );
}

const DIAGRAMS: Record<string, () => ReactNode> = {
  'uno-board': Uno,
  'led-circuit': LedCircuit,
  'button-pullup': ButtonPullup,
  'voltage-divider': Divider,
  'pwm-wave': Pwm,
  ultrasonic: Ultrasonic,
};

export function LessonDiagram({ id, caption }: { id: string; caption: string }) {
  const Draw = DIAGRAMS[id];
  if (!Draw) return null;
  return (
    <figure className="flex flex-col items-center gap-2 rounded-xl bg-surface-sunken p-4">
      <Frame label={caption} viewBox={id === 'voltage-divider' ? '0 0 320 185' : '0 0 320 180'}>
        <Draw />
      </Frame>
      <figcaption className="text-center text-sm text-ink-secondary">{caption}</figcaption>
    </figure>
  );
}
