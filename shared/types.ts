// Entities persisted in the JSON DB + DTOs returned by the API.

export type HostelId = 'bh1' | 'bh2' | 'gh1' | 'ab';
export const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export type MealName = 'breakfast' | 'lunch' | 'dinner';
export type DayMenu = Record<MealName, string[]>;
export type WeekMenu = Record<Weekday, DayMenu>;
export type SlotKind = 'dinner' | 'late' | 'lunch';
export type AiMode = 'groq' | 'mock';

// ───────────── persisted entities ─────────────
export interface Student {
  id: string;
  name: string;
  email: string | null;
  hostelId: HostelId | null;
  verified: boolean;
  verifiedVia: 'email' | 'id' | null;
  idPhotoName: string | null;
  walletInr: number;
  bot: boolean;
}

export type SlotPhase = 'collecting' | 'confirmed' | 'failed' | 'empty';
export type SlotStatus =
  | 'upcoming'
  | 'open'
  | 'preparing'
  | 'ready'
  | 'picked_up'
  | 'arrived'
  | 'completed'
  | 'failed'
  | 'empty';

export interface Slot {
  id: string;
  day: number;
  date: string;
  hostelId: HostelId;
  kind: SlotKind;
  label: string;
  openMin: number;
  cutoffMin: number;
  slotMin: number;
  readyByMin: number;
  point: string;
  phase: SlotPhase;
  readyRestaurants: string[];
  pickedUpMin: number | null;
  arrivedMin: number | null;
  completedMin: number | null;
  riderName: string;
  confirmedCount: number | null;
  finalFee: number | null;
}

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'awaiting_decision'
  | 'normal_delivery'
  | 'cancelled'
  | 'collected';

export interface OrderItem {
  comboId: string;
  qty: number;
}

export interface Order {
  id: string;
  slotId: string;
  studentId: string;
  hostelId: HostelId;
  day: number;
  date: string;
  kind: SlotKind;
  items: OrderItem[];
  subtotal: number;
  feePaid: number;
  finalFee: number | null;
  refund: number;
  status: OrderStatus;
  code: string;
  createdMin: number;
  collectedMin: number | null;
  simulated: boolean;
  txnId: string;
}

export interface Rating {
  studentId: string;
  hostelId: HostelId;
  day: number;
  meal: 'dinner';
  stars: number;
}

export interface MenuChange {
  id: string;
  hostelId: HostelId;
  day: number;
  meal: 'lunch' | 'dinner';
  dishes: string[];
  reporterIds: string[];
  uploaderId: string;
  verified: boolean;
  createdMin: number;
}

export interface HistoryRow {
  date: string;
  dayOffset: number;
  weekday: Weekday;
  hostelId: HostelId;
  kind: SlotKind;
  dishes: string[];
  messScore: number | null;
  ratingsCount: number;
  orders: number;
  riders: number;
  batched: boolean;
  fee: number;
  avgPickupMin: number;
}

export interface AppNotification {
  id: string;
  hostelId: HostelId;
  slotId: string;
  day: number;
  text: string;
  createdMin: number;
  readBy: string[];
  aiMode: AiMode;
}

export interface Reward {
  id: string;
  studentId: string;
  hostelId: HostelId;
  day: number;
  amount: number;
  reason: string;
}

// ───────────── catalog DTOs ─────────────
export interface HostelInfo {
  id: HostelId;
  name: string;
  kind: 'hostel' | 'academic';
  residents: number;
  point: string;
}

export interface ComboComponent {
  name: string;
  qty: number;
}

export interface Combo {
  id: string;
  restaurantId: string;
  name: string;
  price: number;
  emoji: string;
  gradient: [string, string];
  veg: boolean;
  components: ComboComponent[];
}

export interface RestaurantInfo {
  id: string;
  name: string;
  emoji: string;
  area: string;
  combos: Combo[];
}

export interface ClockDTO {
  day: number;
  minute: number;
  date: string;
  weekday: Weekday;
  label: string;
}

export interface ConfigDTO {
  aiMode: AiMode;
  visionModel: string;
  textModel: string;
  tripCostInr: number;
  hostels: HostelInfo[];
  restaurants: RestaurantInfo[];
  clock: ClockDTO;
}

// ───────────── student-facing DTOs ─────────────
export interface MenuChangeDTO {
  id: string;
  meal: 'lunch' | 'dinner';
  dishes: string[];
  reports: number;
  needed: number;
  verified: boolean;
  reportedByMe: boolean;
  uploadedByMe: boolean;
}

export interface TodayMenuDTO {
  hostelId: HostelId;
  date: string;
  weekday: Weekday;
  meal: 'dinner';
  defaultDishes: string[];
  activeDishes: string[];
  verifiedChange: MenuChangeDTO | null;
  pendingChanges: MenuChangeDTO[];
  score: number | null;
  ratingsCount: number;
  myRating: number | null;
  ratingOpen: boolean;
  ratingCutoffMin: number;
  scheduleUpdatedBy: string | null;
}

