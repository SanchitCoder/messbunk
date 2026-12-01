import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, ChefHat, ClipboardList, Clock, Lock, Printer, X } from 'lucide-react';
import { useState } from 'react';
import type { PrepSheetDTO, RestaurantPrepDTO } from '@shared/types';
import { Button, Card, Chip, Empty, Skeleton, cx } from '../components/ui';
import { api, bump, errMsg } from '../lib/api';
import { useApp } from '../lib/app';
import { fmtDuration, fmtMinute } from '../lib/format';
import { useLocalStorage, usePoll } from '../lib/hooks';

function statusChip(s: PrepSheetDTO): { label: string; tone: 'neutral' | 'brand' | 'green' | 'red' | 'blue' } {
  if (s.status === 'failed') return { label: 'Batch cancelled (<10 orders)', tone: 'red' };
  if (s.status === 'empty') return { label: 'No orders', tone: 'neutral' };
  if (s.ready && s.status === 'preparing') return { label: 'Marked ready', tone: 'green' };
  switch (s.status) {
    case 'upcoming':
      return { label: 'Not open yet', tone: 'neutral' };
    case 'open':
      return { label: 'Collecting orders · provisional', tone: 'brand' };
    case 'preparing':
      return { label: 'Locked · prepare now', tone: 'blue' };
    case 'ready':
      return { label: 'Batch ready', tone: 'green' };
    case 'picked_up':
      return { label: 'Picked up by rider', tone: 'green' };
    case 'arrived':
    case 'completed':
      return { label: 'Delivered to gate', tone: 'green' };
  }
}

