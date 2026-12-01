import {
  BATCH_CAPACITY,
  KG_FOOD_PER_PLATE,
  MIN_BATCH_ORDERS,
  NORMAL_DELIVERY_FEE,
  SKIPS_PER_ORDER,
  feeForCount,
  fmtMinute,
} from '../shared/constants.js';
import {
  WEEKDAYS,
  type HostelId,
  type KpiSet,
  type MessSkipRow,
  type OpsMetricsDTO,
  type PredictionRow,
  type PredictionsDTO,
  type ScatterPoint,
  type Slot,
  type SlotKind,
  type Weekday,
  type WeekdayStat,
} from '../shared/types.js';
import { explainDemand, aiConfig } from './ai.js';
import { HOSTELS, hostelById } from './catalog.js';
import { db } from './db.js';
import { activeDinner, batchOrders, clockDTO, clockNow, dateOfDay, prettyDate, scoreFor, slotOrders, slotStatus, weekdayOf } from './logic.js';

export function tripCost(): number {
  const n = Number(process.env.TRIP_COST_INR);
  return Number.isFinite(n) && n > 0 ? n : 40;
}

interface Row {
  live: boolean;
  day: number;
  date: string;
  weekday: Weekday;
  hostelId: HostelId;
  kind: SlotKind;
  dishes: string[];
  score: number | null;
  orders: number;
  batches: number;
  tripsSaved: number;
  fee: number;
  pickupMin: number | null;
}

function liveRow(slot: Slot): Row {
  const collecting = slot.phase === 'collecting';
  const orders = collecting ? batchOrders(slot.id).length : (slot.confirmedCount ?? 0);
  const confirmed = slot.phase === 'confirmed';
  const batches = confirmed ? Math.max(1, Math.ceil(orders / BATCH_CAPACITY)) : 0;
  const collected = slotOrders(slot.id).filter((o) => o.status === 'collected' && o.collectedMin !== null && slot.arrivedMin !== null);
  const pickup = collected.length ? collected.reduce((s, o) => s + ((o.collectedMin ?? 0) - (slot.arrivedMin ?? 0)), 0) / collected.length : null;
  const { score } = slot.kind === 'lunch' ? { score: null } : scoreFor(slot.hostelId, slot.day);
  return {
    live: true,
    day: slot.day,
    date: slot.date,
    weekday: weekdayOf(slot.date),
    hostelId: slot.hostelId,
    kind: slot.kind,
    dishes: slot.kind === 'lunch' ? [] : activeDinner(slot.hostelId, slot.day),
    score,
    orders,
    batches,
    tripsSaved: confirmed ? orders - batches : 0,
    fee: slot.finalFee ?? feeForCount(orders),
    pickupMin: pickup,
  };
}

function historyRows(): Row[] {
  return db.data.history.map((h) => ({
    live: false,
    day: h.dayOffset,
    date: h.date,
    weekday: h.weekday,
    hostelId: h.hostelId,
    kind: h.kind,
    dishes: h.dishes,
    score: h.messScore,
    orders: h.orders,
    batches: h.batched ? h.riders : 0,
    tripsSaved: h.batched ? h.orders - h.riders : 0,
    fee: h.fee,
    pickupMin: h.batched ? h.avgPickupMin : null,
  }));
}

const liveRows = (): Row[] => db.data.slots.map(liveRow);

function kpis(rows: Row[]): KpiSet {
  const orders = rows.reduce((s, r) => s + r.orders, 0);
  const batches = rows.reduce((s, r) => s + r.batches, 0);
  const tripsSaved = rows.reduce((s, r) => s + r.tripsSaved, 0);
  const withOrders = rows.filter((r) => r.orders > 0);
  const fill = withOrders.length ? withOrders.reduce((s, r) => s + Math.min(r.orders, BATCH_CAPACITY) / BATCH_CAPACITY, 0) / withOrders.length : 0;
  const pickups = rows.filter((r) => r.pickupMin !== null).map((r) => r.pickupMin as number);
  return {
    orders,
    batches,
    tripsSaved,
    costSavedInr: tripsSaved * tripCost(),
    avgFillPct: Math.round(fill * 100),
    avgPickupMin: pickups.length ? Math.round((pickups.reduce((s, x) => s + x, 0) / pickups.length) * 10) / 10 : null,
    slots: withOrders.length,
  };
}

