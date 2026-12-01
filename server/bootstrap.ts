import { SEED_VERSION, db, refreshDb, save } from './db.js';
import { reconcile } from './logic.js';
import { seedDatabase } from './seed.js';

let seeding: Promise<void> | null = null;

/** Called before every API request: load the latest state and seed on first ever run. */
export async function ensureReady(): Promise<void> {
  await refreshDb();
  if (db.data.meta.seedVersion === SEED_VERSION) return;
  if (!seeding) {
    seeding = (async () => {
      console.log('[db] seeding simulated campus data…');
      await seedDatabase();
      reconcile();
      await save();
    })().finally(() => {
      seeding = null;
    });
  }
  await seeding;
}
