import { AnimatePresence, motion } from 'framer-motion';
import { Check, Clock, Minus, Plus, ShoppingBag } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { Combo, OrderDTO } from '@shared/types';
import { Button, Card, Chip, Empty, FoodArt, Modal, ProgressBar, cx } from '../../components/ui';
import { api, bump, errMsg } from '../../lib/api';
import { useApp } from '../../lib/app';
import { fmtDuration, fmtMinute, inr } from '../../lib/format';
import { feeForCount } from '@shared/constants';
import { useStudent } from './ctx';

type Cart = Record<string, number>;

function SuccessBurst() {
  return (
    <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.25, ease: 'easeOut' }} className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600">
      <Check className="h-9 w-9 text-white" strokeWidth={3} />
    </motion.div>
  );
}

export default function Combos() {
  const { config, clock, toast } = useApp();
  const { student, slots, orders } = useStudent();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [cart, setCart] = useState<Cart>({});
  const [filter, setFilter] = useState<string>('all');
  const [payOpen, setPayOpen] = useState(false);
  const [phase, setPhase] = useState<'review' | 'paying' | 'done'>('review');

  const wantedSlot = params.get('slot');
  const orderable = slots.filter((s) => s.status === 'open');
  const slot = slots.find((s) => s.id === wantedSlot) ?? orderable[0] ?? slots[0];
  const existing: OrderDTO | undefined = slot ? orders.find((o) => o.id === slot.myOrderId && o.status !== 'cancelled') : undefined;

  const restaurants = config?.restaurants ?? [];
  const combos: Combo[] = useMemo(() => restaurants.filter((r) => filter === 'all' || r.id === filter).flatMap((r) => r.combos), [restaurants, filter]);
  const allCombos = useMemo(() => restaurants.flatMap((r) => r.combos), [restaurants]);

  const lines = Object.entries(cart)
    .filter(([, q]) => q > 0)
    .map(([id, qty]) => ({ combo: allCombos.find((c) => c.id === id)!, qty }))
    .filter((l) => l.combo);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const subtotal = lines.reduce((s, l) => s + l.combo.price * l.qty, 0);
  const feeNow = feeForCount((slot?.orderCount ?? 0) + 1);
  const total = subtotal + feeNow;

  const change = (id: string, d: number): void => {
    setCart((c) => {
      const next = Math.max(0, Math.min(5, (c[id] ?? 0) + d));
      const totalQ = Object.values(c).reduce((s, q) => s + q, 0) - (c[id] ?? 0) + next;
      if (totalQ > 5) {
        toast('Max 5 combos per order', 'info');
        return c;
      }
      return { ...c, [id]: next };
    });
  };

  const pay = async (): Promise<void> => {
    if (!slot) return;
    setPhase('paying');
    try {
      await new Promise((r) => setTimeout(r, 1300));
      await api.post('/orders', { studentId: student.id, slotId: slot.id, items: lines.map((l) => ({ comboId: l.combo.id, qty: l.qty })) });
      setPhase('done');
      bump();
      window.setTimeout(() => {
        setPayOpen(false);
        setCart({});
        setPhase('review');
        navigate('/student/track');
      }, 1900);
    } catch (e) {
      toast(errMsg(e), 'error');
      setPhase('review');
    }
  };

  if (!slot) return <div className="p-4"><Empty icon={<Clock className="h-5 w-5" />} title="No slot to order from" hint="Check back when a MessBunk slot is scheduled for you." /></div>;
  const minsLeft = clock ? slot.cutoffMin - clock.minute : 0;

  return (
    <div className="pb-24">
      <div className="space-y-3 px-4 pb-3 pt-2">
        <div>
          <h1 className="font-display text-2xl font-bold leading-tight">Slot combos</h1>
          <div className="text-[13px] font-medium text-ink-2">
            {slot.label} · {fmtMinute(slot.slotMin)} · {slot.point}
          </div>
        </div>
        <Card className="!p-3.5">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold">
              {slot.orderCount} joined · fee now <span className="font-display text-lg font-bold text-brand-dark">{slot.currentFee === 0 ? 'FREE' : inr(slot.currentFee)}</span>
            </div>
            {slot.status === 'open' ? <Chip tone="brand">{fmtDuration(minsLeft)} to cutoff</Chip> : <Chip tone="neutral">{slot.status === 'upcoming' ? `Opens ${fmtMinute(slot.openMin)}` : 'Closed'}</Chip>}
          </div>
          <ProgressBar className="mt-2" value={slot.orderCount} max={30} ticks={[10, 20]} />
          <p className="mt-2 text-xs text-ink-3">Fee drops as more join. You&apos;ll be charged the final fee at cutoff.</p>
        </Card>
        {slots.length > 1 && (
          <div className="flex gap-2">
            {slots.map((s) => (
              <button key={s.id} onClick={() => navigate(`/student/order?slot=${encodeURIComponent(s.id)}`, { replace: true })} className={cx('rounded-full px-3.5 py-1.5 text-sm font-semibold', s.id === slot.id ? 'bg-ink text-white' : 'bg-white shadow-card')}>
                {s.label} · {fmtMinute(s.slotMin)}
              </button>
            ))}
          </div>
        )}
        {existing && (
          <Card className="flex items-center justify-between !bg-emerald-50 !p-3.5">
            <div className="text-sm font-semibold text-emerald-900">You already ordered in this slot.</div>
            <Button size="sm" variant="dark" onClick={() => navigate('/student/track')}>
              Track
            </Button>
          </Card>
        )}
        {slot.status !== 'open' && !existing && <Card className="!bg-stone-100 !p-3.5 text-sm font-medium text-ink-2">{slot.status === 'upcoming' ? `Ordering opens at ${fmtMinute(slot.openMin)} — browse the combos meanwhile.` : 'Ordering is closed for this slot.'}</Card>}
      </div>

      <div className="scroll-hide flex gap-2 overflow-x-auto px-4 pb-3">
        {[{ id: 'all', name: 'All restaurants' }, ...restaurants].map((r) => (
          <button key={r.id} onClick={() => setFilter(r.id)} className={cx('flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold', filter === r.id ? 'bg-brand text-white' : 'bg-white shadow-card')}>
            {r.name}
          </button>
        ))}
      </div>

      <div className="space-y-3 px-4">
        {combos.map((c) => {
          const q = cart[c.id] ?? 0;
          const rest = restaurants.find((r) => r.id === c.restaurantId);
          return (
            <Card key={c.id} className="flex items-center gap-3 !p-3">
              <FoodArt emoji={c.emoji} gradient={c.gradient} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className={cx('inline-block h-3.5 w-3.5 rounded-sm border-2 p-[1.5px]', c.veg ? 'border-emerald-600' : 'border-red-600')}>
                    <span className={cx('block h-full w-full rounded-full', c.veg ? 'bg-emerald-600' : 'bg-red-600')} />
                  </span>
                  <span className="truncate text-[11px] font-semibold text-ink-3">{rest?.name}</span>
                </div>
                <div className="font-semibold leading-snug">{c.name}</div>
                <div className="font-display text-lg font-bold">{inr(c.price)}</div>
              </div>
              {q === 0 ? (
                <button disabled={slot.status !== 'open' || !!existing} onClick={() => change(c.id, 1)} className="rounded-xl border border-brand px-5 py-2 text-sm font-semibold text-brand transition hover:bg-brand-soft disabled:border-stone-300 disabled:text-stone-400 disabled:hover:bg-transparent">
                  ADD
                </button>
              ) : (
                <div className="flex items-center gap-2 rounded-xl bg-brand px-1.5 py-1 text-white">
                  <button onClick={() => change(c.id, -1)} className="rounded-lg p-1.5 hover:bg-white/20" aria-label="Remove one">
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-4 text-center font-bold">{q}</span>
                  <button onClick={() => change(c.id, 1)} className="rounded-lg p-1.5 hover:bg-white/20" aria-label="Add one">
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <AnimatePresence>
        {count > 0 && !payOpen && (
          <motion.div initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }} transition={{ duration: 0.2 }} className="absolute inset-x-3 bottom-3 z-30">
            <button onClick={() => setPayOpen(true)} className="flex w-full items-center justify-between rounded-2xl bg-brand px-4 py-3.5 text-left font-semibold text-white shadow-lg hover:bg-brand-dark">
              <span className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5" />
                {count} item{count > 1 ? 's' : ''} · {inr(subtotal)}
              </span>
              <span>View cart ▸</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <Modal open={payOpen} onClose={() => phase === 'review' && setPayOpen(false)} dismissible={phase === 'review'} title={phase === 'review' ? 'Your MessBunk order' : undefined}>
        {phase === 'review' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              {lines.map((l) => (
                <div key={l.combo.id} className="flex justify-between text-[15px]">
                  <span>
                    {l.qty}× {l.combo.name}
                  </span>
                  <span className="font-semibold">{inr(l.combo.price * l.qty)}</span>
                </div>
              ))}
            </div>
            <div className="space-y-1 border-t border-dashed border-ink/20 pt-2 text-[15px]">
              <div className="flex justify-between">
                <span>Items</span>
                <span className="font-semibold">{inr(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Delivery fee (now)</span>
                <span className="font-semibold">{feeNow === 0 ? 'FREE' : inr(feeNow)}</span>
              </div>
            </div>
            <div className="rounded-2xl bg-brand-soft/70 px-3 py-2.5 text-[13px] font-medium text-brand-dark">
              Fee drops as more join. You&apos;ll be charged the final fee at cutoff — any difference is refunded instantly.
            </div>
            <div className="flex items-center gap-2 rounded-2xl bg-cream px-3 py-2.5 text-sm">
              <span className="rounded bg-ink px-1.5 py-0.5 text-[10px] font-bold text-white">UPI</span>
              <span className="font-semibold">{student.email?.split('@')[0] ?? 'student'}@okmessbunk</span>
              <span className="ml-auto text-xs text-ink-3">mock</span>
            </div>
            <Button block className="!py-4 !text-[17px]" onClick={() => void pay()}>
              Pay {inr(total)}
            </Button>
          </div>
        )}
        {phase === 'paying' && (
          <div className="flex flex-col items-center gap-3 py-8">
            <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.9, ease: 'linear' }} className="h-14 w-14 rounded-full border-4 border-stone-200 border-t-brand" />
            <div className="font-display text-lg font-bold">Processing UPI payment…</div>
            <div className="text-sm text-ink-3">Don&apos;t press back</div>
          </div>
        )}
        {phase === 'done' && (
          <div className="flex flex-col items-center gap-3 py-5 text-center">
            <SuccessBurst />
            <div className="font-display text-2xl font-bold">Payment of {inr(total)} successful</div>
            <div className="text-sm text-ink-2">You&apos;re in the {slot.label.toLowerCase()} batch. We&apos;ll confirm it at {fmtMinute(slot.cutoffMin)}.</div>
          </div>
        )}
      </Modal>
    </div>
  );
}