// ───────────── regression ─────────────
export interface Ols {
  slope: number;
  intercept: number;
  r2: number;
  n: number;
  sigma: number;
}

export function ols(points: { x: number; y: number }[]): Ols {
  const n = points.length;
  if (n < 3) return { slope: -15, intercept: 70, r2: 0, n, sigma: 4 };
  const mx = points.reduce((s, p) => s + p.x, 0) / n;
  const my = points.reduce((s, p) => s + p.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const p of points) {
    sxx += (p.x - mx) ** 2;
    sxy += (p.x - mx) * (p.y - my);
    syy += (p.y - my) ** 2;
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const intercept = my - slope * mx;
  const sse = points.reduce((s, p) => s + (p.y - (intercept + slope * p.x)) ** 2, 0);
  return { slope, intercept, r2: syy === 0 ? 0 : 1 - sse / syy, n, sigma: Math.sqrt(sse / Math.max(1, n - 2)) };
}

const dinnerRows = (rows: Row[]): Row[] => rows.filter((r) => r.kind === 'dinner' && r.score !== null);

// ───────────── metrics ─────────────
export function opsMetrics(): OpsMetricsDTO {
  const clock = clockDTO();
  const live = liveRows();
  const hist = historyRows();
  const todayRows = live.filter((r) => r.day === clock.day);

  const scatter: ScatterPoint[] = [...dinnerRows(hist), ...dinnerRows(live).filter((r) => r.orders > 0)].map((r) => ({
    hostelId: r.hostelId,
    date: r.date,
    score: r.score as number,
    orders: r.orders,
    dishes: r.dishes,
    live: r.live,
  }));
  const fit = ols(scatter.map((p) => ({ x: p.score, y: p.orders })));

  const weekdayStats = {} as OpsMetricsDTO['weekdayStats'];
  const groups: ('all' | HostelId)[] = ['all', 'bh1', 'bh2', 'gh1'];
  for (const g of groups) {
    const rows = dinnerRows([...hist, ...live.filter((r) => r.orders > 0)]).filter((r) => g === 'all' || r.hostelId === g);
    weekdayStats[g] = WEEKDAYS.map((wd): WeekdayStat => {
      const rs = rows.filter((r) => r.weekday === wd);
      const avg = (f: (r: Row) => number): number => (rs.length ? rs.reduce((s, r) => s + f(r), 0) / rs.length : 0);
      const hostels = g === 'all' ? HOSTELS.filter((h) => h.kind === 'hostel') : [hostelById(g)!];
      return {
        weekday: wd.slice(0, 3).replace(/^./, (c) => c.toUpperCase()),
        avgOrders: Math.round(avg((r) => r.orders) * 10) / 10,
        avgScore: rs.length ? Math.round(avg((r) => r.score ?? 0) * 10) / 10 : null,
        menus: hostels.map((h) => ({ hostelId: h.id, hostelName: h.name, dishes: db.data.schedules[h.id]?.[wd]?.dinner ?? [] })),
      };
    });
  }

  const liveSlots = db.data.slots
    .filter((s) => s.day === clock.day)
    .map((s) => {
      const r = liveRow(s);
      return {
        slotId: s.id,
        hostelName: hostelById(s.hostelId)?.name ?? s.hostelId,
        label: s.label,
        status: slotStatus(s),
        orders: r.orders,
        fee: r.fee,
        score: r.score,
      };
    });

  return {
    clock,
    tripCostInr: tripCost(),
    today: kpis(todayRows),
    history: kpis(hist),
    scatter,
    regression: { slope: fit.slope, intercept: fit.intercept, r2: fit.r2, n: fit.n },
    weekdayStats,
    liveSlots,
  };
}

// ───────────── predictions ─────────────
const explainCache = new Map<string, Promise<{ text: string; source: 'groq' | 'mock' }>>();

function hostelFit(hostelId: HostelId): Ols {
  const rows = dinnerRows([...historyRows(), ...liveRows().filter((r) => r.orders > 0 && r.live)]).filter((r) => r.hostelId === hostelId);
  return ols(rows.map((r) => ({ x: r.score as number, y: r.orders })));
}

function predictedScoreFor(hostelId: HostelId, weekday: Weekday): number {
  const rows = dinnerRows(historyRows()).filter((r) => r.hostelId === hostelId);
  const same = rows.filter((r) => r.weekday === weekday);
  const pool = same.length ? same : rows;
  if (!pool.length) return 3;
  return Math.round((pool.reduce((s, r) => s + (r.score as number), 0) / pool.length) * 10) / 10;
}

const predictOrders = (fit: Ols, score: number): number => Math.max(0, Math.round(fit.intercept + fit.slope * score));

export async function predictions(): Promise<PredictionsDTO> {
  const clock = clockDTO();
  const tomorrowDate = dateOfDay(clock.day + 1);
  const tomorrowWd = weekdayOf(tomorrowDate);
  const hostels = HOSTELS.filter((h) => h.kind === 'hostel');

  const rows: PredictionRow[] = await Promise.all(
    hostels.map(async (h) => {
      const fit = hostelFit(h.id);
      const dishes = db.data.schedules[h.id]?.[tomorrowWd]?.dinner ?? [];
      const score = predictedScoreFor(h.id, tomorrowWd);
      const orders = predictOrders(fit, score);
      const batchLikely = orders >= MIN_BATCH_ORDERS;
      const key = `${clock.day}|${h.id}|${dishes.join(',')}|${score}|${orders}|${aiConfig().mode}`;
      let pending = explainCache.get(key);
      if (!pending) {
        const history = dinnerRows(historyRows())
          .filter((r) => r.hostelId === h.id && r.weekday === tomorrowWd)
          .slice(-4)
          .map((r) => ({ date: r.date, weekday: r.weekday, score: r.score as number, orders: r.orders }));
        pending = explainDemand({ hostel: h.name, messScore: score, dishes, history }).then((res) => ({ text: res.data, source: res.source }));
        explainCache.set(key, pending);
      }
      const ex = await pending;
      return {
        hostelId: h.id,
        hostelName: h.name,
        dishes,
        predictedScore: score,
        predictedOrders: orders,
        rangeLow: Math.max(0, Math.round(orders - fit.sigma)),
        rangeHigh: Math.round(orders + fit.sigma),
        batchLikely,
        expectedFee: batchLikely ? feeForCount(orders) : NORMAL_DELIVERY_FEE,
        ridersNeeded: batchLikely ? Math.ceil(orders / BATCH_CAPACITY) : 0,
        explanation: ex.text,
        aiMode: ex.source,
      };
    }),
  );

  const { day } = clockNow();
  const skips: MessSkipRow[] = hostels.map((h) => {
    const fit = hostelFit(h.id);
    const { score, count } = scoreFor(h.id, day);
    const s = score ?? predictedScoreFor(h.id, weekdayOf(dateOfDay(day)));
    const orders = predictOrders(fit, s);
    const skipsN = Math.round(orders * SKIPS_PER_ORDER);
    return {
      hostelId: h.id,
      hostelName: h.name,
      tonightScore: score,
      ratingsCount: count,
      predictedOrders: orders,
      predictedSkips: skipsN,
      platesToCut: skipsN,
      foodSavedKg: Math.round(skipsN * KG_FOOD_PER_PLATE * 10) / 10,
    };
  });

  return { clock, tomorrowLabel: prettyDate(tomorrowDate), rows, skips };
}

// ───────────── CSV ─────────────
export function slotCsv(): string {
  const header = ['date', 'weekday', 'hostel', 'slot', 'data_source', 'dishes', 'mess_score', 'orders', 'batches_or_riders', 'trips_saved', 'delivery_fee_inr', 'avg_pickup_min'];
  const esc = (v: string | number | null): string => {
    const s = v === null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [...historyRows(), ...liveRows().filter((r) => r.orders > 0)]
    .sort((a, b) => a.date.localeCompare(b.date) || a.hostelId.localeCompare(b.hostelId) || a.kind.localeCompare(b.kind))
    .map((r) => {
      const hist = !r.live;
      const riders = hist ? (db.data.history.find((h) => h.date === r.date && h.hostelId === r.hostelId && h.kind === r.kind)?.riders ?? r.batches) : r.batches;
      return [
        r.date,
        r.weekday,
        hostelById(r.hostelId)?.name ?? r.hostelId,
        r.kind,
        hist ? 'simulated' : 'live-demo',
        r.dishes.join(' + '),
        r.score,
        r.orders,
        riders,
        r.tripsSaved,
        r.fee,
        r.pickupMin === null ? null : Math.round(r.pickupMin * 10) / 10,
      ]
        .map(esc)
        .join(',');
    });
  return [header.join(','), ...rows].join('\n') + '\n';
}

export { fmtMinute };
