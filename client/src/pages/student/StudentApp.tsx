import { AnimatePresence, motion } from 'framer-motion';
import { BellRing, History as HistoryIcon, Home, Truck, UtensilsCrossed, X } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import type { NotificationDTO, OrderDTO, SlotDTO, Student } from '@shared/types';
import { Button, LogoMark, Modal, cx, Skeleton } from '../../components/ui';
import { api, bump, errMsg } from '../../lib/api';
import { useApp } from '../../lib/app';
import { fmtMinute, inr } from '../../lib/format';
import { usePoll } from '../../lib/hooks';
import { NORMAL_DELIVERY_FEE } from '@shared/constants';
import Combos from './Combos';
import HistoryPage from './History';
import Home_ from './Home';
import Onboarding from './Onboarding';
import Pulse from './Pulse';
import Track from './Track';
import { StudentContext } from './ctx';

function PhoneFrame({ children, clockMin, embed }: { children: ReactNode; clockMin: number | null; embed: boolean }) {
  return (
    <div className="flex justify-center sm:px-4 sm:py-5">
      <div
        className={cx(
          'relative w-full bg-ink sm:h-[min(840px,calc(100dvh-104px))] sm:w-[398px] sm:rounded-[34px] sm:p-[8px] sm:shadow-phone',
          embed ? 'h-[100dvh]' : 'h-[calc(100dvh-160px)]',
        )}
      >
        <div className="relative flex h-full w-full flex-col overflow-hidden bg-cream sm:rounded-[27px]">
          <div className="flex shrink-0 items-center justify-between px-6 pb-1 pt-3 text-[12px] font-semibold text-ink">
            <span>{clockMin !== null ? fmtMinute(clockMin) : ''}</span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-3">Demo time</span>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

function PushBanner({ n, onOpen, onClose }: { n: NotificationDTO; onOpen: () => void; onClose: () => void }) {
  return (
    <motion.div
      initial={{ y: -24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: -24, opacity: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className="absolute inset-x-3 top-9 z-[70] rounded-3xl bg-white p-3.5 shadow-xl ring-1 ring-ink/10"
      role="alert"
    >
      <div className="flex items-start gap-3">
        <LogoMark size={32} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-ink-3">
            <BellRing className="h-3 w-3" /> MessBunk · {fmtMinute(n.createdMin)}
            <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[9px] normal-case">{n.aiMode === 'groq' ? 'AI-written' : 'AI mock'}</span>
          </div>
          <p className="mt-0.5 text-[15px] font-semibold leading-snug">{n.text}</p>
          <div className="mt-2.5 flex gap-2">
            <Button size="sm" onClick={onOpen}>
              Order now
            </Button>
            <Button size="sm" variant="ghost" onClick={onClose}>
              Later
            </Button>
          </div>
        </div>
        <button onClick={onClose} aria-label="Dismiss" className="rounded-full p-1 text-ink-3 hover:bg-black/5">
          <X className="h-4 w-4" />
        </button>
      </div>
    </motion.div>
  );
}

const TABS = [
  { to: '/student', label: 'Tonight', icon: Home, end: true },
  { to: '/student/order', label: 'Combos', icon: UtensilsCrossed, end: false },
  { to: '/student/track', label: 'Track', icon: Truck, end: false },
  { to: '/student/history', label: 'History', icon: HistoryIcon, end: false },
];

export default function StudentApp() {
  const { studentId, setStudentId, onboardedId, clock, config, toast, embed } = useApp();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const stu = usePoll<{ student: Student }>(studentId ? `/students/${studentId}` : null);
  const student = stu.data?.student ?? null;
  const slotsQ = usePoll<{ slots: SlotDTO[] }>(student?.hostelId ? `/slots?studentId=${student.id}` : null);
  const ordersQ = usePoll<{ orders: OrderDTO[] }>(student ? `/orders?studentId=${student.id}` : null);
  const notesQ = usePoll<{ notifications: NotificationDTO[] }>(student?.hostelId ? `/notifications?studentId=${student.id}` : null);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [deciding, setDeciding] = useState(false);

  useEffect(() => {
    if (stu.error?.status === 404) setStudentId(null);
  }, [stu.error, setStudentId]);

  const needsOnboarding = !studentId || onboardedId !== studentId || (student !== null && !student.hostelId);
  const orders = ordersQ.data?.orders ?? [];
  const pendingDecision = orders.find((o) => o.status === 'awaiting_decision');
  // Only nudge while the slot is still open, and never on top of the cutoff decision modal.
  const banner = pendingDecision
    ? undefined
    : notesQ.data?.notifications.find(
        (n) => !n.read && !dismissed.includes(n.id) && slotsQ.data?.slots.find((sl) => sl.id === n.slotId)?.status === 'open',
      );

  const ctxValue = useMemo(
    () =>
      student && student.hostelId
        ? {
            student,
            hostel: config?.hostels.find((h) => h.id === student.hostelId),
            isScholar: student.hostelId === 'ab',
            slots: slotsQ.data?.slots ?? [],
            orders,
            loadingSlots: slotsQ.loading,
          }
        : null,
    [student, config, slotsQ.data, slotsQ.loading, orders],
  );

  const closeBanner = async (n: NotificationDTO): Promise<void> => {
    setDismissed((d) => [...d, n.id]);
    if (student) {
      try {
        await api.post(`/notifications/${n.id}/read`, { studentId: student.id });
        bump();
      } catch {
        /* non-critical */
      }
    }
  };

  const decide = async (action: 'normal' | 'cancel'): Promise<void> => {
    if (!pendingDecision || !student) return;
    setDeciding(true);
    try {
      await api.post(`/orders/${pendingDecision.id}/decision`, { studentId: student.id, action });
      toast(action === 'normal' ? 'Switched to normal delivery' : 'Order cancelled · full refund on the way', 'success');
      bump();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setDeciding(false);
    }
  };

  const activeOrder = orders.some((o) => ['placed', 'confirmed'].includes(o.status) && o.day === clock?.day);

  return (
    <PhoneFrame clockMin={clock?.minute ?? null} embed={embed}>
      {needsOnboarding ? (
        <Onboarding />
      ) : !ctxValue ? (
        <div className="space-y-3 p-5">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : (
        <StudentContext.Provider value={ctxValue}>
          <div className="relative min-h-0 flex-1">
            <div className="scroll-hide h-full overflow-y-auto pb-4">
              <Routes>
                <Route index element={<Home_ />} />
                <Route path="pulse" element={<Pulse />} />
                <Route path="order" element={<Combos />} />
                <Route path="track" element={<Track />} />
                <Route path="history" element={<HistoryPage />} />
              </Routes>
            </div>
            <AnimatePresence>
              {banner && (
                <PushBanner
                  key={banner.id}
                  n={banner}
                  onClose={() => void closeBanner(banner)}
                  onOpen={() => {
                    void closeBanner(banner);
                    navigate(`/student/order?slot=${encodeURIComponent(banner.slotId)}`);
                  }}
                />
              )}
            </AnimatePresence>
            <Modal open={!!pendingDecision} dismissible={false} title="Not enough orders for a MessBunk batch">
              {pendingDecision && (
                <div className="space-y-3">
                  <p className="text-[15px] text-ink-2">
                    Only <b>{pendingDecision.slotOrderCount}</b> of the <b>10</b> needed joined the {pendingDecision.slotLabel.toLowerCase()} slot. Your batch can&apos;t run, but you
                    can still eat tonight.
                  </p>
                  <div className="rounded-2xl bg-cream p-3 text-sm">
                    {pendingDecision.items.map((i) => (
                      <div key={i.comboId} className="flex justify-between">
                        <span>
                          {i.qty}× {i.name}
                        </span>
                        <span className="font-semibold">{inr(i.price * i.qty)}</span>
                      </div>
                    ))}
                  </div>
                  <Button block loading={deciding} onClick={() => void decide('normal')}>
                    Switch to normal delivery ({inr(NORMAL_DELIVERY_FEE)} fee)
                  </Button>
                  <Button block variant="ghost" disabled={deciding} onClick={() => void decide('cancel')}>
                    Cancel for free · {inr(pendingDecision.subtotal + pendingDecision.feePaid)} refunded
                  </Button>
                </div>
              )}
            </Modal>
          </div>
          <nav className="grid shrink-0 grid-cols-4 border-t border-ink/10 bg-white px-1 pb-2 pt-1.5" aria-label="Student navigation">
            {TABS.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.end}
                className={({ isActive }) =>
                  cx('relative flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold', isActive || (t.to === '/student' && pathname === '/student/pulse') ? 'text-brand' : 'text-ink-3')
                }
              >
                <t.icon className="h-[22px] w-[22px]" />
                {t.label}
                {t.to === '/student/track' && activeOrder && <span className="absolute right-[28%] top-1 h-2 w-2 rounded-full bg-brand ring-2 ring-white" />}
              </NavLink>
            ))}
          </nav>
        </StudentContext.Provider>
      )}
    </PhoneFrame>
  );
}
