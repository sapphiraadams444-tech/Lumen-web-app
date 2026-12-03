import { describe, expect, it } from 'vitest';
import { dailyLoadWh, simulate } from '../src/features/worlds/solarModel';

describe('solar clinic world', () => {
  it('computes the daily load from the device table', () => {
    // fridge 60 W × 24 h + lights 40 W × 6 h + laptop 50 W × 4 h + phones 20 W × 3 h
    expect(dailyLoadWh()).toBe(1440 + 240 + 200 + 60);
  });
  it('an undersized system loses the fridge; a sized one does not, even on the cloudy day', () => {
    expect(simulate(2, 1000).fridgeDownHours).toBeGreaterThan(0);
    expect(simulate(4, 2000, { cloudyDay2: false }).fridgeDownHours).toBe(0);
    expect(simulate(4, 2000).fridgeDownHours).toBeGreaterThan(0); // fine when sunny, fails when cloudy
    expect(simulate(5, 2000).fridgeDownHours).toBe(0);
  });
  it('is deterministic and prices the design', () => {
    expect(simulate(5, 2000)).toEqual(simulate(5, 2000));
    expect(simulate(5, 2000).costNaira).toBe(5 * 85_000 + 500_000);
  });
});
