/**
 * The "Solar clinic" Learning World: a deterministic energy model of a small rural health
 * clinic in Northern Nigeria. Everything is computed on the device (works offline); the AI
 * supervisor only comments on results the model has already produced.
 */
export interface Load {
  id: 'fridge' | 'lights' | 'laptop' | 'phones';
  watts: number;
  /** Hours of the day (0–23) the load is on. */
  hours: number[];
}

const range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);

export const LOADS: Load[] = [
  { id: 'fridge', watts: 60, hours: range(0, 24) }, // vaccine fridge, always on
  { id: 'lights', watts: 40, hours: range(18, 24) }, // 4 × 10 W LED, evening
  { id: 'laptop', watts: 50, hours: range(10, 14) }, // records laptop
  { id: 'phones', watts: 20, hours: range(15, 18) }, // phone charging
];

export const PANEL_WATTS = 150;
export const PEAK_SUN_HOURS = 5.5;
/** Wiring, heat and charge-controller losses. */
export const SYSTEM_EFFICIENCY = 0.75;
/** A lithium battery should not go below 20% charge. */
export const USABLE_FRACTION = 0.8;
export const CLOUDY_FACTOR = 0.35;
export const PANEL_COST_NAIRA = 85_000;
export const BATTERY_COST_PER_KWH_NAIRA = 250_000;

export const dailyLoadWh = () => LOADS.reduce((n, l) => n + l.watts * l.hours.length, 0);
export const loadAt = (hour: number) => LOADS.filter((l) => l.hours.includes(hour)).reduce((n, l) => n + l.watts, 0);
export const fridgeOnly = 60;

/** Share of the day's sunshine falling in each hour (sums to 1), 07:00–18:00. */
const SUN_SHAPE = (() => {
  const raw = range(0, 24).map((h) => (h >= 7 && h < 18 ? Math.sin(((h + 0.5 - 7) / 11) * Math.PI) : 0));
  const total = raw.reduce((a, b) => a + b, 0);
  return raw.map((x) => x / total);
})();

export interface SimResult {
  /** Battery charge (Wh) at the end of each hour, 48 values (sunny day, then cloudy day). */
  soc: number[];
  /** Hours (of 48) the fridge had no power. */
  fridgeDownHours: number;
  /** Hours other loads were switched off to protect the fridge. */
  sheddedHours: number;
  dailyGenerationWh: number;
  usableWh: number;
  costNaira: number;
}

/**
 * Two days, hour by hour: day 1 sunny, day 2 cloudy (35% sun). The battery starts half full.
 * When the battery runs low the controller sheds the lights, laptop and phones first, keeping
 * the vaccine fridge on as long as possible.
 */
export function simulate(panels: number, batteryWh: number, opts: { cloudyDay2?: boolean } = {}): SimResult {
  const usable = batteryWh * USABLE_FRACTION;
  const daily = panels * PANEL_WATTS * PEAK_SUN_HOURS * SYSTEM_EFFICIENCY;
  let charge = usable / 2;
  const soc: number[] = [];
  let fridgeDown = 0;
  let shed = 0;
  for (let t = 0; t < 48; t++) {
    const hour = t % 24;
    const sun = daily * SUN_SHAPE[hour] * (t >= 24 && opts.cloudyDay2 !== false ? CLOUDY_FACTOR : 1);
    let need = loadAt(hour);
    let available = charge + sun;
    if (available < need) {
      if (need > fridgeOnly) shed++;
      need = fridgeOnly;
      if (available < need) {
        fridgeDown++;
        need = 0;
        available = charge + sun;
      }
    }
    charge = Math.min(usable, Math.max(0, available - need));
    soc.push(charge);
  }
  return {
    soc,
    fridgeDownHours: fridgeDown,
    sheddedHours: shed,
    dailyGenerationWh: Math.round(daily),
    usableWh: Math.round(usable),
    costNaira: panels * PANEL_COST_NAIRA + Math.round((batteryWh / 1000) * BATTERY_COST_PER_KWH_NAIRA),
  };
}

export type Stage = 'load' | 'panels' | 'battery' | 'cloudy' | 'done';
export const STAGES: Stage[] = ['load', 'panels', 'battery', 'cloudy', 'done'];
