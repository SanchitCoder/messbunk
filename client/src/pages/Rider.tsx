import { AnimatePresence, motion } from 'framer-motion';
import { Bike, Check, ChevronRight, Delete, Eye, EyeOff, MapPin, PackageCheck, Store } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { RiderBatchDTO, RiderBatchesDTO } from '@shared/types';
import { Button, Card, Chip, Empty, ProgressBar, Skeleton, cx } from '../components/ui';
import { api, bump, errMsg } from '../lib/api';
import { useApp } from '../lib/app';
import { fmtMinute } from '../lib/format';
import { usePoll } from '../lib/hooks';

function CodePad({ batch, reveal }: { batch: RiderBatchDTO; reveal: boolean }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [flash, setFlash] = useState<{ kind: 'ok' | 'bad'; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (value: string): Promise<void> => {
    setBusy(true);
    try {
      const r = await api.post<{ maskedName: string }>('/rider/verify-code', { slotId: batch.slotId, code: value, orderId: selected ?? undefined });
      setFlash({ kind: 'ok', msg: `Handed over to ${r.maskedName}` });
      setSelected(null);
      bump();
    } catch (e) {
      setFlash({ kind: 'bad', msg: errMsg(e) });
    } finally {
      setBusy(false);
      setCode('');
      window.setTimeout(() => setFlash(null), 2000);
    }
  };

  const press = (d: string): void => {
    if (busy) return;
    const next = (code + d).slice(0, 4);
    setCode(next);
    if (next.length === 4) void submit(next);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (document.activeElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      if (/^[0-9]$/.test(e.key)) press(e.key);
      if (e.key === 'Backspace') setCode((c) => c.slice(0, -1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const pending = batch.orders.filter((o) => !o.collected);
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      <div className="space-y-2">
        <div className="mb-1 text-sm font-semibold text-ink-2">Tap an order to hand it over (or just type a code)</div>
        <div className="grid max-h-[460px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
          {batch.orders.map((o) => (
            <button
              key={o.id}
              disabled={o.collected}
              onClick={() => setSelected((s) => (s === o.id ? null : o.id))}
              className={cx(
                'flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition',
                o.collected ? 'border-transparent bg-emerald-50' : selected === o.id ? 'border-brand bg-brand-soft' : 'border-transparent bg-white shadow-card hover:border-brand/40',
              )}
            >
              <div className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', o.collected ? 'bg-emerald-500 text-white' : 'bg-stone-100 text-ink-3')}>
                {o.collected ? <Check className="h-5 w-5" strokeWidth={3} /> : <PackageCheck className="h-5 w-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{o.maskedName}</div>
                <div className="truncate text-xs text-ink-3">{o.summary}</div>
              </div>
              {reveal && o.code && !o.collected && <span className="rounded-lg bg-ink px-2 py-1 font-mono text-sm font-semibold text-white">{o.code}</span>}
              {o.collected && o.collectedMin !== null && <span className="text-xs font-semibold text-emerald-800">{fmtMinute(o.collectedMin)}</span>}
            </button>
          ))}
        </div>
        {pending.length === 0 && <div className="rounded-2xl bg-emerald-50 p-4 text-center font-semibold text-emerald-800">All {batch.orderCount} orders collected</div>}
      </div>

      <Card className="h-fit">
        <div className="text-sm font-semibold text-ink-2">{selected ? `Code for ${batch.orders.find((o) => o.id === selected)?.maskedName}` : 'Enter student’s 4-digit code'}</div>
        <motion.div animate={flash?.kind === 'bad' ? { x: [0, -10, 10, -8, 8, 0] } : { x: 0 }} className="my-3 flex justify-center gap-2.5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={cx('flex h-16 w-14 items-center justify-center rounded-2xl border-2 font-display text-4xl font-bold', flash?.kind === 'ok' ? 'border-emerald-500 bg-emerald-50' : flash?.kind === 'bad' ? 'border-red-500 bg-red-50' : code.length === i ? 'border-brand bg-white' : 'border-stone-200 bg-cream')}>
              {code[i] ?? ''}
            </div>
          ))}
        </motion.div>
        <div className="h-9">
          <AnimatePresence mode="wait">
            {flash && (
              <motion.div key={flash.msg} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className={cx('rounded-xl px-3 py-1.5 text-center text-sm font-semibold', flash.kind === 'ok' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700')}>
                {flash.msg}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button key={d} onClick={() => press(d)} disabled={busy} className="tap rounded-2xl bg-cream py-3.5 font-display text-2xl font-bold transition active:scale-95 active:bg-brand-soft disabled:opacity-50">
              {d}
            </button>
          ))}
          <button onClick={() => setCode('')} className="tap rounded-2xl bg-stone-100 py-3.5 text-sm font-semibold text-ink-3 active:scale-95">
            Clear
          </button>
          <button onClick={() => press('0')} disabled={busy} className="tap rounded-2xl bg-cream py-3.5 font-display text-2xl font-bold transition active:scale-95 active:bg-brand-soft">
            0
          </button>
          <button onClick={() => setCode((c) => c.slice(0, -1))} aria-label="Backspace" className="tap flex items-center justify-center rounded-2xl bg-stone-100 text-ink-3 active:scale-95">
            <Delete className="h-6 w-6" />
          </button>
        </div>
      </Card>
    </div>
  );
}

function BatchView({ batch, reveal, onReveal }: { batch: RiderBatchDTO; reveal: boolean; onReveal: (v: boolean) => void }) {
  const { toast } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const allReady = batch.stops.every((s) => s.ready);
  const waiting = batch.stops.filter((s) => !s.ready).map((s) => s.name);
  const pickedUp = batch.pickedUpMin !== null;
  const arrived = batch.arrivedMin !== null;

  const act = async (key: string, fn: () => Promise<unknown>, ok: string): Promise<void> => {
    setBusy(key);
    try {
      await fn();
      toast(ok);
      bump();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-ink-3">
              <Bike className="h-4 w-4" /> {batch.riderName}
            </div>
            <h2 className="font-display text-2xl font-bold leading-tight">
              {batch.hostelName} · {batch.slotLabel}
            </h2>
            <div className="text-sm text-ink-2">
              Gate drop at <b>{fmtMinute(batch.slotMin)}</b> · restaurants ready by {fmtMinute(batch.readyByMin)}
            </div>
          </div>
          <Chip tone={arrived ? 'green' : pickedUp ? 'blue' : allReady ? 'green' : 'brand'}>{arrived ? 'At the gate' : pickedUp ? 'On the way' : allReady ? 'Ready to pick up' : 'Waiting for restaurants'}</Chip>
        </div>

        <div className="mt-5 flex items-stretch gap-2 overflow-x-auto pb-1">
          {batch.stops.map((s) => (
            <div key={s.restaurantId} className="flex items-center gap-2">
              <div className={cx('min-w-[190px] rounded-2xl border p-3', s.ready ? 'border-emerald-300 bg-emerald-50' : 'border-stone-200 bg-white')}>
                <div className="flex items-center gap-1.5 text-sm font-semibold">
                  <Store className="h-4 w-4 text-brand" /> {s.name}
                </div>
                <div className="mt-0.5 text-xs text-ink-3">
                  {s.orderCount} orders · {s.items.reduce((n, i) => n + i.qty, 0)} combos
                </div>
                <div className={cx('mt-1.5 text-xs font-semibold', s.ready ? 'text-emerald-700' : 'text-amber-700')}>{s.ready ? 'Packed & ready' : 'Preparing'}</div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-ink-3" />
            </div>
          ))}
          <div className={cx('min-w-[190px] rounded-2xl border p-3', arrived ? 'border-emerald-300 bg-emerald-50' : 'border-ink bg-ink text-white')}>
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <MapPin className="h-4 w-4 text-brand" /> MessBunk Point
            </div>
            <div className={cx('mt-0.5 text-xs', arrived ? 'text-ink-3' : 'text-white/70')}>{batch.point}</div>
            <div className={cx('mt-1.5 text-xs font-semibold', arrived ? 'text-emerald-700' : 'text-amber-300')}>{arrived ? `Arrived ${fmtMinute(batch.arrivedMin ?? 0)}` : 'Drop-off'}</div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button size="md" disabled={pickedUp || !allReady} loading={busy === 'pick'} onClick={() => void act('pick', () => api.post(`/rider/batches/${batch.slotId}/picked-up`), 'Batch picked up · heading to the gate')}>
            <PackageCheck className="h-5 w-5" /> {pickedUp ? `Picked up at ${fmtMinute(batch.pickedUpMin ?? 0)}` : `Picked up batch (${batch.orderCount} orders)`}
          </Button>
          <Button variant="dark" disabled={!pickedUp || arrived} loading={busy === 'arr'} onClick={() => void act('arr', () => api.post(`/rider/batches/${batch.slotId}/arrived`), 'Marked arrived · students can see their codes')}>
            <MapPin className="h-5 w-5" /> {arrived ? 'Arrived at gate' : 'Arrived at gate'}
          </Button>
          {!allReady && !pickedUp && <span className="text-sm font-medium text-amber-700">Waiting for {waiting.join(', ')}</span>}
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-bold">Gate handover</h3>
            <p className="text-sm text-ink-3">Masked names only. Each student shows a 4-digit code from their app.</p>
          </div>
          <div className="min-w-[220px]">
            <div className="mb-1 flex justify-between text-sm font-semibold">
              <span>
                {batch.collectedCount}/{batch.orderCount} collected
              </span>
              <span>{Math.round((batch.collectedCount / Math.max(1, batch.orderCount)) * 100)}%</span>
            </div>
            <ProgressBar value={batch.collectedCount} max={Math.max(1, batch.orderCount)} />
          </div>
        </div>
        {arrived ? (
          <CodePad batch={batch} reveal={reveal} />
        ) : (
          <div className="rounded-2xl bg-stone-50 px-4 py-8 text-center text-ink-3">Handover unlocks when you tap <b>Arrived at gate</b>.</div>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-ink/15 pt-3">
          <span className="text-[11px] font-bold uppercase tracking-wide text-ink-3">Demo helpers</span>
          <Button size="sm" variant="ghost" onClick={() => onReveal(!reveal)}>
            {reveal ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} {reveal ? 'Hide codes' : 'Show codes'}
          </Button>
          <Button size="sm" variant="ghost" disabled={allReady || pickedUp} loading={busy === 'ready'} onClick={() => void act('ready', () => api.post('/demo/mark-ready', { slotId: batch.slotId }), 'All restaurants marked ready')}>
            Mark all restaurants ready
          </Button>
          <Button size="sm" variant="ghost" disabled={!arrived} loading={busy === 'bots'} onClick={() => void act('bots', () => api.post('/demo/collect-bots', { slotId: batch.slotId }), 'Other students collected their orders')}>
            Auto-collect other students
          </Button>
        </div>
      </Card>
    </div>
  );
}

export default function RiderPage() {
  const [reveal, setReveal] = useState(false);
  const q = usePoll<RiderBatchesDTO>(`/rider/batches${reveal ? '?reveal=1' : ''}`);
  const [sel, setSel] = useState<string | null>(null);
  const batches = q.data?.batches ?? [];
  const batch = batches.find((b) => b.slotId === sel) ?? batches[0];

  return (
    <main className="mx-auto max-w-[1180px] space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink text-white">
            <Bike className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-bold leading-tight">Rider · batch run</h1>
            <p className="text-sm text-ink-3">One trip replaces dozens of separate deliveries to the gate.</p>
          </div>
        </div>
        {q.data && <Chip tone="dark">{q.data.clock.label}</Chip>}
      </div>

      {!q.data ? (
        <Skeleton className="h-64 rounded-3xl" />
      ) : batches.length === 0 ? (
        <Empty icon={<Bike />} title="No confirmed batch yet" hint="A batch is assigned at cutoff (6:30 PM for dinner) once at least 10 students have joined. Use the demo clock and simulate orders to see it." />
      ) : (
        <>
          {batches.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {batches.map((b) => (
                <button key={b.slotId} onClick={() => setSel(b.slotId)} className={cx('rounded-full px-4 py-2 text-sm font-semibold', b.slotId === batch.slotId ? 'bg-ink text-white' : 'bg-white shadow-card')}>
                  {b.hostelName} · {b.slotLabel} ({b.orderCount})
                </button>
              ))}
            </div>
          )}
          <BatchView batch={batch} reveal={reveal} onReveal={setReveal} />
        </>
      )}
    </main>
  );
}
