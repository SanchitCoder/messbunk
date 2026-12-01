import path from 'node:path';
import fs from 'node:fs';
import { JSONFilePreset } from 'lowdb/node';
import type { Low } from 'lowdb';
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
} from '../shared/types';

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
const DATA_DIR = path.resolve(import.meta.dirname, 'data');
export const DB_FILE = process.env.DB_FILE ? path.resolve(process.env.DB_FILE) : path.join(DATA_DIR, 'db.json');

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

export let db: Low<DBData>;

export async function openDb(): Promise<Low<DBData>> {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  db = await JSONFilePreset<DBData>(DB_FILE, emptyData());
  return db;
}

export const save = (): Promise<void> => db.write();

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
