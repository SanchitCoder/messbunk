import { BATCH_CAPACITY, INITIAL_CLOCK_MIN, MIN_BATCH_ORDERS, NORMAL_DELIVERY_FEE, feeForCount } from '../shared/constants.js';
import { WEEKDAYS, type DayMenu, type HistoryRow, type HostelId, type Order, type WeekMenu, type Weekday } from '../shared/types.js';
import { ALL_COMBOS, HOSTELS } from './catalog.js';
import { SEED_VERSION, db, emptyData, resetData, save } from './db.js';
import { HOSTEL_SCORE_BIAS, menuScore } from './dishes.js';
import { addDays, ensureBots, ensureSlots, seedBotRatings, weekdayOf } from './logic.js';

// Deterministic RNG so everyone's "simulated history" looks identical.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DINNERS: Record<'bh1' | 'bh2' | 'gh1', string[][]> = {
  // index 0 is "tonight" on demo day 0; the rest follow the weekday order
  bh2: [
    ['Mix Veg', 'Dal', 'Rice', 'Roti'],
    ['Chole', 'Jeera Rice', 'Roti', 'Salad'],
    ['Paneer Butter Masala', 'Rice', 'Naan', 'Gulab Jamun'],
    ['Karela', 'Dal', 'Rice', 'Roti'],
    ['Veg Biryani', 'Raita', 'Roti', 'Kheer'],
    ['Rajma', 'Rice', 'Roti', 'Curd'],
    ['Kadhi Pakoda', 'Rice', 'Roti', 'Papad'],
  ],
  bh1: [
    ['Egg Curry', 'Rice', 'Roti', 'Salad'],
    ['Aloo Gobhi', 'Dal Tadka', 'Rice', 'Roti'],
    ['Chicken Curry', 'Rice', 'Roti', 'Kheer'],
    ['Lauki', 'Dal', 'Rice', 'Roti'],
    ['Veg Pulao', 'Raita', 'Papad', 'Gulab Jamun'],
    ['Soya Chaap', 'Jeera Rice', 'Roti', 'Salad'],
    ['Pav Bhaji', 'Pulao', 'Papad', 'Ice Cream'],
  ],
  gh1: [
    ['Paneer Bhurji', 'Dal', 'Rice', 'Roti'],
    ['Tinda', 'Dal', 'Rice', 'Roti'],
    ['Veg Fried Rice', 'Manchurian', 'Salad', 'Ice Cream'],
    ['Rajma', 'Rice', 'Roti', 'Curd'],
    ['Aloo Gobhi', 'Dal Tadka', 'Rice', 'Roti'],
    ['Chole', 'Jeera Rice', 'Roti', 'Salad'],
    ['Veg Biryani', 'Raita', 'Roti', 'Kheer'],
  ],
};
const BREAKFASTS: string[][] = [
  ['Poha', 'Tea'],
  ['Aloo Paratha', 'Curd', 'Tea'],
  ['Idli', 'Sambar', 'Chutney'],
  ['Bread Omelette', 'Tea'],
  ['Upma', 'Banana', 'Tea'],
  ['Poori', 'Aloo Sabzi', 'Tea'],
  ['Chole Kulche', 'Lassi'],
];
const LUNCHES: string[][] = [
  ['Rajma', 'Rice', 'Roti', 'Salad'],
  ['Kadhi', 'Rice', 'Roti'],
  ['Dal Fry', 'Mix Veg', 'Rice', 'Roti'],
  ['Aloo Matar', 'Rice', 'Roti', 'Curd'],
  ['Chole', 'Rice', 'Roti'],
  ['Paneer Masala', 'Jeera Rice', 'Roti'],
  ['Veg Pulao', 'Raita', 'Papad'],
];

