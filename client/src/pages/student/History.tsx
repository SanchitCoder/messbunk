import { PiggyBank, ReceiptText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Chip, Empty, SimChip } from '../../components/ui';
import { fmtMinute, inr } from '../../lib/format';
import { useStudent } from './ctx';

const STATUS_CHIP: Record<string, { label: string; tone: 'green' | 'red' | 'neutral' | 'brand' }> = {
  collected: { label: 'Collected', tone: 'green' },
  confirmed: { label: 'In progress', tone: 'brand' },
  placed: { label: 'Placed', tone: 'brand' },
  awaiting_decision: { label: 'Needs decision', tone: 'red' },
  normal_delivery: { label: 'Normal delivery', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export default function HistoryPage() {
  const { orders } = useStudent();
  const navigate = useNavigate();
  const saved = orders.reduce((s, o) => s + (o.savedVsNormal ?? 0), 0);
  const real = orders.filter((o) => o.status !== 'cancelled');

  return (
    <div className="space-y-4 px-4 pb-6 pt-2">
      <h1 className="font-display text-2xl font-bold">Past orders</h1>
      <Card className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
          <PiggyBank className="h-6 w-6" />
        </div>
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-ink-3">Saved vs normal delivery</div>
          <div className="font-display text-3xl font-bold leading-none">{inr(saved)}</div>
          <div className="mt-0.5 text-xs text-ink-3">Across {real.filter((o) => o.savedVsNormal !== null).length} batched orders</div>
        </div>
      </Card>

      {orders.length === 0 ? (
        <Empty icon={<ReceiptText />} title="No orders yet" hint="Your first MessBunk order will show up here with what you saved." action={<Button onClick={() => navigate('/student/order')}>Order now</Button>} />
      ) : (
        <div className="space-y-3">
          {orders.map((o) => {
            const chip = STATUS_CHIP[o.status] ?? STATUS_CHIP.placed;
            return (
              <Card key={o.id} className="!p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold">
                      {o.slotLabel} · {fmtMinute(o.slotMin)}
                    </div>
                    <div className="text-xs text-ink-3">{o.date}</div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Chip tone={chip.tone}>{chip.label}</Chip>
                    {o.simulated && <SimChip />}
                  </div>
                </div>
                <div className="mt-2 text-sm text-ink-2">{o.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}</div>
                <div className="mt-2 flex items-end justify-between">
                  <div className="text-sm">
                    Paid <b>{inr(o.status === 'cancelled' ? 0 : o.subtotal + (o.finalFee ?? o.feePaid))}</b>
                    {o.finalFee !== null && o.status !== 'cancelled' && <span className="text-ink-3"> · fee {o.finalFee === 0 ? 'FREE' : inr(o.finalFee)}</span>}
                  </div>
                  {o.savedVsNormal !== null && o.savedVsNormal > 0 && <Chip tone="green">Saved {inr(o.savedVsNormal)}</Chip>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
