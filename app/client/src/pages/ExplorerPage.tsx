import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Slider,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@databricks/appkit-ui/react';
import {
  ArrowLeft,
  BookOpen,
  Compass,
  ExternalLink,
  Gauge,
  ListFilter,
  Newspaper,
  Search,
  Sparkles,
} from 'lucide-react';
import { useAppData } from '@/lib/AppData';
import { fetchExplorer } from '@/lib/api';
import { evaluateSizer, type SizerInput } from '@/lib/sizer';
import { cn } from '@/lib/utils';
import type { AppConfig, ExplorerContent, ExplorerStatus } from '@/lib/types';

const TABS = ['new', 'limits', 'choose', 'sizer'] as const;
type TabKey = (typeof TABS)[number];

const STATUS_STYLE: Record<ExplorerStatus, string> = {
  GA: 'border-success/40 bg-success/10 text-success',
  'Public Preview': 'border-primary/40 bg-primary/10 text-primary',
  Beta: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  Documented: 'border-border bg-muted text-muted-foreground',
};

const docUrl = (base: string, source: string): string => (/^https?:\/\//.test(source) ? source : `${base}${source}`);

function StatusBadge({ status }: { status: ExplorerStatus }) {
  return (
    <span className={cn('rounded-full border px-2 py-0.5 text-xs font-medium', STATUS_STYLE[status])}>{status}</span>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border bg-card text-muted-foreground hover:bg-muted'
      )}
    >
      {children}
    </button>
  );
}

function SourceLink({ base, source, label = 'Docs' }: { base: string; source: string; label?: string }) {
  return (
    <a
      href={docUrl(base, source)}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
    >
      {label}
      <ExternalLink className="h-3 w-3" aria-hidden />
    </a>
  );
}

function ModuleLink({ config, moduleKey }: { config: AppConfig; moduleKey?: string }) {
  const meta = config.modules.find((m) => m.key === moduleKey);
  if (!meta) return null;
  return (
    <Link
      to={`/module/${meta.key}`}
      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
    >
      <BookOpen className="h-3 w-3" aria-hidden />
      Module {meta.order}: {meta.title}
    </Link>
  );
}

// ---------- What's new ----------

