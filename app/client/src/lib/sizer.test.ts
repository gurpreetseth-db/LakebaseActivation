import { describe, expect, test } from 'vitest';
import { approxConnections, evaluateSizer, type SizerInput, type SizerRules } from './sizer';

const rules: SizerRules = {
  minCu: 0.5,
  maxFixedCu: 112,
  maxAutoscaleCu: 64,
  maxSpreadCu: 16,
  scaleToZeroMaxCu: 32,
  ramPerCu: 2,
  maxSecondaries: 3,
  maxReadReplicas: 6,
  minIdleMinutes: 1,
  maxIdleMinutes: 10080,
  defaultIdleMinutes: 1440,
  connections: [
    [0.5, 104],
    [4, 839],
    [32, 4000],
  ],
  profiles: [
    { key: 'office', label: 'Office hours', description: '', busyHoursPerDay: 9, burstsPerDay: 2, loadPct: 50 },
    { key: 'always', label: 'Always on', description: '', busyHoursPerDay: 24, burstsPerDay: 1, loadPct: 60 },
  ],
};

const base: SizerInput = {
  minCu: 2,
  maxCu: 8,
  scaleToZero: false,
  idleMinutes: 60,
  secondaries: 0,
  readReplicas: 0,
  profileKey: 'office',
};

const errors = (i: Partial<SizerInput>) =>
  evaluateSizer(rules, { ...base, ...i })
    .issues.filter((x) => x.level === 'error')
    .map((x) => x.message);

describe('evaluateSizer rules', () => {
  test('a normal autoscaling range is valid and sized at 2 GB per CU', () => {
    const r = evaluateSizer(rules, base);
    expect(r.valid).toBe(true);
    expect(r.mode).toBe('autoscaling');
    expect(r.ramMinGb).toBe(4);
    expect(r.ramMaxGb).toBe(16);
  });

  test('max minus min may not exceed 16 CU', () => {
    expect(errors({ minCu: 4, maxCu: 20 })).toEqual([]);
    expect(errors({ minCu: 0.5, maxCu: 32 })).toHaveLength(1);
  });

  test('autoscaling stops at 64 CU but a fixed size can go to 112', () => {
    expect(errors({ minCu: 56, maxCu: 72 })).toHaveLength(1);
    expect(errors({ minCu: 48, maxCu: 64 })).toEqual([]);
    expect(errors({ minCu: 112, maxCu: 112 })).toEqual([]);
    expect(errors({ minCu: 112, maxCu: 120 })).not.toEqual([]);
  });

  test('scale to zero needs a maximum of 32 CU or less, fixed or autoscaling', () => {
    expect(errors({ scaleToZero: true, minCu: 16, maxCu: 32 })).toEqual([]);
    expect(errors({ scaleToZero: true, minCu: 32, maxCu: 48 })).toHaveLength(1);
    expect(errors({ scaleToZero: true, minCu: 48, maxCu: 48 })).toHaveLength(1);
  });

  test('the idle timeout is bounded to 1 minute to 7 days', () => {
    expect(errors({ scaleToZero: true, idleMinutes: 0.5 })).toHaveLength(1);
    expect(errors({ scaleToZero: true, idleMinutes: 10081 })).toHaveLength(1);
    expect(errors({ scaleToZero: true, idleMinutes: 10080 })).toEqual([]);
  });

  test('high availability and scale to zero are mutually exclusive', () => {
    expect(errors({ scaleToZero: true, secondaries: 1 })).toHaveLength(1);
    expect(errors({ scaleToZero: false, secondaries: 3 })).toEqual([]);
    expect(errors({ secondaries: 4 })).toHaveLength(1);
  });

  test('a single secondary warns about read resilience', () => {
    const r = evaluateSizer(rules, { ...base, secondaries: 1 });
    expect(r.issues.some((i) => i.level === 'warn')).toBe(true);
    expect(evaluateSizer(rules, { ...base, secondaries: 2 }).issues.some((i) => i.level === 'warn')).toBe(false);
  });

  test('read replicas are capped at 6', () => {
    expect(errors({ readReplicas: 6 })).toEqual([]);
    expect(errors({ readReplicas: 7 })).toHaveLength(1);
  });

  test('min above max and below the smallest size are rejected', () => {
    expect(errors({ minCu: 8, maxCu: 4 }).length).toBeGreaterThan(0);
    expect(errors({ minCu: 0.25, maxCu: 4 }).length).toBeGreaterThan(0);
  });

  test('an invalid configuration has no estimate', () => {
    expect(evaluateSizer(rules, { ...base, minCu: 0.5, maxCu: 32 }).estimate).toBeNull();
  });
});

describe('evaluateSizer estimate', () => {
  test('scale to zero uses far fewer CU-hours than always-on at max', () => {
    const on = evaluateSizer(rules, { ...base, scaleToZero: false });
    const off = evaluateSizer(rules, { ...base, scaleToZero: true, idleMinutes: 5 });
    expect(off.estimate!.cuHoursPerDay).toBeLessThan(on.estimate!.cuHoursPerDay);
    expect(off.estimate!.activeHours).toBeLessThan(24);
    expect(on.estimate!.activeHours).toBe(24);
  });

  test('a longer idle timeout means more active hours', () => {
    const short = evaluateSizer(rules, { ...base, scaleToZero: true, idleMinutes: 5 }).estimate!;
    const long = evaluateSizer(rules, { ...base, scaleToZero: true, idleMinutes: 1440 }).estimate!;
    expect(long.activeHours).toBeGreaterThan(short.activeHours);
  });

  test('every extra compute multiplies the estimate and the baseline alike', () => {
    const one = evaluateSizer(rules, base).estimate!;
    const three = evaluateSizer(rules, { ...base, secondaries: 1, readReplicas: 1 }).estimate!;
    expect(three.cuHoursPerDay).toBeCloseTo(one.cuHoursPerDay * 3, 0);
    expect(three.baselineCuHoursPerDay).toBeCloseTo(one.baselineCuHoursPerDay * 3, 0);
    expect(three.savingsPct).toBe(one.savingsPct);
  });

  test('active hours never exceed 24', () => {
    const e = evaluateSizer(rules, { ...base, scaleToZero: true, idleMinutes: 10080, profileKey: 'always' }).estimate!;
    expect(e.activeHours).toBeLessThanOrEqual(24);
  });
});

describe('approxConnections', () => {
  test('uses the largest listed size at or below the maximum, never overstating', () => {
    expect(approxConnections(rules.connections, 0.5)).toBe(104);
    expect(approxConnections(rules.connections, 8)).toBe(839);
    expect(approxConnections(rules.connections, 64)).toBe(4000);
  });
  test('returns null below the smallest listed size', () => {
    expect(approxConnections(rules.connections, 0.25)).toBeNull();
  });
});
