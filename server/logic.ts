import {
  BATCH_CAPACITY,
  DAY_START_MIN,
  MIN_BATCH_ORDERS,
  NORMAL_DELIVERY_FEE,
  NUDGE_SCORE_THRESHOLD,
  PREP_LEAD_MIN,
  REPORTS_TO_VERIFY,
  REWARD_FIRST_UPLOAD_INR,
  feeForCount,
  fmtMinute,
  nextTier,
} from '../shared/constants.js';
import {
  WEEKDAYS,
  type ClockDTO,
  type HostelId,
  type MenuChange,
  type MenuChangeDTO,
  type NotificationDTO,
  type Order,
  type OrderDTO,
  type OrderItem,
  type Slot,
  type SlotDTO,
  type SlotKind,
  type SlotStatus,
  type Student,
  type TimelineStage,
  type TodayMenuDTO,
  type Weekday,
} from '../shared/types.js';
import { ALL_COMBOS, HOSTELS, comboById, hostelById, restaurantById } from './catalog.js';
import { IS_SERVERLESS, db, save, uid } from './db.js';
import { HOSTEL_SCORE_BIAS, menuScore } from './dishes.js';
import { HttpError } from './http.js';
import { generateSlotNudge, aiConfig } from './ai.js';

// ───────────── dates & clock ─────────────
export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function weekdayOf(iso: string): Weekday {
  const d = new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return WEEKDAYS[(d + 6) % 7];
}