function WhatsNew({ data, config }: { data: ExplorerContent; config: AppConfig }) {
  const [status, setStatus] = useState<ExplorerStatus | 'all'>('all');
  const [area, setArea] = useState('all');
  const statuses = useMemo(() => [...new Set(data.whatsNew.map((i) => i.status))], [data]);
  const areas = useMemo(() => [...new Set(data.whatsNew.map((i) => i.area))], [data]);
  const items = data.whatsNew.filter(
    (i) => (status === 'all' || i.status === status) && (area === 'all' || i.area === area)
  );

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by stage">
          <ListFilter className="h-4 w-4 text-muted-foreground" aria-hidden />
          <Chip active={status === 'all'} onClick={() => setStatus('all')}>
            All stages
          </Chip>
          {statuses.map((s) => (
            <Chip key={s} active={status === s} onClick={() => setStatus(s)}>
              {s}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by area">
          <span className="w-4" aria-hidden />
          <Chip active={area === 'all'} onClick={() => setArea('all')}>
            All areas
          </Chip>
          {areas.map((a) => (
            <Chip key={a} active={area === a} onClick={() => setArea(a)}>
              {a}
            </Chip>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        {items.length} of {data.whatsNew.length} updates. <strong>Documented</strong> means the page describes the
        feature without a stage label. Checked against the documentation on {data.asOf}.
      </p>
      {items.length === 0 ? (
        <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          Nothing matches those filters.
        </p>
      ) : (
        <ol className="space-y-3">
          {items.map((i) => (
            <li key={i.id}>
              <Card>
                <CardContent className="space-y-2 pt-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={i.status} />
                    <Badge variant="secondary">{i.area}</Badge>
                    <span className="text-xs text-muted-foreground">{i.date}</span>
                  </div>
                  <h3 className="text-base font-semibold text-foreground">{i.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{i.detail}</p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <SourceLink base={config.branding.docsBaseUrl} source={i.source} label="Read the source" />
                    <ModuleLink config={config} moduleKey={i.module} />
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

// ---------- Limits ----------

function Limits({ data, config }: { data: ExplorerContent; config: AppConfig }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const categories = useMemo(() => [...new Set(data.limits.map((l) => l.category))], [data]);
  const q = query.trim().toLowerCase();
  const rows = data.limits.filter(
    (l) =>
      (category === 'all' || l.category === category) &&
      (!q || `${l.name} ${l.value} ${l.note} ${l.category}`.toLowerCase().includes(q))
  );

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search limits, e.g. branches, replicas, restore, 64 CU"
          aria-label="Search limits"
          className="pl-9"
        />
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
        <Chip active={category === 'all'} onClick={() => setCategory('all')}>
          All
        </Chip>
        {categories.map((c) => (
          <Chip key={c} active={category === c} onClick={() => setCategory(c)}>
            {c}
          </Chip>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {rows.length} of {data.limits.length} limits, checked on {data.asOf}. Limits change: the linked page is the
        source of truth.
      </p>
      {rows.length === 0 ? (
        <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          No limit matches “{query}”.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Limit</th>
                <th className="px-3 py-2 font-medium">Value</th>
                <th className="hidden px-3 py-2 font-medium md:table-cell">Good to know</th>
                <th className="px-3 py-2 font-medium">
                  <span className="sr-only">Source</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((l) => (
                <tr key={l.id} className="align-top">
                  <td className="px-3 py-2.5">
                    <span className="font-medium text-foreground">{l.name}</span>
                    <span className="block text-xs text-muted-foreground">{l.category}</span>
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-foreground">{l.value}</td>
                  <td className="hidden px-3 py-2.5 text-muted-foreground md:table-cell">{l.note}</td>
                  <td className="px-3 py-2.5">
                    <SourceLink base={config.branding.docsBaseUrl} source={l.source} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------- Which feature? ----------

function Chooser({ data, config }: { data: ExplorerContent; config: AppConfig }) {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of data.chooser) for (const t of c.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([t]) => t)
      .slice(0, 12);
  }, [data]);

  const results = useMemo(() => {
    const words = query
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 1);
    return data.chooser
      .filter((c) => !tag || c.tags.includes(tag))
      .map((c) => {
        const hay = `${c.need} ${c.feature} ${c.why} ${c.tags.join(' ')}`.toLowerCase();
        const score = words.reduce((n, w) => n + (hay.includes(w) ? 1 : 0), 0);
        return { c, score };
      })
      .filter((r) => words.length === 0 || r.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((r) => r.c);
  }, [data, query, tag]);

  return (
    <div className="space-y-4">
      <div className="relative">
        <Sparkles
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Describe what you need, e.g. “undo a bad delete” or “cheaper dev databases”"
          aria-label="Describe what you need"
          className="pl-9"
        />
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by topic">
        <Chip active={tag === ''} onClick={() => setTag('')}>
          Any topic
        </Chip>
        {tags.map((t) => (
          <Chip key={t} active={tag === t} onClick={() => setTag(tag === t ? '' : t)}>
            {t}
          </Chip>
        ))}
      </div>
      {results.length === 0 ? (
        <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          Nothing matches. Try fewer words, or ask the assistant on the{' '}
          <Link to="/ask" className="text-primary underline">
            Ask Lakebase
          </Link>{' '}
          page.
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {results.map((c) => (
            <li key={c.id}>
              <Card className="h-full">
                <CardHeader className="pb-2">
                  <p className="text-xs font-medium text-muted-foreground">I need to…</p>
                  <CardTitle className="text-sm font-medium leading-snug">{c.need}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <p className="text-sm font-semibold text-primary">→ {c.feature}</p>
                  <p className="text-sm leading-relaxed text-muted-foreground">{c.why}</p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
                    <SourceLink base={config.branding.docsBaseUrl} source={c.source} />
                    <ModuleLink config={config} moduleKey={c.module} />
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------- Compute sizer ----------

function Labeled({ label, value, children }: { label: string; value: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium text-foreground">{label}</span>
        <span className="font-mono text-xs text-muted-foreground">{value}</span>
      </div>
      {children}
    </div>
  );
}

const ISSUE_STYLE = {
  error: 'border-destructive/40 bg-destructive/10 text-destructive',
  warn: 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300',
  info: 'border-border bg-muted/60 text-muted-foreground',
} as const;

function Sizer({ data }: { data: ExplorerContent }) {
  const { sizer } = data;
  const first = sizer.presets[0];
  const [input, setInput] = useState<SizerInput>({
    minCu: first.minCu,
    maxCu: first.maxCu,
    scaleToZero: first.scaleToZero,
    idleMinutes: first.idleMinutes,
    secondaries: first.secondaries,
    readReplicas: first.readReplicas,
    profileKey: first.profileKey,
  });
  const [preset, setPreset] = useState(first.key);
  const set = (patch: Partial<SizerInput>) => {
    setPreset('');
    setInput((cur) => ({ ...cur, ...patch }));
  };
  const result = useMemo(() => evaluateSizer(sizer, input), [sizer, input]);
  const profile = sizer.profiles.find((p) => p.key === input.profileKey) ?? sizer.profiles[0];
  const e = result.estimate;
  const bar = (n: number) =>
    e && e.baselineCuHoursPerDay > 0 ? Math.max(2, Math.round((n / e.baselineCuHoursPerDay) * 100)) : 0;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Try a configuration. The sizer applies the documented rules as you move the controls, and shows how much compute
        a workload shape would use. It is an illustration in compute-unit hours, <strong>not a price</strong>: use the
        official calculator for cost.
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Start from a preset">
        {sizer.presets.map((p) => (
          <Chip
            key={p.key}
            active={preset === p.key}
            onClick={() => {
              setPreset(p.key);
              setInput({
                minCu: p.minCu,
                maxCu: p.maxCu,
                scaleToZero: p.scaleToZero,
                idleMinutes: p.idleMinutes,
                secondaries: p.secondaries,
                readReplicas: p.readReplicas,
                profileKey: p.profileKey,
              });
            }}
          >
            {p.label}
          </Chip>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Gauge className="h-4 w-4" aria-hidden /> Configuration
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <Labeled label="Minimum size" value={`${input.minCu} CU · ${input.minCu * sizer.ramPerCu} GB`}>
              <Slider
                aria-label="Minimum CU"
                min={sizer.minCu}
                max={sizer.maxFixedCu}
                step={0.5}
                value={[input.minCu]}
                onValueChange={([v]) => set({ minCu: v })}
              />
            </Labeled>
            <Labeled label="Maximum size" value={`${input.maxCu} CU · ${input.maxCu * sizer.ramPerCu} GB`}>
              <Slider
                aria-label="Maximum CU"
                min={sizer.minCu}
                max={sizer.maxFixedCu}
                step={0.5}
                value={[input.maxCu]}
                onValueChange={([v]) => set({ maxCu: v })}
              />
            </Labeled>
            <div className="flex items-center justify-between gap-3">
              <div>
                <label htmlFor="stz" className="text-sm font-medium text-foreground">
                  Scale to zero
                </label>
                <p className="text-xs text-muted-foreground">Suspend the compute when idle.</p>
              </div>
              <Switch id="stz" checked={input.scaleToZero} onCheckedChange={(v) => set({ scaleToZero: v })} />
            </div>
            {input.scaleToZero ? (
              <div className="space-y-2">
                <label htmlFor="idle" className="text-sm font-medium text-foreground">
                  Idle timeout (minutes)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id="idle"
                    type="number"
                    min={sizer.minIdleMinutes}
                    max={sizer.maxIdleMinutes}
                    value={input.idleMinutes}
                    onChange={(ev) => set({ idleMinutes: Number(ev.target.value) })}
                    className="w-28"
                  />
                  {[
                    { label: '5 min', m: 5 },
                    { label: '1 h', m: 60 },
                    { label: '24 h (default)', m: sizer.defaultIdleMinutes },
                    { label: '7 d', m: sizer.maxIdleMinutes },
                  ].map((o) => (
                    <Chip key={o.label} active={input.idleMinutes === o.m} onClick={() => set({ idleMinutes: o.m })}>
                      {o.label}
                    </Chip>
                  ))}
                </div>
              </div>
            ) : null}
            <Labeled
              label="High-availability secondaries"
              value={input.secondaries === 0 ? 'off' : String(input.secondaries)}
            >
              <Slider
                aria-label="High availability secondaries"
                min={0}
                max={sizer.maxSecondaries + 1}
                step={1}
                value={[input.secondaries]}
                onValueChange={([v]) => set({ secondaries: v })}
              />
            </Labeled>
            <Labeled label="Read replicas" value={String(input.readReplicas)}>
              <Slider
                aria-label="Read replicas"
                min={0}
                max={sizer.maxReadReplicas + 1}
                step={1}
                value={[input.readReplicas]}
                onValueChange={([v]) => set({ readReplicas: v })}
              />
            </Labeled>
            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">Workload shape</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Workload shape">
                {sizer.profiles.map((p) => (
                  <Chip key={p.key} active={input.profileKey === p.key} onClick={() => set({ profileKey: p.key })}>
                    {p.label}
                  </Chip>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{profile.description}</p>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2 text-base">
                Result
                <Badge variant={result.valid ? 'secondary' : 'destructive'}>
                  {result.valid ? `Valid · ${result.mode}` : 'Not allowed'}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Memory</dt>
                  <dd className="font-semibold text-foreground">
                    {result.ramMinGb === result.ramMaxGb
                      ? `${result.ramMaxGb} GB`
                      : `${result.ramMinGb} to ${result.ramMaxGb} GB`}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Approx. connections at max</dt>
                  <dd className="font-semibold text-foreground">
                    {result.approxConnections ? `${result.approxConnections.toLocaleString()}+` : 'n/a'}
                  </dd>
                </div>
              </dl>
              <p className="text-xs text-muted-foreground">
                Connection figures are approximate reference values; the project limits page does not state a connection
                limit, so confirm in the console.
              </p>
              {result.issues.length > 0 ? (
                <ul className="space-y-2" aria-live="polite">
                  {result.issues.map((i) => (
                    <li key={i.message} className={cn('rounded-md border px-3 py-2 text-sm', ISSUE_STYLE[i.level])}>
                      <span className="font-semibold">
                        {i.level === 'error' ? 'Rule: ' : i.level === 'warn' ? 'Heads up: ' : 'Note: '}
                      </span>
                      {i.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Compute used per day, for “{profile.label}”</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {e ? (
                <>
                  <div
                    className="space-y-2"
                    aria-label="Compute used per day, compared with always-on at your maximum size"
                  >
                    <div>
                      <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                        <span>Your configuration</span>
                        <span className="font-mono">{e.cuHoursPerDay} CU-hours</span>
                      </div>
                      <div className="h-3 rounded-full bg-muted">
                        <div
                          className="h-3 rounded-full bg-primary transition-all"
                          style={{ width: `${bar(e.cuHoursPerDay)}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                        <span>Always on at your maximum</span>
                        <span className="font-mono">{e.baselineCuHoursPerDay} CU-hours</span>
                      </div>
                      <div className="h-3 rounded-full bg-muted">
                        <div className="h-3 rounded-full bg-muted-foreground/50" style={{ width: '100%' }} />
                      </div>
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Active about <strong>{e.activeHours} h</strong> of 24. That is roughly{' '}
                    <strong>{e.savingsPct}% less</strong> compute than running flat out all day.
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Model: busy hours run at the average of your range for this workload, any idle tail at the minimum,
                    and every secondary and replica is counted like the primary. Real usage differs.
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Fix the rule violations above to see an estimate.</p>
              )}
            </CardContent>
          </Card>

          {input.scaleToZero ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">What a suspend does</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-destructive">Lost</p>
                  <ul className="ml-4 list-disc space-y-1 text-muted-foreground">
                    {sizer.suspend.loses.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-success">Kept</p>
                  <ul className="ml-4 list-disc space-y-1 text-muted-foreground">
                    {sizer.suspend.keeps.map((k) => (
                      <li key={k}>{k}</li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// ---------- Page ----------

export function ExplorerPage() {
  const { config } = useAppData();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<ExplorerContent | null>(null);
  const [error, setError] = useState('');

  const requested = params.get('tab');
  const tab: TabKey = (TABS as readonly string[]).includes(requested ?? '') ? (requested as TabKey) : 'new';

  useEffect(() => {
    fetchExplorer()
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
          <Link to="/">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Dashboard
          </Link>
        </Button>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
          <Compass className="h-6 w-6" aria-hidden /> Lakebase Explorer
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          What is new, the limits that matter, which feature fits a need, and a sizer you can play with. Every figure
          links to the documentation page it came from.
        </p>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Couldn&apos;t load the Explorer</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : !data ? (
        <p className="animate-pulse text-center text-sm text-muted-foreground">Loading…</p>
      ) : (
        <Tabs value={tab} onValueChange={(v) => setParams(v === 'new' ? {} : { tab: v }, { replace: true })}>
          <TabsList className="h-auto w-full flex-wrap justify-start">
            <TabsTrigger value="new">
              <Newspaper className="mr-1.5 h-4 w-4" /> What&apos;s new
            </TabsTrigger>
            <TabsTrigger value="limits">
              <ListFilter className="mr-1.5 h-4 w-4" /> Limits
            </TabsTrigger>
            <TabsTrigger value="choose">
              <Sparkles className="mr-1.5 h-4 w-4" /> Which feature?
            </TabsTrigger>
            <TabsTrigger value="sizer">
              <Gauge className="mr-1.5 h-4 w-4" /> Compute sizer
            </TabsTrigger>
          </TabsList>
          <TabsContent value="new">
            <WhatsNew data={data} config={config} />
          </TabsContent>
          <TabsContent value="limits">
            <Limits data={data} config={config} />
          </TabsContent>
          <TabsContent value="choose">
            <Chooser data={data} config={config} />
          </TabsContent>
          <TabsContent value="sizer">
            <Sizer data={data} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
