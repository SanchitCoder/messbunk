import path from 'node:path';
import dotenv from 'dotenv';

// Load .env from the repo root (works whether started from root or /server).
dotenv.config({ path: path.resolve(import.meta.dirname, '../.env') });

import cors from 'cors';
import express from 'express';
import { aiConfig } from './ai';
import { SEED_VERSION, db, openDb, save } from './db';
import { errorHandler } from './http';
import { ensureNudges, reconcile } from './logic';
import { authRouter } from './routes/auth';
import { demoRouter } from './routes/demo';
import { menuRouter } from './routes/menu';
import { opsRouter } from './routes/ops';
import { ratingsRouter } from './routes/ratings';
import { ordersRouter } from './routes/orders';
import { restaurantRouter } from './routes/restaurant';
import { riderRouter } from './routes/rider';
import { seedDatabase } from './seed';

const PORT = Number(process.env.PORT) || 3001;

async function main(): Promise<void> {
  await openDb();
  if (db.data.meta.seedVersion !== SEED_VERSION) {
    console.log('[db] seeding simulated campus data…');
    await seedDatabase();
  }
  reconcile();
  await save();
  void ensureNudges();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '15mb' }));
  app.use('/api', authRouter, menuRouter, ratingsRouter, ordersRouter, restaurantRouter, riderRouter, opsRouter, demoRouter);
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Unknown API route' });
  });
  app.use(errorHandler);

  app.listen(PORT, () => {
    const ai = aiConfig();
    console.log(`\n  MessBunk API  →  http://localhost:${PORT}`);
    console.log(`  AI mode       →  ${ai.mode === 'groq' ? `Groq live (vision: ${ai.visionModel}, text: ${ai.textModel})` : 'mock (set GROQ_API_KEY in .env to go live)'}\n`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
