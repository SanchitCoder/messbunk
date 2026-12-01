import { motion } from 'framer-motion';
import { Camera, ChevronRight, Clock, Flame, LogOut, Users, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { SlotDTO, TodayMenuDTO } from '@shared/types';
import { FEE_TIERS } from '@shared/constants';
import { Button, Card, Chip, ProgressBar, Skeleton, Stars, cx } from '../../components/ui';
import { api, bump, errMsg } from '../../lib/api';
import { useApp } from '../../lib/app';
import { STATUS_LABEL, STATUS_TONE, fmtDuration, fmtMinute, inr } from '../../lib/format';
import { usePoll } from '../../lib/hooks';
import { useStudent } from './ctx';

function ScoreRing({ score, count }: { score: number | null; count: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const pct = score === null ? 0 : score / 5;
  const color = score === null ? '#D6CBC0' : score < 3 ? '#DC2626' : score < 4 ? '#F59E0B' : '#16A34A';
  return (
    <div className="relative h-[92px] w-[92px] shrink-0">
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" stroke="#F1E3D5" strokeWidth="9" />
        <motion.circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={false}
          animate={{ strokeDashoffset: c * (1 - pct) }}
          transition={{ type: 'spring', stiffness: 80, damping: 18 }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="font-display text-2xl font-bold leading-none">{score === null ? '–' : score.toFixed(1)}</div>
        <div className="text-[10px] font-semibold text-ink-3">/ 5 · {count}</div>
      </div>
    </div>
  );
}

function TonightCard() {
  const { student, hostel } = useStudent();
  const { toast } = useApp();
  const menu = usePoll<TodayMenuDTO>(`/menu/today?hostelId=${student.hostelId}&studentId=${student.id}`);
  const [rating, setRating] = useState(false);
  const m = menu.data;

  const rate = async (stars: number): Promise<void> => {
    setRating(true);
    try {
      await api.post('/ratings', { studentId: student.id, hostelId: student.hostelId, stars });
      toast(m?.myRating ? `Vote updated to ${stars}★` : `Thanks! You rated tonight ${stars}★`);
      bump();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setRating(false);
    }
  };

  if (!m) return <Skeleton className="h-60 w-full rounded-3xl" />;
  const pending = m.pendingChanges[0];
  const low = m.score !== null && m.score < 3;

  return (
    <Card className="overflow-hidden !p-0">
      <div className="bg-ink px-4 pb-3 pt-4 text-white">
        <div className="flex items-center justify-between">
          <div className="text-xs font-semibold uppercase tracking-wider text-white/70">Tonight&apos;s mess dinner · {hostel?.name}</div>
          {m.verifiedChange && <Chip tone="green">Verified change</Chip>}
        </div>
        <div className="mt-2 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap gap-1.5">
              {m.activeDishes.map((d) => (
                <span key={d} className="rounded-full bg-white/15 px-3 py-1 text-[15px] font-semibold backdrop-blur">
                  {d}
                </span>
              ))}
            </div>
            {pending && (
              <div className="mt-2.5 rounded-xl bg-white/10 px-3 py-2 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-amber-200">Reported today:</span>
                  <Chip tone="brand">
                    {pending.reports}/{pending.needed} reports
                  </Chip>
                </div>
                <div className="mt-0.5 text-white/90">{pending.dishes.join(', ')}</div>
                <div className="text-[11px] text-white/60">Schedule says: {m.defaultDishes.join(', ')}</div>
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-4 p-4">
        <ScoreRing score={m.score} count={m.ratingsCount} />
        <div className="flex-1">
          <div className="font-display text-lg font-bold leading-tight">{m.score === null ? 'No ratings yet' : low ? 'Mess Score is low tonight' : 'Mess Score'}</div>
          <div className="text-xs text-ink-3">
            Average of {m.ratingsCount} hostel-mate rating{m.ratingsCount === 1 ? '' : 's'}
          </div>
          <Link to="/student/pulse" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-brand-dark">
            <Camera className="h-4 w-4" /> Mess Pulse <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
      <div className="border-t border-dashed border-ink/15 px-4 pb-4 pt-3">
        <div className="mb-1.5 flex items-center justify-between">
          <div className="font-semibold">Rate tonight&apos;s mess</div>
          {m.myRating && <Chip tone="green">You: {m.myRating}★</Chip>}
        </div>
        <Stars value={m.myRating} onChange={(n) => void rate(n)} disabled={rating || !m.ratingOpen} />
        <div className="mt-1 text-xs text-ink-3">
          {m.ratingOpen ? `One vote per meal · editable until ${fmtMinute(m.ratingCutoffMin)}` : `Rating closed at ${fmtMinute(m.ratingCutoffMin)}`}
        </div>
      </div>
    </Card>
  );
}

function SlotCard({ slot, primary }: { slot: SlotDTO; primary: boolean }) {
  const { clock, toast } = useApp();
  const { student, orders, isScholar } = useStudent();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const mine = orders.find((o) => o.id === slot.myOrderId);
  const open = slot.status === 'open';
  const minsLeft = clock ? slot.cutoffMin - clock.minute : 0;
  const tierMax = FEE_TIERS[FEE_TIERS.length - 1].min;

  const simulate = async (): Promise<void> => {
    setBusy(true);
    try {
      const r = await api.post<{ added: number; total: number }>('/demo/simulate-orders', { hostelId: student.hostelId, count: 20, slotId: slot.id });
      toast(`${r.added} hostel-mates joined · ${r.total} orders in this slot`);
      bump();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  let cta: React.ReactNode = null;
  if (slot.status === 'upcoming') cta = <Button block disabled>Opens at {fmtMinute(slot.openMin)}</Button>;
  else if (open && !mine) cta = <Button block onClick={() => navigate(`/student/order?slot=${encodeURIComponent(slot.id)}`)}>Order a combo</Button>;
  else if (mine && mine.status !== 'cancelled') cta = <Button block variant="dark" onClick={() => navigate('/student/track')}>Track my order</Button>;
  else if (slot.status === 'failed') cta = <p className="text-center text-sm font-medium text-red-700">Not enough orders — batch cancelled</p>;
  else if (slot.status === 'empty') cta = <p className="text-center text-sm text-ink-3">No orders were placed</p>;
  else cta = <p className="text-center text-sm font-medium text-ink-2">Batch confirmed · ordering closed</p>;

  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-display text-xl font-bold leading-tight">
            {slot.label} · {fmtMinute(slot.slotMin)}
          </div>
          <div className="mt-0.5 text-[13px] text-ink-3">{slot.point}</div>
        </div>
        <Chip tone={STATUS_TONE[slot.status]}>{STATUS_LABEL[slot.status]}</Chip>
      </div>

      <div className="mt-3 flex items-center gap-1.5 text-sm font-medium text-ink-2">
        <Clock className="h-4 w-4 text-brand" />
        {open ? (
          <span>
            Cutoff {fmtMinute(slot.cutoffMin)} · <b className={cx(minsLeft <= 30 && 'text-red-600')}>{fmtDuration(minsLeft)} left</b>
          </span>
        ) : (
          <span>
            {slot.status === 'upcoming' ? `Opens ${fmtMinute(slot.openMin)} · ` : ''}Cutoff {fmtMinute(slot.cutoffMin)}
          </span>
        )}
      </div>

      <div className="mt-3">
        <div className="mb-1.5 flex items-end justify-between">
          <div className="flex items-center gap-1.5 text-sm font-semibold">
            <Users className="h-4 w-4 text-brand" />
            {slot.orderCount} joined
          </div>
          <div className="text-right">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-3">{slot.finalFee !== null ? 'Final delivery fee' : 'Delivery fee now'}</div>
            <motion.div key={slot.currentFee} initial={{ opacity: 0.3 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }} className="font-display text-2xl font-bold leading-none">
              {slot.currentFee === 0 ? 'FREE' : inr(slot.currentFee)}
            </motion.div>
          </div>
        </div>
        <ProgressBar value={slot.orderCount} max={tierMax} ticks={FEE_TIERS.slice(1).map((t) => t.min)} />
        <div className="mt-1 flex justify-between text-[10px] font-semibold text-ink-3">
          <span>0</span>
          <span>10 · batch</span>
          <span>20</span>
          <span>30+</span>
        </div>
        <div className="mt-1.5 text-[13px] text-ink-2">
          {slot.orderCount < slot.minBatch && slot.status === 'open' ? (
            <>
              <b>{slot.minBatch - slot.orderCount} more</b> needed to confirm the batch.
            </>
          ) : slot.nextTier ? (
            <>
              <b>{slot.nextTier.need} more</b> → fee drops to <b>{slot.nextTier.fee === 0 ? 'FREE' : inr(slot.nextTier.fee)}</b>.
            </>
          ) : slot.status === 'open' ? (
            <b>Lowest fee tier unlocked</b>
          ) : null}
        </div>
      </div>

      <div className="mt-3.5">{cta}</div>

      {open && !isScholar && (
        <button
          onClick={() => void simulate()}
          disabled={busy}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-ink/25 py-2 text-xs font-semibold text-ink-3 transition hover:border-brand hover:text-brand-dark disabled:opacity-50"
        >
          <Flame className="h-3.5 w-3.5" /> Demo: simulate 20 hostel-mates ordering
        </button>
      )}
      {open && isScholar && (
        <button
          onClick={() => void simulate()}
          disabled={busy}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-ink/25 py-2 text-xs font-semibold text-ink-3 transition hover:border-brand hover:text-brand-dark disabled:opacity-50"
        >
          <Flame className="h-3.5 w-3.5" /> Demo: simulate 20 classmates ordering
        </button>
      )}
    </Card>
  );
}

export default function Home() {
  const { student, hostel, isScholar, slots, loadingSlots } = useStudent();
  const { setStudentId, setOnboardedId, clock } = useApp();

  return (
    <div className="space-y-4 px-4 pb-6 pt-2">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-sm font-medium text-ink-3">{clock?.label.split('·')[0]}</div>
          <h1 className="font-display text-2xl font-bold leading-tight">{isScholar ? 'Lunch break' : 'Tonight'}</h1>
          <div className="text-[13px] font-medium text-ink-2">
            {student.name} · {hostel?.name}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm font-semibold shadow-card" title="Swiggy Money (mock)">
            <Wallet className="h-4 w-4 text-brand" /> {inr(student.walletInr)}
          </div>
          <button
            className="flex items-center gap-1 text-[11px] font-semibold text-ink-3 hover:text-ink"
            onClick={() => {
              setStudentId(null);
              setOnboardedId(null);
            }}
          >
            <LogOut className="h-3 w-3" /> Sign out
          </button>
        </div>
      </div>

      {!isScholar && <TonightCard />}

      {isScholar && (
        <Card>
          <div className="font-display text-lg font-bold">Skip the canteen queue</div>
          <p className="mt-1 text-sm text-ink-2">Order before 11:00 AM and pick up your lunch at the Academic Block Gate at 12:50 PM. One batched rider, lower fee.</p>
        </Card>
      )}

      {loadingSlots && slots.length === 0 ? (
        <Skeleton className="h-56 w-full rounded-3xl" />
      ) : slots.length === 0 ? (
        <Card className="text-center text-sm text-ink-3">No MessBunk slots today.</Card>
      ) : (
        slots.map((s, i) => <SlotCard key={s.id} slot={s} primary={i === 0} />)
      )}

      {!isScholar && (
        <Link to="/student/pulse" className="block">
          <Card className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-dark">
              <Camera className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <div className="font-semibold">Mess Pulse</div>
              <div className="text-[13px] text-ink-2">Upload the menu chart or report today&apos;s change · earn ₹10</div>
            </div>
            <ChevronRight className="h-5 w-5 text-ink-3" />
          </Card>
        </Link>
      )}
    </div>
  );
}
