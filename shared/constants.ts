// Single source of truth for business rules. Used by both server and client.

/** Delivery-fee tiers by number of orders in a slot. Edit here to re-tune pricing. */
export interface FeeTier {
  min: number;
  max: number; // Infinity = no upper bound
  fee: number;
}

export const FEE_TIERS: readonly FeeTier[] = [
  { min: 1, max: 9, fee: 30 },
  { min: 10, max: 19, fee: 15 },
  { min: 20, max: 29, fee: 5 },
  { min: 30, max: Number.POSITIVE_INFINITY, fee: 0 },
];

/** A slot is confirmed as a MessBunk batch only with at least this many orders. */
export const MIN_BATCH_ORDERS = 10;
/** One rider bag/trip capacity (used for fill % and rider count). */
export const BATCH_CAPACITY = 40;
/** Fee charged if a student switches to normal (door/gate-to-gate) delivery. */
export const NORMAL_DELIVERY_FEE = 49;
/** Restaurant must have the batch ready this many minutes before the slot time. */
export const PREP_LEAD_MIN = 20;
/** Mock reward for the first menu upload of the day per hostel. */
export const REWARD_FIRST_UPLOAD_INR = 10;
/** Distinct students needed to verify a "menu changed today" report. */
export const REPORTS_TO_VERIFY = 3;
/** Below this Mess Score the slot-open nudge is pushed. */
export const NUDGE_SCORE_THRESHOLD = 3.0;
/** Assumption used on the ops "mess skips" view: skips per MessBunk order. */
export const SKIPS_PER_ORDER = 1.6;
/** Assumption: kg of cooked food per skipped plate. */
export const KG_FOOD_PER_PLATE = 0.35;
/** Start of the simulated day after "Next day". */
export const DAY_START_MIN = 8 * 60;
/** First clock position after a reset. */
export const INITIAL_CLOCK_MIN = 13 * 60;

export function feeForCount(count: number): number {
  const n = Math.max(1, count);
  const tier = FEE_TIERS.find((t) => n >= t.min && n <= t.max);
  return tier ? tier.fee : FEE_TIERS[FEE_TIERS.length - 1].fee;
}

/** Next cheaper tier: how many orders are needed in total and what the fee becomes. */
export function nextTier(count: number): { at: number; fee: number; need: number } | null {
  const n = Math.max(1, count);
  const next = FEE_TIERS.find((t) => t.min > n);
  if (!next) return null;
  return { at: next.min, fee: next.fee, need: next.min - count };
}

export interface ClockPreset {
  label: string;
  minute: number;
  group: 'hostel' | 'scholar';
}

export const CLOCK_PRESETS: readonly ClockPreset[] = [
  { label: '1:00 PM', minute: 13 * 60, group: 'hostel' },
  { label: '5:00 PM', minute: 17 * 60, group: 'hostel' },
  { label: '6:29 PM', minute: 18 * 60 + 29, group: 'hostel' },
  { label: '6:30 PM (cutoff)', minute: 18 * 60 + 30, group: 'hostel' },
  { label: '8:10 PM', minute: 20 * 60 + 10, group: 'hostel' },
  { label: '8:30 PM', minute: 20 * 60 + 30, group: 'hostel' },
  { label: '10:30 AM', minute: 10 * 60 + 30, group: 'scholar' },
  { label: '11:00 AM (lunch cutoff)', minute: 11 * 60, group: 'scholar' },
  { label: '12:50 PM', minute: 12 * 60 + 50, group: 'scholar' },
];

export function fmtMinute(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const mm = m % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${suffix}`;
}

export function fmtDuration(min: number): string {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r}m`;
  return r === 0 ? `${h}h` : `${h}h ${r}m`;
}
