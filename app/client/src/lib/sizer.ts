// Compute sizer: validates a Lakebase compute configuration against the documented rules and gives a
// relative (never monetary) idea of how much compute a workload shape would use. All limits come from
// config/content/explorer.json (`sizer`), so a docs change is a content edit, not a code change.

export interface SizerRules {
  minCu: number;
  maxFixedCu: number;
  maxAutoscaleCu: number;
  maxSpreadCu: number;
  scaleToZeroMaxCu: number;
  ramPerCu: number;
  maxSecondaries: number;
  maxReadReplicas: number;
  minIdleMinutes: number;
  maxIdleMinutes: number;
  defaultIdleMinutes: number;
  connections: [number, number][];
  profiles: SizerProfile[];
}

export interface SizerProfile {
  key: string;
  label: string;
  description: string;
  busyHoursPerDay: number;
  burstsPerDay: number;
  loadPct: number;
}

export interface SizerInput {
  minCu: number;
  maxCu: number;
  scaleToZero: boolean;
  idleMinutes: number;
  secondaries: number;
  readReplicas: number;
  profileKey: string;
}

export interface SizerIssue {
  level: 'error' | 'warn' | 'info';
  message: string;
}

export interface SizerEstimate {
  activeHours: number;
  cuHoursPerDay: number;
  baselineCuHoursPerDay: number;
  savingsPct: number;
}

export interface SizerResult {
  valid: boolean;
  mode: 'fixed' | 'autoscaling';
  issues: SizerIssue[];
  ramMinGb: number;
  ramMaxGb: number;
  approxConnections: number | null;
  estimate: SizerEstimate | null;
}

/** Largest listed connection figure at or below the given CU (never overstates what a size supports). */
export function approxConnections(table: [number, number][], cu: number): number | null {
  let best: number | null = null;
  for (const [tableCu, conns] of [...table].sort((a, b) => a[0] - b[0])) {
    if (tableCu <= cu) best = conns;
  }
  return best;
}

export function evaluateSizer(rules: SizerRules, input: SizerInput): SizerResult {
  const issues: SizerIssue[] = [];
  const err = (message: string) => issues.push({ level: 'error', message });
  const warn = (message: string) => issues.push({ level: 'warn', message });
  const info = (message: string) => issues.push({ level: 'info', message });

  const { minCu, maxCu } = input;
  const fixed = minCu === maxCu;

  if (minCu < rules.minCu) err(`The smallest size is ${rules.minCu} CU.`);
  if (maxCu > rules.maxFixedCu) err(`The largest size is ${rules.maxFixedCu} CU.`);
  if (minCu > maxCu) err('The minimum cannot be larger than the maximum.');

  if (minCu <= maxCu && !fixed) {
    if (maxCu > rules.maxAutoscaleCu) {
      err(
        `Autoscaling is available up to ${rules.maxAutoscaleCu} CU. Above that, use a fixed size (minimum = maximum).`
      );
    }
    if (maxCu - minCu > rules.maxSpreadCu) {
      err(`The maximum minus the minimum cannot exceed ${rules.maxSpreadCu} CU (now ${maxCu - minCu}).`);
    }
  }

  if (input.scaleToZero) {
    if (maxCu > rules.scaleToZeroMaxCu) {
      err(`Scale to zero needs a maximum of ${rules.scaleToZeroMaxCu} CU or less.`);
    }
    if (input.idleMinutes < rules.minIdleMinutes || input.idleMinutes > rules.maxIdleMinutes) {
      err(`The idle timeout runs from ${rules.minIdleMinutes} minute to ${rules.maxIdleMinutes / 1440} days.`);
    }
    if (input.secondaries > 0) {
      err('High availability computes cannot scale to zero. Turn one of them off.');
    }
    if (!fixed && minCu <= maxCu) {
      info('After a suspend the compute restarts at its minimum size, then scales up with load.');
    }
  }

  if (input.secondaries < 0 || input.secondaries > rules.maxSecondaries) {
    err(`High availability supports 1 to ${rules.maxSecondaries} secondaries.`);
  } else if (input.secondaries > 0) {
    info(
      'Secondaries sit in other availability zones and cannot scale below the primary’s current size, so budget for them at roughly the primary’s size.'
    );
    if (input.secondaries === 1) {
      warn(
        'With one secondary and read access on, reads through the read-only host are interrupted during a failover. Use two or more for resilient reads.'
      );
    }
  }

  if (input.readReplicas < 0 || input.readReplicas > rules.maxReadReplicas) {
    err(`A branch supports up to ${rules.maxReadReplicas} read replicas.`);
  } else if (input.readReplicas > 0) {
    info('Read replicas share the same storage, so they add compute but no storage. They are eventually consistent.');
  }

  const valid = !issues.some((i) => i.level === 'error');
  const profile = rules.profiles.find((p) => p.key === input.profileKey) ?? rules.profiles[0];

  let estimate: SizerEstimate | null = null;
  if (valid && profile) {
    const busy = profile.busyHoursPerDay;
    const avgBusyCu = minCu + ((maxCu - minCu) * profile.loadPct) / 100;
    const tail = input.scaleToZero ? (profile.burstsPerDay * input.idleMinutes) / 60 : 24 - busy;
    const activeHours = input.scaleToZero ? Math.min(24, busy + tail) : 24;
    const idleHours = Math.max(0, activeHours - busy);
    const perCompute = busy * avgBusyCu + idleHours * minCu;
    const computes = 1 + input.secondaries + input.readReplicas;
    const cuHoursPerDay = perCompute * computes;
    const baselineCuHoursPerDay = 24 * maxCu * computes;
    estimate = {
      activeHours: round(activeHours),
      cuHoursPerDay: round(cuHoursPerDay),
      baselineCuHoursPerDay: round(baselineCuHoursPerDay),
      savingsPct: Math.max(0, Math.round((1 - cuHoursPerDay / baselineCuHoursPerDay) * 100)),
    };
  }

  return {
    valid,
    mode: fixed ? 'fixed' : 'autoscaling',
    issues,
    ramMinGb: minCu * rules.ramPerCu,
    ramMaxGb: maxCu * rules.ramPerCu,
    approxConnections: approxConnections(rules.connections, maxCu),
    estimate,
  };
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}
