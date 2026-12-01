import { animate } from 'framer-motion';
import { Bike, Download, Gauge, IndianRupee, Layers, Leaf, Package, Timer, TrendingDown, Utensils } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts';
import type { HostelId, KpiSet, OpsMetricsDTO, PredictionsDTO, ScatterPoint, WeekdayStat } from '@shared/types';
import { DemoClockPanel } from '../components/DemoClock';
import { Card, Chip, Skeleton, SimChip, cx } from '../components/ui';
import { useApp } from '../lib/app';
import { STATUS_LABEL, STATUS_TONE, inr } from '../lib/format';
import { usePoll } from '../lib/hooks';

const HOSTEL_COLOR: Record<string, string> = { bh1: '#2F6FED', bh2: '#FC8019', gh1: '#8B5CF6' };
const HOSTEL_NAME: Record<string, string> = { bh1: 'Boys Hostel 1', bh2: 'Boys Hostel 2', gh1: 'Girls Hostel 1' };

function AnimatedNumber({ value, decimals = 0, prefix = '', suffix = '' }: { value: number; decimals?: number; prefix?: string; suffix?: string }) {
  const [shown, setShown] = useState(value);
  const last = useRef(value);
  useEffect(() => {
    const controls = animate(last.current, value, {
      duration: 0.9,
      ease: 'easeOut',
      onUpdate: (v) => {
        last.current = v;
        setShown(v);
      },
    });
    return () => controls.stop();
  }, [value]);
  return (
    <span>
      {prefix}
      {shown.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
      {suffix}
    </span>
  );
}

function Kpi({ icon, label, children, hint, accent }: { icon: ReactNode; label: string; children: ReactNode; hint?: ReactNode; accent?: boolean }) {
  return (
    <Card className="flex flex-col justify-between gap-3">
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-stone-100 text-ink-2">{icon}</div>
        <div className="text-xs font-semibold uppercase tracking-wide text-ink-3">{label}</div>
      </div>
      <div className={cx('font-display text-4xl font-bold leading-none', accent && 'text-brand-dark')}>{children}</div>
      {hint && <div className="text-xs text-ink-3">{hint}</div>}
    </Card>
  );
}

function KpiRow({ k, tripCost, label }: { k: KpiSet; tripCost: number; label: string }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
      <Kpi icon={<Package className="h-4 w-4" />} label="Orders" hint={`${label} · ${k.slots} slot${k.slots === 1 ? '' : 's'} with orders`}>
        <AnimatedNumber value={k.orders} />
      </Kpi>
      <Kpi icon={<Layers className="h-4 w-4" />} label="Batches" hint="Confirmed MessBunk rider trips">
        <AnimatedNumber value={k.batches} />
      </Kpi>
      <Kpi icon={<Bike className="h-4 w-4" />} label="Rider trips saved" hint="Batched orders − batches" accent>
        <AnimatedNumber value={k.tripsSaved} />
      </Kpi>
      <Kpi icon={<IndianRupee className="h-4 w-4" />} label="Last-mile cost saved" hint={<>Assumption: {inr(tripCost)} per avoidable trip (TRIP_COST_INR)</>} accent>
        <AnimatedNumber value={k.costSavedInr} prefix="₹" />
      </Kpi>
      <Kpi icon={<Gauge className="h-4 w-4" />} label="Avg slot fill" hint={`Of ${40}-order rider capacity`}>
        <AnimatedNumber value={k.avgFillPct} suffix="%" />
      </Kpi>
      <Kpi icon={<Timer className="h-4 w-4" />} label="Avg pickup time" hint="Gate arrival → collected">
        {k.avgPickupMin === null ? <span className="text-ink-3">–</span> : <AnimatedNumber value={k.avgPickupMin} decimals={1} suffix=" min" />}
      </Kpi>
    </div>
  );
}

interface TipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: ScatterPoint }>;
}
function ScatterTip({ active, payload }: TipProps) {
  const p = active && payload?.[0]?.payload;
  if (!p) return null;
  return (
    <div className="rounded-2xl bg-ink px-3.5 py-2.5 text-sm text-white shadow-2xl">
      <div className="font-semibold">
        {HOSTEL_NAME[p.hostelId]} · {p.date}
      </div>
      <div className="text-white/80">
        Mess Score <b className="text-white">{p.score.toFixed(1)}</b> → <b className="text-brand">{p.orders}</b> orders
      </div>
      <div className="text-xs text-white/60">{p.dishes.join(', ')}</div>
      <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-white/50">{p.live ? 'Live demo slot' : 'Simulated data'}</div>
    </div>
  );
}

