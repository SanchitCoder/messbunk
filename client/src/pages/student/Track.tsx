import { motion } from 'framer-motion';
import { Check, CircleDot, Receipt, ReceiptText, Truck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { NORMAL_DELIVERY_FEE } from '@shared/constants';
import type { OrderDTO, SlotDTO } from '@shared/types';
import { Button, Card, Chip, Empty, ProgressBar, cx } from '../../components/ui';
import { api, bump, errMsg } from '../../lib/api';
import { useApp } from '../../lib/app';
import { fmtDuration, fmtMinute, inr } from '../../lib/format';
import { useStudent } from './ctx';

function Timeline({ order }: { order: OrderDTO }) {
  return (
    <ol className="relative space-y-0">
      {order.timeline.map((s, i) => {
        const last = i === order.timeline.length - 1;
        return (
          <li key={s.key} className="relative flex gap-3 pb-5 last:pb-0">
            {!last && <span className={cx('absolute left-[13px] top-7 h-[calc(100%-18px)] w-0.5', s.state === 'done' ? 'bg-emerald-400' : 'bg-stone-200')} />}
            <motion.div
              className={cx('z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full', s.state === 'done' ? 'bg-emerald-600 text-white' : s.state === 'active' ? 'bg-brand text-white' : 'bg-stone-200 text-stone-400')}
            >
              {s.state === 'done' ? <Check className="h-4 w-4" strokeWidth={3} /> : <CircleDot className="h-4 w-4" />}
            </motion.div>
            <div className="flex-1">
              <div className={cx('font-semibold leading-tight', s.state === 'pending' && 'text-ink-3')}>{s.label}</div>
              <div className="text-xs text-ink-3">{s.at !== null ? fmtMinute(s.at) : s.state === 'active' ? 'In progress…' : '—'}</div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function Track() {
  const { clock, toast } = useApp();
  const { student, orders, slots } = useStudent();
  const navigate = useNavigate();
  const mine = useMemo(() => orders.filter((o) => o.day === clock?.day && o.status !== 'cancelled'), [orders, clock?.day]);
  const [selected, setSelected] = useState<string | null>(null);
  const order = mine.find((o) => o.id === selected) ?? mine[0];
  const slot: SlotDTO | undefined = order ? slots.find((s) => s.id === order.slotId) : undefined;
  const [cancelling, setCancelling] = useState(false);

  const cancel = async (): Promise<void> => {
    if (!order) return;
    setCancelling(true);
    try {
      await api.del(`/orders/${order.id}?studentId=${student.id}`);
      toast('Order cancelled · full refund on the way');
      bump();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setCancelling(false);
    }
  };

  if (!order) {
    const last = orders.find((o) => o.status === 'cancelled' && o.day === clock?.day);
    return (
      <div className="space-y-4 px-4 pt-2">
        <h1 className="font-display text-2xl font-bold">Track order</h1>
        <Empty
          icon={last ? <ReceiptText /> : <Truck />}
          title={last ? 'Your order was cancelled' : 'No active order'}
          hint={last ? 'Refunded in full. You can still order in another open slot.' : 'Join tonight’s batch and your food shows up here, step by step.'}
          action={<Button onClick={() => navigate('/student/order')}>Browse combos</Button>}
        />
      </div>
    );
  }

  const minsLeft = clock ? order.cutoffMin - clock.minute : 0;
  const confirmed = order.status === 'confirmed' || order.status === 'collected';
  const paid = order.subtotal + (order.finalFee ?? order.feePaid) ;

  return (
    <div className="space-y-4 px-4 pb-6 pt-2">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold">Track order</h1>
        {mine.length > 1 && (
          <div className="flex gap-1.5">
            {mine.map((o) => (
              <button key={o.id} onClick={() => setSelected(o.id)} className={cx('rounded-full px-3 py-1 text-xs font-semibold', o.id === order.id ? 'bg-ink text-white' : 'bg-white shadow-card')}>
                {o.slotLabel}
              </button>
            ))}
          </div>
        )}
      </div>

      {order.status === 'collected' ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          <Card className="text-center">
            <motion.div initial={{ scale: 0.8 }} animate={{ scale: 1 }} transition={{ duration: 0.3, ease: 'easeOut' }} className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white">
              <Check className="h-8 w-8" strokeWidth={3} />
            </motion.div>
            <div className="font-display text-2xl font-bold">Order collected</div>
            <div className="mt-1 text-sm text-ink-2">Picked up{order.collectedMin !== null ? ` at ${fmtMinute(order.collectedMin)}` : ''} from {order.point}.</div>
            {order.savedVsNormal !== null && order.savedVsNormal > 0 && (
              <div className="mt-3 inline-block rounded-md bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-800">You saved {inr(order.savedVsNormal)} vs normal delivery</div>
            )}
          </Card>
        </motion.div>
      ) : order.pickupCode ? (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <Card className="overflow-hidden !p-0">
            <div className="bg-ink p-4 text-center text-white">
              <div className="text-xs font-semibold uppercase tracking-wider text-white/70">Arrived at MessBunk Point</div>
              <div className="font-display text-xl font-semibold">{order.point}</div>
            </div>
            <div className="p-4 text-center">
              <div className="text-sm font-semibold text-ink-2">Show this code to the rider</div>
              <div className="my-3 flex justify-center gap-2.5" aria-label={`Pickup code ${order.pickupCode}`}>
                {order.pickupCode.split('').map((d, i) => (
                  <motion.div key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.05, duration: 0.2 }} className="flex h-[68px] w-[54px] items-center justify-center rounded-xl bg-ink font-display text-4xl font-bold text-white">
                    {d}
                  </motion.div>
                ))}
              </div>
              <Chip tone="green">Your rider is waiting at the gate</Chip>
            </div>
          </Card>
        </motion.div>
      ) : order.status === 'placed' ? (
        <Card className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="font-display text-xl font-bold">Order placed</div>
            <Chip tone="brand">{slot?.status === 'open' ? `${fmtDuration(minsLeft)} to cutoff` : 'Waiting'}</Chip>
          </div>
          <p className="text-sm text-ink-2">
            We confirm the batch at <b>{fmtMinute(order.cutoffMin)}</b> if at least 10 hostel-mates join. Delivery to <b>{order.point}</b> at <b>{fmtMinute(order.slotMin)}</b>.
          </p>
          <ProgressBar value={order.slotOrderCount} max={30} ticks={[10, 20]} />
          <div className="flex justify-between text-sm">
            <span className="font-semibold">{order.slotOrderCount} joined</span>
            <span>
              Fee now <b>{order.currentFee === 0 ? 'FREE' : inr(order.currentFee)}</b>
            </span>
          </div>
          <p className="text-xs text-ink-3">Fee drops as more join. You&apos;ll be charged the final fee at cutoff.</p>
        </Card>
      ) : order.status === 'confirmed' && order.slotStatus !== 'arrived' ? (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <Card className="!bg-emerald-50">
            <div className="flex items-center gap-2 font-display text-xl font-bold text-emerald-900">
              <Check className="h-6 w-6 rounded-full bg-emerald-600 p-1 text-white" strokeWidth={3.5} /> Batch confirmed
            </div>
            <p className="mt-1 text-sm text-emerald-900/80">
              {order.slotOrderCount} orders in your batch · final delivery fee <b>{order.finalFee === 0 ? 'FREE' : inr(order.finalFee ?? 0)}</b>
              {order.refund > 0 && <> · <b>{inr(order.refund)} refunded</b></>}.
            </p>
          </Card>
        </motion.div>
      ) : order.status === 'awaiting_decision' ? (
        <Card className="!bg-red-50 text-sm font-medium text-red-800">Not enough orders for a batch. Choose normal delivery or cancel for free.</Card>
      ) : order.status === 'normal_delivery' ? (
        <Card className="space-y-1">
          <div className="font-display text-xl font-bold">On normal delivery</div>
          <p className="text-sm text-ink-2">Your batch didn&apos;t fill, so a rider brings your order directly. Delivery fee {inr(order.finalFee ?? NORMAL_DELIVERY_FEE)}.</p>
        </Card>
      ) : null}

      {confirmed && (
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <div className="font-semibold">Delivery status</div>
            <Chip tone="neutral">
              {order.slotLabel} · {fmtMinute(order.slotMin)}
            </Chip>
          </div>
          <Timeline order={order} />
        </Card>
      )}

      <Card>
        <div className="mb-2 flex items-center gap-2 font-semibold">
          <Receipt className="h-4 w-4 text-brand" /> Order summary
        </div>
        <div className="space-y-1 text-[15px]">
          {order.items.map((i) => (
            <div key={i.comboId} className="flex justify-between gap-3">
              <span>
                {i.qty}× {i.name} <span className="text-xs text-ink-3">· {i.restaurant}</span>
              </span>
              <span className="font-semibold">{inr(i.price * i.qty)}</span>
            </div>
          ))}
          <div className="flex justify-between border-t border-dashed border-ink/20 pt-1.5">
            <span>Delivery fee {order.finalFee === null ? '(so far)' : '(final)'}</span>
            <span className="font-semibold">{(order.finalFee ?? order.feePaid) === 0 ? 'FREE' : inr(order.finalFee ?? order.feePaid)}</span>
          </div>
          <div className="flex justify-between font-display text-lg font-bold">
            <span>{confirmed ? 'Total paid' : 'Paid now'}</span>
            <span>{inr(confirmed ? paid : order.subtotal + order.feePaid)}</span>
          </div>
        </div>
        {order.status === 'placed' && (
          <Button block variant="ghost" className="mt-3" loading={cancelling} onClick={() => void cancel()}>
            Cancel for free
          </Button>
        )}
      </Card>
    </div>
  );
}
