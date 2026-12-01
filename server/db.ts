import path from 'node:path';
import fs from 'node:fs';
import { Redis } from '@upstash/redis';
import type {
  AppNotification,
  HistoryRow,
  HostelId,
  MenuChange,
  Order,
  Rating,
  Reward,
  Slot,
  Student,
  WeekMenu,
} from '../shared/types.js';

export interface DBData {
  meta: {
    seedVersion: number;
    baseDate: string; // ISO date of simulated day 0
    clock: { day: number; minute: number };
    dataDaysSeeded: number[];
  };
  students: Student[];
  schedules: Record<HostelId, WeekMenu>;
  scheduleMeta: Record<string, { updatedBy: string; day: number }>;
  menuChanges: MenuChange[];
  ratings: Rating[];
  slots: Slot[];
  orders: Order[];
  history: HistoryRow[];
  notifications: AppNotification[];
  rewards: Reward[];
}

export const SEED_VERSION = 3;

/** True on Vercel: functions are short-lived and stateless, so state must live in Redis. */
export const IS_SERVERLESS = Boolean(process.env.VERCEL);

export function emptyData(): DBData {
  return {
    meta: { seedVersion: 0, baseDate: '', clock: { day: 0, minute: 13 * 60 }, dataDaysSeeded: [] },
    students: [],
    schedules: {} as Record<HostelId, WeekMenu>,
    scheduleMeta: {},
    menuChanges: [],
    ratings: [],
    slots: [],
    orders: [],
    history: [],
    notifications: [],
    rewards: [],
  };
}

/** The live in-memory document. Every module reads/writes `db.data`; `save()` persists it. */
export const db: { data: DBData } = { data: emptyData() };

// ───────────── persistence: Redis (Vercel) · JSON file (local / Render) · memory (fallback) ─────────────
export interface KvClient {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<unknown>;
}
export type StoreMode = 'redis' | 'file' | 'memory';

const DB_KEY = 'messbunk:db';
const VER_KEY = 'messbunk:ver';
const CHECK_MS = 700; // re-check the (tiny) version key at most this often per instance

let kv: KvClient | null | undefined;
function getKv(): KvClient | null {
  if (kv !== undefined) return kv;
  // Vercel's Upstash integration injects either naming scheme.
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  kv = url && token ? new Redis({ url, token }) : null;
  return kv;
}
/** Test hook: inject a fake KV client (pass `undefined` to re-detect from env). */
export function setKvClient(client: KvClient | null | undefined): void {
  kv = client;
  loaded = false;
  localVer = null;
  lastCheck = 0;
}

export const storeMode = (): StoreMode => (getKv() ? 'redis' : IS_SERVERLESS ? 'memory' : 'file');

const dbFile = (): string => (process.env.DB_FILE ? path.resolve(process.env.DB_FILE) : path.resolve(import.meta.dirname, 'data', 'db.json'));

let loaded = false;
let localVer: string | null = null;
let lastCheck = 0;
const newVersion = (): string => `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Bring `db.data` up to date. Cheap on the hot path: one tiny GET, and the full document only if another instance wrote. */
export async function refreshDb(): Promise<void> {
  const mode = storeMode();
  if (mode === 'memory') {
    loaded = true;
    return;
  }
  if (mode === 'file') {
    if (loaded) return;
    loaded = true;
    try {
      db.data = JSON.parse(fs.readFileSync(dbFile(), 'utf8')) as DBData;
    } catch {
      /* first run: nothing saved yet */
    }
    return;
  }
  const client = getKv() as KvClient;
  const now = Date.now();
  if (loaded && now - lastCheck < CHECK_MS) return;
  const ver = await client.get<string>(VER_KEY);
  lastCheck = now;
  const verStr = ver === null ? null : String(ver);
  if (loaded && verStr === localVer) return;
  const doc = await client.get<DBData>(DB_KEY);
  if (doc) {
    db.data = doc;
    localVer = verStr;
  }
  loaded = true;
}

export async function save(): Promise<void> {
  const mode = storeMode();
  if (mode === 'memory') return;
  if (mode === 'file') {
    const file = dbFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db.data));
    fs.renameSync(tmp, file);
    return;
  }
  const client = getKv() as KvClient;
  const ver = newVersion();
  await client.set(DB_KEY, db.data); // document first, then the version readers poll
  await client.set(VER_KEY, ver);
  localVer = ver;
  lastCheck = Date.now();
}

export function resetData(fresh: DBData): void {
  // Mutate in place so all references to db.data stay valid.
  const d = db.data;
  Object.keys(d).forEach((k) => delete (d as unknown as Record<string, unknown>)[k]);
  Object.assign(d, fresh);
}

let counter = 0;
export function uid(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}