function WeekdayTip({ active, payload }: { active?: boolean; payload?: ReadonlyArray<{ payload?: WeekdayStat }> }) {
  const p = active && payload?.[0]?.payload;
  if (!p) return null;
  return (
    <div className="max-w-[300px] rounded-2xl bg-ink px-3.5 py-2.5 text-sm text-white shadow-2xl">
      <div className="font-semibold">
        {p.weekday} · avg <span className="text-brand">{p.avgOrders}</span> orders per dinner slot
      </div>
      {p.avgScore !== null && <div className="text-white/70">Avg Mess Score {p.avgScore.toFixed(1)}</div>}
      <div className="mt-1.5 space-y-0.5 border-t border-white/15 pt-1.5 text-xs">
        {p.menus.map((m) => (
          <div key={m.hostelId}>
            <span className="font-semibold" style={{ color: HOSTEL_COLOR[m.hostelId] }}>
              {m.hostelName}:
            </span>{' '}
            <span className="text-white/80">{m.dishes.join(', ') || '—'}</span>
          </div>
        ))}
      </div>
      <div className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-white/50">Simulated data + live demo</div>
    </div>
  );
}

export default function OpsPage() {
  const { config } = useApp();
  const metrics = usePoll<OpsMetricsDTO>('/ops/metrics');
  const preds = usePoll<PredictionsDTO>('/ops/predictions', 8000);
  const [scope, setScope] = useState<'today' | 'history' | null>(null);
  const [hostelFilter, setHostelFilter] = useState<'all' | HostelId>('all');
  const m = metrics.data;
  const effective = scope ?? (m && m.today.orders > 0 ? 'today' : 'history');

  const scatterBy = (h: string, live: boolean): ScatterPoint[] => (m?.scatter ?? []).filter((p) => p.hostelId === h && p.live === live);

  return (
    <main className="mx-auto max-w-[1360px] space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold leading-tight">Campus ops · Swiggy</h1>
          <p className="text-sm text-ink-3">KIET Group of Institutions, Ghaziabad · MessBunk pilot dashboard</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone="neutral">History is simulated · live demo orders are added on top</Chip>
          <a href="/api/ops/export.csv" download className="inline-flex items-center gap-2 rounded-2xl bg-ink px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-black active:scale-95">
            <Download className="h-4 w-4" /> Export slot data (CSV)
          </a>
        </div>
      </div>

      <DemoClockPanel />

      <section aria-label="Key metrics" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold">Impact</h2>
          <div className="flex gap-1 rounded-2xl bg-stone-200/70 p-1">
            {(
              [
                ['today', 'Today (live demo)'],
                ['history', 'Last 28 days'],
              ] as const
            ).map(([k, label]) => (
              <button key={k} onClick={() => setScope(k)} className={cx('flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition', effective === k ? 'bg-white shadow-sm' : 'text-ink-3')}>
                {label}
                {k === 'history' && <SimChip />}
              </button>
            ))}
          </div>
        </div>
        {!m ? (
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-6">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-36 rounded-3xl" />
            ))}
          </div>
        ) : (
          <KpiRow k={effective === 'today' ? m.today : m.history} tripCost={m.tripCostInr} label={effective === 'today' ? m.clock.label.split('·')[0].trim() : 'simulated, 4 weeks'} />
        )}
      </section>

      {m && m.liveSlots.length > 0 && (
        <Card>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-display text-lg font-bold">Today&apos;s slots · live</h3>
            <span className="text-xs text-ink-3">Updates every 3 s</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {m.liveSlots.map((s) => (
              <div key={s.slotId} className="rounded-2xl bg-cream p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold leading-tight">
                    {s.hostelName}
                    <div className="text-xs font-medium text-ink-3">{s.label}</div>
                  </div>
                  <Chip tone={STATUS_TONE[s.status]}>{STATUS_LABEL[s.status]}</Chip>
                </div>
                <div className="mt-2 flex items-end justify-between">
                  <div className="font-display text-2xl font-bold">
                    {s.orders} <span className="text-sm font-semibold text-ink-3">orders</span>
                  </div>
                  <div className="text-right text-xs text-ink-2">
                    fee <b>{s.fee === 0 ? 'FREE' : inr(s.fee)}</b>
                    {s.score !== null && <div>score {s.score.toFixed(1)}</div>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-xl font-bold">Mess Score vs orders per slot</h3>
            <SimChip />
          </div>
          {m ? (
            <p className="mb-2 text-sm text-ink-2">
              Every <b>1-point drop</b> in Mess Score ≈ <b className="text-brand-dark">+{Math.abs(m.regression.slope).toFixed(1)} orders</b> per dinner slot (R² {m.regression.r2.toFixed(2)}, {m.regression.n} slots).
            </p>
          ) : (
            <Skeleton className="mb-2 h-5 w-3/4" />
          )}
          <div className="h-[340px]">
            {!m ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 16, bottom: 22, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7D9CB" />
                  <XAxis type="number" dataKey="score" name="Mess Score" domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} label={{ value: 'Mess Score (1–5)', position: 'insideBottom', offset: -12, fill: '#7C6F66', fontSize: 12 }} tick={{ fill: '#4A3F38', fontSize: 12 }} />
                  <YAxis type="number" dataKey="orders" name="Orders" label={{ value: 'Orders per slot', angle: -90, position: 'insideLeft', fill: '#7C6F66', fontSize: 12 }} tick={{ fill: '#4A3F38', fontSize: 12 }} />
                  <Tooltip content={ScatterTip} cursor={{ strokeDasharray: '3 3' }} />
                  <Legend verticalAlign="top" height={30} />
                  {(['bh1', 'bh2', 'gh1'] as const).map((h) => (
                    <Scatter key={h} name={HOSTEL_NAME[h]} data={scatterBy(h, false)} fill={HOSTEL_COLOR[h]} fillOpacity={0.6} />
                  ))}
                  <Scatter
                    name="Live demo slot"
                    data={(['bh1', 'bh2', 'gh1'] as const).flatMap((h) => scatterBy(h, true))}
                    fill="#1C1410"
                    shape="star"
                  />
                </ScatterChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="font-display text-xl font-bold">Orders by day of week</h3>
              <SimChip />
            </div>
            <div className="flex gap-1 rounded-xl bg-stone-200/70 p-1">
              {(['all', 'bh1', 'bh2', 'gh1'] as const).map((h) => (
                <button key={h} onClick={() => setHostelFilter(h)} className={cx('rounded-lg px-2.5 py-1 text-xs font-semibold', hostelFilter === h ? 'bg-white shadow-sm' : 'text-ink-3')}>
                  {h === 'all' ? 'All' : h.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <p className="mb-2 text-sm text-ink-2">Average dinner-slot orders. Hover a bar to see which menu drives it.</p>
          <div className="h-[340px]">
            {!m ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={m.weekdayStats[hostelFilter]} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7D9CB" vertical={false} />
                  <XAxis dataKey="weekday" tick={{ fill: '#4A3F38', fontSize: 12 }} />
                  <YAxis tick={{ fill: '#4A3F38', fontSize: 12 }} label={{ value: 'Avg orders', angle: -90, position: 'insideLeft', fill: '#7C6F66', fontSize: 12 }} />
                  <Tooltip content={WeekdayTip} cursor={{ fill: 'rgba(252,128,25,.08)' }} />
                  <Bar dataKey="avgOrders" name="Avg orders" fill="#FC8019" radius={[3, 3, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <TrendingDown className="h-5 w-5 text-brand" />
              <h3 className="font-display text-xl font-bold">Demand prediction · {preds.data?.tomorrowLabel ?? 'tomorrow'}</h3>
            </div>
            <p className="text-sm text-ink-3">Per-hostel linear regression on 4 weeks of simulated score → orders history, applied to tomorrow&apos;s expected Mess Score.</p>
          </div>
          <SimChip />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead>
              <tr className="border-b border-ink/15 text-[11px] font-bold uppercase tracking-wide text-ink-3">
                <th className="py-2 pr-3">Hostel</th>
                <th className="py-2 pr-3">Tomorrow&apos;s dinner</th>
                <th className="py-2 pr-3 text-right">Pred. score</th>
                <th className="py-2 pr-3 text-right">Pred. orders</th>
                <th className="py-2 pr-3">Batch?</th>
                <th className="py-2 pr-3 text-right">Riders</th>
                <th className="py-2">Why (AI)</th>
              </tr>
            </thead>
            <tbody>
              {!preds.data
                ? Array.from({ length: 3 }, (_, i) => (
                    <tr key={i}>
                      <td colSpan={7} className="py-2">
                        <Skeleton className="h-10 w-full" />
                      </td>
                    </tr>
                  ))
                : preds.data.rows.map((r) => (
                    <tr key={r.hostelId} className="border-b border-ink/5 align-top">
                      <td className="py-3 pr-3 font-semibold">{r.hostelName}</td>
                      <td className="py-3 pr-3 text-ink-2">{r.dishes.join(', ')}</td>
                      <td className="py-3 pr-3 text-right font-display text-lg font-bold">{r.predictedScore.toFixed(1)}</td>
                      <td className="py-3 pr-3 text-right">
                        <div className="font-display text-lg font-bold">{r.predictedOrders}</div>
                        <div className="text-[11px] text-ink-3">
                          {r.rangeLow}–{r.rangeHigh}
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <Chip tone={r.batchLikely ? 'green' : 'red'}>{r.batchLikely ? `Yes · fee ${r.expectedFee === 0 ? 'FREE' : inr(r.expectedFee)}` : 'Below 10'}</Chip>
                      </td>
                      <td className="py-3 pr-3 text-right font-semibold">{r.ridersNeeded}</td>
                      <td className="py-3 text-ink-2">
                        {r.explanation}
                        <span className="ml-1.5 align-middle text-[10px] font-semibold uppercase text-ink-3">{r.aiMode === 'groq' ? 'Groq' : 'mock AI'}</span>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Utensils className="h-5 w-5 text-emerald-700" />
              <h3 className="font-display text-xl font-bold">Mess-side view · predicted skips tonight</h3>
            </div>
            <p className="text-sm text-ink-3">Shared with each hostel mess so the cook can make fewer plates and cut waste.</p>
          </div>
          <Chip tone="neutral">Assumes 1.6 skipped plates per MessBunk order</Chip>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {!preds.data
            ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-36 rounded-2xl" />)
            : preds.data.skips.map((s) => (
                <div key={s.hostelId} className="rounded-2xl bg-white p-4 shadow-card">
                  <div className="flex items-center justify-between">
                    <div className="font-semibold">{s.hostelName}</div>
                    <Chip tone={s.tonightScore !== null && s.tonightScore < 3 ? 'red' : 'neutral'}>
                      score {s.tonightScore === null ? '–' : s.tonightScore.toFixed(1)} · {s.ratingsCount} votes
                    </Chip>
                  </div>
                  <div className="mt-3 flex items-end gap-2">
                    <div className="font-display text-5xl font-bold leading-none text-emerald-700">
                      <AnimatedNumber value={s.predictedSkips} />
                    </div>
                    <div className="pb-1 text-sm font-semibold text-ink-2">mess skips predicted</div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-center text-xs">
                    <div className="rounded-xl bg-cream p-2">
                      <div className="font-display text-xl font-bold">−{s.platesToCut}</div>
                      <div className="text-ink-3">plates to cook</div>
                    </div>
                    <div className="rounded-xl bg-cream p-2">
                      <div className="flex items-center justify-center gap-1 font-display text-xl font-bold">
                        <Leaf className="h-4 w-4 text-emerald-600" />
                        {s.foodSavedKg} kg
                      </div>
                      <div className="text-ink-3">food waste avoided</div>
                    </div>
                  </div>
                </div>
              ))}
        </div>
      </Card>
      <p className="pb-6 text-center text-xs text-ink-3">
        MessBunk is a concept prototype by Team Astra. All campus, restaurant, student and history data is fictional/simulated. AI mode: {config?.aiMode === 'groq' ? 'Groq live' : 'mock'}.
      </p>
    </main>
  );
}