export function dateOfDay(day: number): string {
  return addDays(db.data.meta.baseDate, day);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function prettyDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${weekdayOf(iso).slice(0, 3).replace(/^./, (c) => c.toUpperCase())} ${d} ${MONTHS[m - 1]}`;
}

export function clockNow(): { day: number; minute: number } {
  return db.data.meta.clock;
}

export function clockDTO(): ClockDTO {
  const { day, minute } = clockNow();
  const date = dateOfDay(day);
  return { day, minute, date, weekday: weekdayOf(date), label: `${prettyDate(date)} · ${fmtMinute(minute)}` };
}

// ───────────── students ─────────────
export function getStudent(id: string): Student {
  const s = db.data.students.find((x) => x.id === id);
  if (!s) throw new HttpError(404, 'Student not found. Please sign in again.');
  return s;
}

export function maskName(name: string): string {
  return name
    .split(' ')
    .map((w) => (/^\d+$/.test(w) ? w : `${w[0]}${'•'.repeat(Math.max(2, Math.min(5, w.length - 1)))}`))
    .join(' ');
}

export function ensureBots(hostelId: HostelId, n: number): Student[] {
  const existing = db.data.students.filter((s) => s.bot && s.hostelId === hostelId);
  for (let i = existing.length + 1; i <= n; i++) {
    const s: Student = {
      id: `bot-${hostelId}-${String(i).padStart(2, '0')}`,
      name: `Student ${String(i).padStart(2, '0')}`,
      email: null,
      hostelId,
      verified: true,
      verifiedVia: 'email',
      idPhotoName: null,
      walletInr: 0,
      bot: true,
    };
    db.data.students.push(s);
    existing.push(s);
  }
  return existing;
}

// ───────────── menus & ratings ─────────────
export function scheduledDishes(hostelId: HostelId, day: number, meal: 'breakfast' | 'lunch' | 'dinner'): string[] {
  const wd = weekdayOf(dateOfDay(day));
  return db.data.schedules[hostelId]?.[wd]?.[meal] ?? [];
}

export function verifiedChange(hostelId: HostelId, day: number, meal: 'lunch' | 'dinner'): MenuChange | undefined {
  return db.data.menuChanges.find((c) => c.hostelId === hostelId && c.day === day && c.meal === meal && c.verified);
}

export function activeDinner(hostelId: HostelId, day: number): string[] {
  return verifiedChange(hostelId, day, 'dinner')?.dishes ?? scheduledDishes(hostelId, day, 'dinner');
}

export function scoreFor(hostelId: HostelId, day: number): { score: number | null; count: number } {
  const rs = db.data.ratings.filter((r) => r.hostelId === hostelId && r.day === day && r.meal === 'dinner');
  if (!rs.length) return { score: null, count: 0 };
  const avg = rs.reduce((s, r) => s + r.stars, 0) / rs.length;
  return { score: Math.round(avg * 10) / 10, count: rs.length };
}

export const normDish = (s: string): string => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
export function dishOverlap(a: string[], b: string[]): number {
  const A = new Set(a.map(normDish));
  const B = new Set(b.map(normDish));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach((x) => B.has(x) && inter++);
  return inter / new Set([...A, ...B]).size;
}

function changeDTO(c: MenuChange, studentId: string | null): MenuChangeDTO {
  return {
    id: c.id,
    meal: c.meal,
    dishes: c.dishes,
    reports: c.reporterIds.length,
    needed: REPORTS_TO_VERIFY,
    verified: c.verified,
    reportedByMe: !!studentId && c.reporterIds.includes(studentId),
    uploadedByMe: !!studentId && c.uploaderId === studentId,
  };
}

export function todayMenuDTO(hostelId: HostelId, studentId: string | null): TodayMenuDTO {
  const { day, minute } = clockNow();
  const date = dateOfDay(day);
  const { score, count } = scoreFor(hostelId, day);
  const changes = db.data.menuChanges.filter((c) => c.hostelId === hostelId && c.day === day && c.meal === 'dinner');
  const verified = changes.find((c) => c.verified) ?? null;
  const pending = changes.filter((c) => !c.verified);
  const mine = studentId ? db.data.ratings.find((r) => r.studentId === studentId && r.hostelId === hostelId && r.day === day) : undefined;
  const meta = db.data.scheduleMeta[hostelId];
  const uploader = meta ? db.data.students.find((s) => s.id === meta.updatedBy) : undefined;
  const dinnerCutoff = 18 * 60 + 30;
  return {
    hostelId,
    date,
    weekday: weekdayOf(date),
    meal: 'dinner',
    defaultDishes: scheduledDishes(hostelId, day, 'dinner'),
    activeDishes: verified?.dishes ?? scheduledDishes(hostelId, day, 'dinner'),
    verifiedChange: verified ? changeDTO(verified, studentId) : null,
    pendingChanges: pending.map((c) => changeDTO(c, studentId)),
    score,
    ratingsCount: count,
    myRating: mine?.stars ?? null,
    ratingOpen: minute < dinnerCutoff,
    ratingCutoffMin: dinnerCutoff,
    scheduleUpdatedBy: uploader ? (uploader.id === studentId ? 'you' : uploader.name) : null,
  };
}

export function awardFirstUpload(studentId: string, hostelId: HostelId): number {
  const { day } = clockNow();
  if (db.data.rewards.some((r) => r.hostelId === hostelId && r.day === day)) return 0;
  db.data.rewards.push({
    id: uid('rw'),
    studentId,
    hostelId,
    day,
    amount: REWARD_FIRST_UPLOAD_INR,
    reason: 'First menu upload of the day',
  });
  const s = db.data.students.find((x) => x.id === studentId);
  if (s) s.walletInr += REWARD_FIRST_UPLOAD_INR;
  return REWARD_FIRST_UPLOAD_INR;
}

export interface ChangeResult {
  status: 'matches_schedule' | 'pending' | 'verified';
  change: MenuChange | null;
  reward: number;
}

export function submitMenuChange(studentId: string, hostelId: HostelId, meal: 'lunch' | 'dinner', dishes: string[]): ChangeResult {
  const { day, minute } = clockNow();
  const base = scheduledDishes(hostelId, day, meal);
  if (dishOverlap(base, dishes) >= 0.99) return { status: 'matches_schedule', change: null, reward: 0 };
  let change = db.data.menuChanges.find(
    (c) => c.hostelId === hostelId && c.day === day && c.meal === meal && dishOverlap(c.dishes, dishes) >= 0.6,
  );
  let reward = 0;
  if (!change) {
    change = { id: uid('mc'), hostelId, day, meal, dishes, reporterIds: [studentId], uploaderId: studentId, verified: false, createdMin: minute };
    db.data.menuChanges.push(change);
    reward = awardFirstUpload(studentId, hostelId);
  } else if (!change.reporterIds.includes(studentId)) {
    change.reporterIds.push(studentId);
  }
  refreshVerification(change);
  return { status: change.verified ? 'verified' : 'pending', change, reward };
}

export function refreshVerification(change: MenuChange): void {
  if (!change.verified && change.reporterIds.length >= REPORTS_TO_VERIFY) {
    change.verified = true;
    // drop competing pending versions for the same meal
    db.data.menuChanges = db.data.menuChanges.filter(
      (c) => c.id === change.id || !(c.hostelId === change.hostelId && c.day === change.day && c.meal === change.meal && !c.verified),
    );
  }
}

// ───────────── slots ─────────────
interface SlotTemplate {
  kind: SlotKind;
  label: string;
  openMin: number;
  cutoffMin: number;
  slotMin: number;
  group: 'hostel' | 'academic';
}
export const SLOT_TEMPLATES: SlotTemplate[] = [
  { kind: 'dinner', label: 'Dinner', openMin: 17 * 60, cutoffMin: 18 * 60 + 30, slotMin: 20 * 60 + 30, group: 'hostel' },
  { kind: 'late', label: 'Late night', openMin: 17 * 60, cutoffMin: 21 * 60 + 30, slotMin: 23 * 60 + 30, group: 'hostel' },
  { kind: 'lunch', label: 'Lunch break', openMin: 8 * 60, cutoffMin: 11 * 60, slotMin: 12 * 60 + 50, group: 'academic' },
];

export const slotIdFor = (date: string, hostelId: HostelId, kind: SlotKind): string => `slot:${date}:${hostelId}:${kind}`;

const RIDER_IDS = ['R-204', 'R-117', 'R-331', 'R-088'];

export function ensureSlots(day: number): void {
  const date = dateOfDay(day);
  for (const h of HOSTELS) {
    for (const t of SLOT_TEMPLATES) {
      if ((t.group === 'academic') !== (h.kind === 'academic')) continue;
      const id = slotIdFor(date, h.id, t.kind);
      if (db.data.slots.some((s) => s.id === id)) continue;
      db.data.slots.push({
        id,
        day,
        date,
        hostelId: h.id,
        kind: t.kind,
        label: t.label,
        openMin: t.openMin,
        cutoffMin: t.cutoffMin,
        slotMin: t.slotMin,
        readyByMin: t.slotMin - PREP_LEAD_MIN,
        point: h.point,
        phase: 'collecting',
        readyRestaurants: [],
        pickedUpMin: null,
        arrivedMin: null,
        completedMin: null,
        riderName: `Rider ${RIDER_IDS[(h.id.length + t.kind.length + day) % RIDER_IDS.length]}`,
        confirmedCount: null,
        finalFee: null,
      });
    }
  }
}

export function getSlot(id: string): Slot {
  const s = db.data.slots.find((x) => x.id === id);
  if (!s) throw new HttpError(404, 'Slot not found');
  return s;
}

const BATCH_STATUSES: Order['status'][] = ['placed', 'confirmed', 'collected'];
export const slotOrders = (slotId: string): Order[] => db.data.orders.filter((o) => o.slotId === slotId);
export const batchOrders = (slotId: string): Order[] => slotOrders(slotId).filter((o) => BATCH_STATUSES.includes(o.status));

export function orderRestaurants(o: Order): string[] {
  const ids = new Set<string>();
  for (const it of o.items) {
    const c = comboById(it.comboId);
    if (c) ids.add(c.restaurantId);
  }
  return [...ids];
}

export function slotRestaurantIds(slot: Slot): string[] {
  const ids = new Set<string>();
  for (const o of batchOrders(slot.id)) orderRestaurants(o).forEach((r) => ids.add(r));
  return [...ids];
}

export function allReady(slot: Slot): boolean {
  const need = slotRestaurantIds(slot);
  return need.length > 0 && need.every((r) => slot.readyRestaurants.includes(r));
}

export function slotStatus(slot: Slot): SlotStatus {
  const { day, minute } = clockNow();
  switch (slot.phase) {
    case 'collecting':
      return day < slot.day || (day === slot.day && minute < slot.openMin) ? 'upcoming' : 'open';
    case 'failed':
      return 'failed';
    case 'empty':
      return 'empty';
    case 'confirmed':
      if (slot.completedMin !== null) return 'completed';
      if (slot.arrivedMin !== null) return 'arrived';
      if (slot.pickedUpMin !== null) return 'picked_up';
      return allReady(slot) ? 'ready' : 'preparing';
  }
}

export function slotDTO(slot: Slot, studentId: string | null): SlotDTO {
  const count = slot.phase === 'collecting' ? batchOrders(slot.id).length : (slot.confirmedCount ?? 0);
  const mine = studentId
    ? db.data.orders.find((o) => o.slotId === slot.id && o.studentId === studentId && o.status !== 'cancelled')
    : undefined;
  return {
    id: slot.id,
    hostelId: slot.hostelId,
    kind: slot.kind,
    label: slot.label,
    date: slot.date,
    openMin: slot.openMin,
    cutoffMin: slot.cutoffMin,
    slotMin: slot.slotMin,
    readyByMin: slot.readyByMin,
    point: slot.point,
    status: slotStatus(slot),
    orderCount: count,
    currentFee: slot.finalFee ?? feeForCount(count),
    nextTier: slot.phase === 'collecting' ? nextTier(count) : null,
    minBatch: MIN_BATCH_ORDERS,
    finalFee: slot.finalFee,
    myOrderId: mine?.id ?? null,
  };
}

// ───────────── orders ─────────────
export function orderSubtotal(items: OrderItem[]): number {
  return items.reduce((sum, it) => sum + (comboById(it.comboId)?.price ?? 0) * it.qty, 0);
}

function uniqueCode(slotId: string): string {
  const used = new Set(slotOrders(slotId).map((o) => o.code));
  for (let i = 0; i < 200; i++) {
    const c = String(1000 + Math.floor(Math.random() * 9000));
    if (!used.has(c)) return c;
  }
  return String(1000 + used.size);
}

export function createOrder(student: Student, slot: Slot, items: OrderItem[], simulated: boolean): Order {
  if (!student.verified) throw new HttpError(403, 'Verify with Swiggy Student Rewards first');
  if (slot.hostelId !== student.hostelId) throw new HttpError(403, `This slot is for ${hostelById(slot.hostelId)?.name ?? 'another hostel'}`);
  const status = slotStatus(slot);
  if (status === 'upcoming') throw new HttpError(409, `Slot opens at ${fmtMinute(slot.openMin)}`);
  if (status !== 'open') throw new HttpError(409, `Ordering closed at ${fmtMinute(slot.cutoffMin)}`);
  if (db.data.orders.some((o) => o.slotId === slot.id && o.studentId === student.id && o.status !== 'cancelled')) {
    throw new HttpError(409, 'You already have an order in this slot');
  }
  const merged = new Map<string, number>();
  for (const it of items) {
    if (!comboById(it.comboId)) throw new HttpError(400, `Unknown combo ${it.comboId}`);
    merged.set(it.comboId, (merged.get(it.comboId) ?? 0) + it.qty);
  }
  const clean = [...merged].map(([comboId, qty]) => ({ comboId, qty }));
  const totalQty = clean.reduce((s, i) => s + i.qty, 0);
  if (totalQty < 1 || totalQty > 5) throw new HttpError(400, 'Add 1 to 5 combos per order');
  const count = batchOrders(slot.id).length;
  const order: Order = {
    id: uid('ord'),
    slotId: slot.id,
    studentId: student.id,
    hostelId: slot.hostelId,
    day: slot.day,
    date: slot.date,
    kind: slot.kind,
    items: clean,
    subtotal: orderSubtotal(clean),
    feePaid: feeForCount(count + 1),
    finalFee: null,
    refund: 0,
    status: 'placed',
    code: uniqueCode(slot.id),
    createdMin: clockNow().minute,
    collectedMin: null,
    simulated,
    txnId: `UPI${Date.now().toString().slice(-9)}`,
  };
  db.data.orders.push(order);
  return order;
}

export function simulateOrders(slot: Slot, count: number): number {
  const bots = ensureBots(slot.hostelId, Math.max(30, count + batchOrders(slot.id).length + 5));
  const free = bots.filter((b) => !db.data.orders.some((o) => o.slotId === slot.id && o.studentId === b.id && o.status !== 'cancelled'));
  let added = 0;
  const pool = ALL_COMBOS;
  for (const bot of free) {
    if (added >= count) break;
    const first = pool[Math.floor(Math.random() * pool.length)];
    const items: OrderItem[] = [{ comboId: first.id, qty: 1 }];
    if (Math.random() < 0.25) items.push({ comboId: pool[Math.floor(Math.random() * pool.length)].id, qty: 1 });
    createOrder(bot, slot, items, true);
    added += 1;
  }
  return added;
}

export function cancelOrder(order: Order): void {
  const slot = db.data.slots.find((s) => s.id === order.slotId);
  if (order.status === 'placed' && slot && slot.phase === 'collecting') {
    order.status = 'cancelled';
    order.refund = order.subtotal + order.feePaid;
    return;
  }
  if (order.status === 'awaiting_decision') {
    order.status = 'cancelled';
    order.refund = order.subtotal + order.feePaid;
    return;
  }
  throw new HttpError(409, 'This order can no longer be cancelled');
}

export function switchToNormalDelivery(order: Order): void {
  if (order.status !== 'awaiting_decision') throw new HttpError(409, 'Nothing to decide for this order');
  order.status = 'normal_delivery';
  order.finalFee = NORMAL_DELIVERY_FEE;
  order.refund = Math.max(0, order.feePaid - NORMAL_DELIVERY_FEE);
}

// ───────────── cutoff & clock progression ─────────────
export function processCutoff(slot: Slot): void {
  if (slot.phase !== 'collecting') return;
  const orders = slotOrders(slot.id).filter((o) => o.status === 'placed');
  slot.confirmedCount = orders.length;
  if (orders.length === 0) {
    slot.phase = 'empty';
    return;
  }
  if (orders.length >= MIN_BATCH_ORDERS) {
    const fee = feeForCount(orders.length);
    slot.phase = 'confirmed';
    slot.finalFee = fee;
    for (const o of orders) {
      o.status = 'confirmed';
      o.finalFee = fee;
      o.refund = Math.max(0, o.feePaid - fee);
    }
    return;
  }
  slot.phase = 'failed';
  for (const o of orders) {
    const student = db.data.students.find((s) => s.id === o.studentId);
    if (student?.bot) {
      // bots decide on their own so only real users see the modal
      if (Math.random() < 0.6) {
        o.status = 'awaiting_decision';
        switchToNormalDelivery(o);
      } else {
        o.status = 'awaiting_decision';
        cancelOrder(o);
      }
    } else {
      o.status = 'awaiting_decision';
    }
  }
}

const gauss = (): number => {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

/** Add n simulated bot ratings for a hostel's dinner, centred on `target`. */
export function seedBotRatings(hostelId: HostelId, day: number, target: number, n: number, random: () => number = Math.random): void {
  const bots = ensureBots(hostelId, 30).slice(0, n);
  const stars = bots.map(() => {
    const g = Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(2 * Math.PI * random());
    return Math.max(1, Math.min(5, Math.round(target + g * 0.9)));
  });
  for (let guard = 0; guard < 200; guard++) {
    const mean = stars.reduce((s, x) => s + x, 0) / stars.length;
    if (Math.abs(mean - target) <= 0.06) break;
    const i = Math.floor(random() * stars.length);
    stars[i] = Math.max(1, Math.min(5, stars[i] + (mean > target ? -1 : 1)));
  }
  bots.forEach((b, i) => {
    db.data.ratings.push({ studentId: b.id, hostelId, day, meal: 'dinner', stars: stars[i] });
  });
}

export function ensureDayData(day: number): void {
  ensureSlots(day);
  if (db.data.meta.dataDaysSeeded.includes(day)) return;
  db.data.meta.dataDaysSeeded.push(day);
  for (const h of HOSTELS) {
    if (h.kind !== 'hostel') continue;
    const target = Math.max(1.5, Math.min(4.7, menuScore(scheduledDishes(h.id, day, 'dinner')) + (HOSTEL_SCORE_BIAS[h.id] ?? 0) + gauss() * 0.15));
    seedBotRatings(h.id, day, target, 8 + Math.floor(Math.random() * 6));
  }
}

/** Process every cutoff that the simulated clock has passed. Returns true if anything changed. */
export function reconcile(): boolean {
  const { day, minute } = clockNow();
  ensureDayData(day);
  let changed = false;
  for (const slot of db.data.slots) {
    if (slot.phase !== 'collecting') continue;
    if (slot.day < day || (slot.day === day && minute >= slot.cutoffMin)) {
      processCutoff(slot);
      changed = true;
    }
  }
  return changed;
}

/** On serverless hosts a function is frozen once it responds, so background work must be awaited there. */
export const afterWrite = (work: Promise<void>): Promise<void> | undefined => {
  if (IS_SERVERLESS) return work;
  void work;
  return undefined;
};

export async function setClock(day: number, minute: number): Promise<void> {
  db.data.meta.clock = { day, minute };
  reconcile();
  await save();
  await afterWrite(ensureNudges());
}

export function startNextDay(): Promise<void> {
  const { day } = clockNow();
  return setClock(day + 1, DAY_START_MIN);
}

// ───────────── nudges ─────────────
const nudgeInFlight = new Set<string>();

export async function ensureNudges(): Promise<void> {
  const { day, minute } = clockNow();
  for (const slot of db.data.slots) {
    if (slot.day !== day || slot.kind !== 'dinner' || slot.phase !== 'collecting') continue;
    if (minute < slot.openMin || minute >= slot.cutoffMin) continue;
    if (db.data.notifications.some((n) => n.slotId === slot.id) || nudgeInFlight.has(slot.id)) continue;
    const { score } = scoreFor(slot.hostelId, day);
    if (score === null || score >= NUDGE_SCORE_THRESHOLD) continue;
    nudgeInFlight.add(slot.id);
    try {
      const res = await generateSlotNudge({
        hostel: hostelById(slot.hostelId)?.name ?? slot.hostelId,
        dishes: activeDinner(slot.hostelId, day),
        messScore: score,
        joined: batchOrders(slot.id).length,
        cutoff: fmtMinute(slot.cutoffMin),
      });
      if (!db.data.notifications.some((n) => n.slotId === slot.id)) {
        db.data.notifications.push({
          id: uid('nt'),
          hostelId: slot.hostelId,
          slotId: slot.id,
          day,
          text: res.data,
          createdMin: clockNow().minute,
          readBy: [],
          aiMode: res.source,
        });
        await save();
      }
    } catch (err) {
      console.warn('[nudge] failed:', err instanceof Error ? err.message : err);
    } finally {
      nudgeInFlight.delete(slot.id);
    }
  }
}

export function notificationsFor(student: Student): NotificationDTO[] {
  const { day } = clockNow();
  return db.data.notifications
    .filter((n) => n.hostelId === student.hostelId && n.day === day)
    .map((n) => ({ id: n.id, text: n.text, createdMin: n.createdMin, read: n.readBy.includes(student.id), aiMode: n.aiMode, slotId: n.slotId }));
}

export { aiConfig };

// ───────────── order DTOs ─────────────
function buildTimeline(order: Order, slot: Slot | undefined): TimelineStage[] {
  const labels: [TimelineStage['key'], string][] = [
    ['confirmed', 'Confirmed'],
    ['preparing', 'Restaurant preparing'],
    ['picked_up', 'Rider picked up batch'],
    ['arrived', 'Arrived at MessBunk Point'],
    ['collected', 'Collected'],
  ];
  const confirmed = order.status === 'confirmed' || order.status === 'collected';
  const ready = !!slot && allReady(slot);
  const done: Record<TimelineStage['key'], boolean> = {
    confirmed,
    preparing: confirmed && (ready || slot?.pickedUpMin != null),
    picked_up: confirmed && slot?.pickedUpMin != null,
    arrived: confirmed && slot?.arrivedMin != null,
    collected: order.status === 'collected',
  };
  const at: Record<TimelineStage['key'], number | null> = {
    confirmed: confirmed ? (slot?.cutoffMin ?? null) : null,
    preparing: done.preparing ? (slot?.pickedUpMin ?? slot?.readyByMin ?? null) : null,
    picked_up: slot?.pickedUpMin ?? null,
    arrived: slot?.arrivedMin ?? null,
    collected: order.collectedMin,
  };
  let activeAssigned = false;
  return labels.map(([key, label]) => {
    let state: TimelineStage['state'] = 'pending';
    if (done[key]) state = 'done';
    else if (!activeAssigned && (key === 'confirmed' || done[labels[labels.findIndex(([k]) => k === key) - 1][0]])) {
      state = 'active';
      activeAssigned = true;
    }
    return { key, label, state, at: state === 'done' ? at[key] : null };
  });
}

export function orderDTO(order: Order): OrderDTO {
  const slot = db.data.slots.find((s) => s.id === order.slotId);
  const tmpl = SLOT_TEMPLATES.find((t) => t.kind === order.kind);
  const status = slot ? slotStatus(slot) : 'completed';
  const showCode = (order.status === 'confirmed' || order.status === 'collected') && (slot ? slot.arrivedMin !== null : true);
  const count = slot ? (slot.phase === 'collecting' ? batchOrders(slot.id).length : (slot.confirmedCount ?? 0)) : 0;
  return {
    id: order.id,
    slotId: order.slotId,
    slotLabel: tmpl?.label ?? 'Slot',
    hostelId: order.hostelId,
    date: order.date,
    day: order.day,
    kind: order.kind,
    items: order.items.map((it) => {
      const c = comboById(it.comboId);
      return {
        comboId: it.comboId,
        name: c?.name ?? it.comboId,
        emoji: c?.emoji ?? '🍽️',
        qty: it.qty,
        price: c?.price ?? 0,
        restaurant: (c && restaurantById(c.restaurantId)?.name) || '',
      };
    }),
    subtotal: order.subtotal,
    feePaid: order.feePaid,
    finalFee: order.finalFee,
    refund: order.refund,
    status: order.status,
    slotStatus: status,
    slotMin: slot?.slotMin ?? tmpl?.slotMin ?? 0,
    cutoffMin: slot?.cutoffMin ?? tmpl?.cutoffMin ?? 0,
    point: slot?.point ?? hostelById(order.hostelId)?.point ?? '',
    pickupCode: showCode ? order.code : null,
    createdMin: order.createdMin,
    collectedMin: order.collectedMin,
    savedVsNormal:
      (order.status === 'confirmed' || order.status === 'collected') && order.finalFee !== null ? Math.max(0, NORMAL_DELIVERY_FEE - order.finalFee) : null,
    simulated: order.simulated,
    slotOrderCount: count,
    currentFee: feeForCount(count || 1),
    timeline: buildTimeline(order, slot),
  };
}