const SCORE_TODAY: Record<'bh1' | 'bh2' | 'gh1', { target: number; n: number }> = {
  bh2: { target: 2.4, n: 12 },
  bh1: { target: 3.8, n: 10 },
  gh1: { target: 3.4, n: 9 },
};

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export function localIsoDate(d = new Date()): string {
  // Day 0 follows India time so a UTC server (Vercel) doesn't show yesterday's date in the evening.
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export async function seedDatabase(): Promise<void> {
  resetData(emptyData());
  const d = db.data;
  const baseDate = localIsoDate();
  d.meta = { seedVersion: SEED_VERSION, baseDate, clock: { day: 0, minute: INITIAL_CLOCK_MIN }, dataDaysSeeded: [0] };
  const todayIdx = WEEKDAYS.indexOf(weekdayOf(baseDate));
  const rand = mulberry32(20260412);
  const gauss = (): number => Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand());

  // ── weekly menus ──
  const dinnerFor = (h: 'bh1' | 'bh2' | 'gh1', wd: Weekday): string[] =>
    DINNERS[h][(WEEKDAYS.indexOf(wd) - todayIdx + 7) % 7];
  (['bh1', 'bh2', 'gh1'] as const).forEach((h, hi) => {
    const week = {} as WeekMenu;
    WEEKDAYS.forEach((wd, i) => {
      const day: DayMenu = {
        breakfast: BREAKFASTS[(i + hi * 2) % 7],
        lunch: LUNCHES[(i + hi * 3) % 7],
        dinner: dinnerFor(h, wd),
      };
      week[wd] = day;
    });
    d.schedules[h] = week;
  });
  // Academic block has no mess; keep an empty schedule so lookups never crash.
  const emptyWeek = {} as WeekMenu;
  for (const w of WEEKDAYS) emptyWeek[w] = { breakfast: [], lunch: [], dinner: [] };
  d.schedules.ab = emptyWeek;

  // ── students (30 bot accounts per hostel / block + two demo accounts) ──
  for (const h of HOSTELS) ensureBots(h.id, 30);
  d.students.push(
    { id: 'stu-demo', name: 'Demo Student', email: 'demo@kiet.edu', hostelId: 'bh2', verified: true, verifiedVia: 'email', idPhotoName: null, walletInr: 0, bot: false },
    { id: 'stu-scholar', name: 'Demo Scholar', email: 'scholar@kiet.edu', hostelId: 'ab', verified: true, verifiedVia: 'email', idPhotoName: null, walletInr: 0, bot: false },
  );

  // ── 4 weeks of simulated history ──
  const history: HistoryRow[] = [];
  for (let off = -28; off <= -1; off++) {
    const date = addDays(baseDate, off);
    const wd = weekdayOf(date);
    const weekend = wd === 'saturday' || wd === 'sunday';
    for (const h of HOSTELS) {
      if (h.kind === 'hostel') {
        const hid = h.id as 'bh1' | 'bh2' | 'gh1';
        const dishes = dinnerFor(hid, wd);
        const score = Math.round(clamp(menuScore(dishes) + (HOSTEL_SCORE_BIAS[hid] ?? 0) + gauss() * 0.22, 1.2, 4.8) * 10) / 10;
        const ratingsCount = 8 + Math.floor(rand() * 15);
        const base = h.residents * (0.3 - 0.065 * score) * (weekend ? 1.1 : 1);
        const dinnerOrders = Math.max(2, Math.round(base + gauss() * 2));
        const lateOrders = Math.max(1, Math.round(dinnerOrders * 0.5 + gauss() * 1.5));
        for (const [kind, orders] of [['dinner', dinnerOrders], ['late', lateOrders]] as const) {
          const batched = orders >= MIN_BATCH_ORDERS;
          history.push({
            date,
            dayOffset: off,
            weekday: wd,
            hostelId: h.id,
            kind,
            dishes,
            messScore: score,
            ratingsCount,
            orders,
            riders: batched ? Math.ceil(orders / BATCH_CAPACITY) : orders,
            batched,
            fee: batched ? feeForCount(orders) : NORMAL_DELIVERY_FEE,
            avgPickupMin: batched ? Math.round((4 + orders / 12 + gauss() * 0.8) * 10) / 10 : 0,
          });
        }
      } else if (wd !== 'sunday') {
        const eff: Record<string, number> = { monday: -2, tuesday: 1, wednesday: 3, thursday: 2, friday: -1, saturday: -8 };
        const orders = Math.max(4, Math.round(16 + (eff[wd] ?? 0) + gauss() * 2.5));
        const batched = orders >= MIN_BATCH_ORDERS;
        history.push({
          date,
          dayOffset: off,
          weekday: wd,
          hostelId: 'ab',
          kind: 'lunch',
          dishes: [],
          messScore: null,
          ratingsCount: 0,
          orders,
          riders: batched ? Math.ceil(orders / BATCH_CAPACITY) : orders,
          batched,
          fee: batched ? feeForCount(orders) : NORMAL_DELIVERY_FEE,
          avgPickupMin: batched ? Math.round((3.5 + orders / 14 + gauss() * 0.6) * 10) / 10 : 0,
        });
      }
    }
  }
  d.history = history;

  // ── a few past orders for the demo accounts ──
  const pastFor = (studentId: string, hostelId: HostelId, kind: 'dinner' | 'lunch', count: number): void => {
    const rows = history.filter((r) => r.hostelId === hostelId && r.kind === kind && r.batched).reverse().filter((_, i) => i % 3 === 1);
    rows.slice(0, count).forEach((row, i) => {
      const combo = ALL_COMBOS[(i * 5 + 2) % ALL_COMBOS.length];
      const o: Order = {
        id: `past-${studentId}-${i}`,
        slotId: `hist:${row.date}:${hostelId}:${kind}`,
        studentId,
        hostelId,
        day: row.dayOffset,
        date: row.date,
        kind,
        items: [{ comboId: combo.id, qty: 1 }],
        subtotal: combo.price,
        feePaid: 30,
        finalFee: row.fee,
        refund: Math.max(0, 30 - row.fee),
        status: 'collected',
        code: '0000',
        createdMin: 17 * 60 + 20 + i * 7,
        collectedMin: kind === 'dinner' ? 20 * 60 + 36 : 12 * 60 + 56,
        simulated: true,
        txnId: `UPIPAST${i}`,
      };
      d.orders.push(o);
    });
  };
  pastFor('stu-demo', 'bh2', 'dinner', 7);
  pastFor('stu-scholar', 'ab', 'lunch', 4);

  // ── today: slots + hostel-mates' ratings ──
  ensureSlots(0);
  (['bh1', 'bh2', 'gh1'] as const).forEach((h) => seedBotRatings(h, 0, SCORE_TODAY[h].target, SCORE_TODAY[h].n, rand));

  await save();
}