function PrintSheet({ sheet, restaurantName, onClose }: { sheet: PrepSheetDTO; restaurantName: string; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-ink/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="no-print mb-4 flex items-center justify-between">
          <h3 className="font-display text-xl font-bold">Printable prep sheet</h3>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print
            </Button>
            <Button size="sm" variant="ghost" onClick={onClose}>
              <X className="h-4 w-4" /> Close
            </Button>
          </div>
        </div>
        <div className="print-area text-ink">
          <div className="flex items-start justify-between border-b-2 border-ink pb-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-ink-3">MessBunk · prep sheet</div>
              <div className="font-display text-3xl font-bold">{restaurantName}</div>
            </div>
            <div className="text-right text-sm">
              <div className="font-semibold">
                {sheet.hostelName} · {sheet.slotLabel}
              </div>
              <div>{sheet.date}</div>
            </div>
          </div>
          <div className="my-4 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl border-2 border-ink p-2">
              <div className="text-[11px] font-semibold uppercase">Total orders</div>
              <div className="font-display text-3xl font-bold">{sheet.totalOrders}</div>
            </div>
            <div className="rounded-xl border-2 border-ink p-2">
              <div className="text-[11px] font-semibold uppercase">Ready by</div>
              <div className="font-display text-3xl font-bold">{fmtMinute(sheet.readyByMin)}</div>
            </div>
            <div className="rounded-xl border-2 border-ink p-2">
              <div className="text-[11px] font-semibold uppercase">Slot</div>
              <div className="font-display text-3xl font-bold">{fmtMinute(sheet.slotMin)}</div>
            </div>
          </div>
          <table className="w-full text-left">
            <thead>
              <tr className="border-b-2 border-ink text-xs uppercase">
                <th className="py-1.5">Item</th>
                <th className="py-1.5 text-right">Qty</th>
                <th className="w-12 py-1.5 text-center">✓</th>
              </tr>
            </thead>
            <tbody>
              {sheet.lines.map((l) => (
                <tr key={l.name} className="border-b border-ink/20 text-lg">
                  <td className="py-2 font-medium">{l.name}</td>
                  <td className="py-2 text-right font-display text-2xl font-bold">{l.qty}</td>
                  <td className="py-2 text-center">☐</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-4 text-xs text-ink-3">
            Combos: {sheet.combos.map((c) => `${c.qty}× ${c.name}`).join(' · ')} — {sheet.locked ? 'LOCKED at cutoff' : 'PROVISIONAL (not locked)'}. Pickup: {sheet.point}.
          </div>
        </div>
      </div>
    </div>
  );
}

function SheetCard({ sheet, restaurantId, restaurantName, minute }: { sheet: PrepSheetDTO; restaurantId: string; restaurantName: string; minute: number }) {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [print, setPrint] = useState(false);
  const chip = statusChip(sheet);
  const cancelled = sheet.status === 'failed' || sheet.status === 'empty';
  const canReady = sheet.locked && !cancelled && sheet.totalOrders > 0 && !sheet.ready;
  const untilCutoff = sheet.cutoffMin - minute;
  const overdue = sheet.locked && !sheet.ready && minute > sheet.readyByMin && !cancelled && sheet.totalOrders > 0;

  const markReady = async (): Promise<void> => {
    setBusy(true);
    try {
      await api.post(`/restaurant/${restaurantId}/ready`, { slotId: sheet.slotId });
      toast(`Batch marked ready · rider notified (${sheet.hostelName})`);
      bump();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.div layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
      <Card className={cx('h-full', sheet.locked && !cancelled && 'ring-2 ring-sky-200')}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-display text-xl font-bold leading-tight">
              {sheet.hostelName} · {sheet.slotLabel}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-2">
              <Clock className="h-4 w-4 text-brand" /> Delivery {fmtMinute(sheet.slotMin)} · ready by <b>{fmtMinute(sheet.readyByMin)}</b>
            </div>
          </div>
          <Chip tone={chip.tone}>{chip.label}</Chip>
        </div>

        <div className="mt-3 flex items-center gap-2 text-sm">
          {sheet.locked ? (
            <span className="flex items-center gap-1.5 font-semibold text-sky-800">
              <Lock className="h-4 w-4" /> Sheet locked at {fmtMinute(sheet.cutoffMin)}
            </span>
          ) : (
            <span className="font-medium text-ink-2">
              Locks at <b>{fmtMinute(sheet.cutoffMin)}</b>
              {untilCutoff > 0 && minute >= 0 ? ` · ${fmtDuration(untilCutoff)} left` : ''}
            </span>
          )}
        </div>

        {cancelled ? (
          <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-800">{sheet.status === 'failed' ? 'Fewer than 10 students joined. Nothing to prepare for MessBunk.' : 'No orders were placed in this slot.'}</p>
        ) : sheet.totalOrders === 0 ? (
          <p className="mt-3 rounded-2xl bg-stone-50 px-3 py-2.5 text-sm text-ink-3">No orders for {restaurantName} yet. This sheet fills as students order.</p>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-2xl bg-cream p-2.5">
                <div className="text-[11px] font-semibold uppercase text-ink-3">Total orders</div>
                <motion.div key={sheet.totalOrders} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} className="font-display text-3xl font-bold">
                  {sheet.totalOrders}
                </motion.div>
              </div>
              <div className="rounded-2xl bg-cream p-2.5">
                <div className="text-[11px] font-semibold uppercase text-ink-3">Ready by</div>
                <div className={cx('font-display text-3xl font-bold', overdue && 'text-red-600')}>{fmtMinute(sheet.readyByMin)}</div>
              </div>
            </div>
            <table className="mt-3 w-full text-left text-[15px]">
              <thead>
                <tr className="border-b border-ink/15 text-[11px] uppercase text-ink-3">
                  <th className="py-1.5">Item</th>
                  <th className="py-1.5 text-right">× Qty</th>
                </tr>
              </thead>
              <tbody>
                {sheet.lines.map((l) => (
                  <tr key={l.name} className="border-b border-ink/5">
                    <td className="py-1.5 font-medium">{l.name}</td>
                    <td className="py-1.5 text-right font-display text-xl font-bold">{l.qty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {!cancelled && sheet.totalOrders > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {sheet.ready ? (
              <div className="flex items-center gap-1.5 rounded-2xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800">
                <CheckCircle2 className="h-5 w-5" /> Batch ready
              </div>
            ) : (
              <Button loading={busy} disabled={!canReady} onClick={() => void markReady()} title={canReady ? '' : 'Sheet unlocks for preparation at cutoff'}>
                <ChefHat className="h-4 w-4" /> Mark batch ready
              </Button>
            )}
            <Button variant="ghost" onClick={() => setPrint(true)}>
              <Printer className="h-4 w-4" /> Print prep sheet
            </Button>
          </div>
        )}
        {overdue && <p className="mt-2 text-sm font-semibold text-red-600">Past the ready-by time. Rider is waiting.</p>}
      </Card>
      {print && <PrintSheet sheet={sheet} restaurantName={restaurantName} onClose={() => setPrint(false)} />}
    </motion.div>
  );
}

export default function RestaurantPage() {
  const { config, clock } = useApp();
  const [saved, setSaved] = useLocalStorage('mb_restaurant', 'r1');
  const restaurantId = saved && config?.restaurants.some((r) => r.id === saved) ? saved : (config?.restaurants[0]?.id ?? 'r1');
  const prep = usePoll<RestaurantPrepDTO>(config ? `/restaurant/${restaurantId}/prep` : null);
  const data = prep.data;

  const active = data?.sheets.filter((s) => s.totalOrders > 0 || s.status === 'failed') ?? [];
  const quiet = data?.sheets.filter((s) => !active.includes(s)) ?? [];

  return (
    <main className="mx-auto max-w-[1280px] space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink text-white"><ChefHat className="h-5 w-5" /></div>
          <div>
            <h1 className="font-display text-3xl font-bold leading-tight">Restaurant prep sheets</h1>
            <p className="text-sm text-ink-3">Sheets open as orders come in and lock at cutoff. Prepare, then mark the batch ready for the rider.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="rest" className="text-sm font-semibold text-ink-2">
            Restaurant
          </label>
          <select id="rest" value={restaurantId} onChange={(e) => setSaved(e.target.value)} className="tap rounded-2xl border border-ink/15 bg-white px-4 text-[15px] font-semibold shadow-card">
            {config?.restaurants.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <Chip tone="dark">{clock?.label ?? '…'}</Chip>
        </div>
      </div>

      {!data ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-72 rounded-3xl" />
          <Skeleton className="h-72 rounded-3xl" />
        </div>
      ) : active.length === 0 ? (
        <Empty icon={<ClipboardList />} title="No prep sheets with orders yet" hint="At 5:00 PM demo time slots open. Orders appear here live, and each sheet locks at its cutoff." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence>
            {active.map((s) => (
              <SheetCard key={s.slotId} sheet={s} restaurantId={restaurantId} restaurantName={data.restaurant.name} minute={data.clock.minute} />
            ))}
          </AnimatePresence>
        </div>
      )}

      {data && quiet.length > 0 && (
        <Card className="!p-4">
          <div className="mb-2 text-sm font-semibold text-ink-2">Other upcoming slots · no orders for {data.restaurant.name} yet</div>
          <div className="flex flex-wrap gap-2">
            {quiet.map((s) => (
              <span key={s.slotId} className="rounded-full bg-stone-100 px-3 py-1.5 text-xs font-semibold text-ink-2">
                {s.hostelName} · {s.slotLabel} · {fmtMinute(s.slotMin)} · cutoff {fmtMinute(s.cutoffMin)}
              </span>
            ))}
          </div>
        </Card>
      )}
    </main>
  );
}