export interface SlotDTO {
  id: string;
  hostelId: HostelId;
  kind: SlotKind;
  label: string;
  date: string;
  openMin: number;
  cutoffMin: number;
  slotMin: number;
  readyByMin: number;
  point: string;
  status: SlotStatus;
  orderCount: number;
  currentFee: number;
  nextTier: { at: number; fee: number; need: number } | null;
  minBatch: number;
  finalFee: number | null;
  myOrderId: string | null;
}

export type StageState = 'done' | 'active' | 'pending';
export interface TimelineStage {
  key: 'confirmed' | 'preparing' | 'picked_up' | 'arrived' | 'collected';
  label: string;
  state: StageState;
  at: number | null;
}

export interface OrderDTO {
  id: string;
  slotId: string;
  slotLabel: string;
  hostelId: HostelId;
  date: string;
  day: number;
  kind: SlotKind;
  items: { comboId: string; name: string; emoji: string; qty: number; price: number; restaurant: string }[];
  subtotal: number;
  feePaid: number;
  finalFee: number | null;
  refund: number;
  status: OrderStatus;
  slotStatus: SlotStatus;
  slotMin: number;
  cutoffMin: number;
  point: string;
  pickupCode: string | null;
  createdMin: number;
  collectedMin: number | null;
  savedVsNormal: number | null;
  simulated: boolean;
  slotOrderCount: number;
  currentFee: number;
  timeline: TimelineStage[];
}

export interface NotificationDTO {
  id: string;
  text: string;
  createdMin: number;
  read: boolean;
  aiMode: AiMode;
  slotId: string;
}

// ───────────── restaurant ─────────────
export interface PrepSheetDTO {
  slotId: string;
  hostelId: HostelId;
  hostelName: string;
  slotLabel: string;
  date: string;
  slotMin: number;
  cutoffMin: number;
  readyByMin: number;
  point: string;
  status: SlotStatus;
  locked: boolean;
  totalOrders: number;
  lines: { name: string; qty: number }[];
  combos: { name: string; qty: number }[];
  ready: boolean;
}

export interface RestaurantPrepDTO {
  restaurant: { id: string; name: string; emoji: string };
  clock: ClockDTO;
  sheets: PrepSheetDTO[];
}

// ───────────── rider ─────────────
export interface RiderOrderDTO {
  id: string;
  maskedName: string;
  summary: string;
  collected: boolean;
  collectedMin: number | null;
  code: string | null;
}

export interface RiderBatchDTO {
  slotId: string;
  hostelName: string;
  slotLabel: string;
  point: string;
  slotMin: number;
  readyByMin: number;
  status: SlotStatus;
  riderName: string;
  orderCount: number;
  collectedCount: number;
  pickedUpMin: number | null;
  arrivedMin: number | null;
  stops: { restaurantId: string; name: string; emoji: string; ready: boolean; orderCount: number; items: { name: string; qty: number }[] }[];
  orders: RiderOrderDTO[];
}

export interface RiderBatchesDTO {
  clock: ClockDTO;
  batches: RiderBatchDTO[];
}

// ───────────── ops ─────────────
export interface KpiSet {
  orders: number;
  batches: number;
  tripsSaved: number;
  costSavedInr: number;
  avgFillPct: number;
  avgPickupMin: number | null;
  slots: number;
}

export interface ScatterPoint {
  hostelId: HostelId;
  date: string;
  score: number;
  orders: number;
  dishes: string[];
  live: boolean;
}

export interface WeekdayStat {
  weekday: string;
  avgOrders: number;
  avgScore: number | null;
  menus: { hostelId: HostelId; hostelName: string; dishes: string[] }[];
}

export interface OpsMetricsDTO {
  clock: ClockDTO;
  tripCostInr: number;
  today: KpiSet;
  history: KpiSet;
  scatter: ScatterPoint[];
  regression: { slope: number; intercept: number; r2: number; n: number };
  weekdayStats: Record<'all' | HostelId, WeekdayStat[]>;
  liveSlots: {
    slotId: string;
    hostelName: string;
    label: string;
    status: SlotStatus;
    orders: number;
    fee: number;
    score: number | null;
  }[];
}

export interface PredictionRow {
  hostelId: HostelId;
  hostelName: string;
  dishes: string[];
  predictedScore: number;
  predictedOrders: number;
  rangeLow: number;
  rangeHigh: number;
  batchLikely: boolean;
  expectedFee: number;
  ridersNeeded: number;
  explanation: string;
  aiMode: AiMode;
}

export interface MessSkipRow {
  hostelId: HostelId;
  hostelName: string;
  tonightScore: number | null;
  ratingsCount: number;
  predictedOrders: number;
  predictedSkips: number;
  platesToCut: number;
  foodSavedKg: number;
}

export interface PredictionsDTO {
  clock: ClockDTO;
  tomorrowLabel: string;
  rows: PredictionRow[];
  skips: MessSkipRow[];
}
