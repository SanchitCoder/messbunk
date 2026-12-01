import path from 'node:path';
import dotenv from 'dotenv';

// Load .env from the repo root (works whether started from root or /server).
dotenv.config({ path: path.resolve(import.meta.dirname, '../.env') });

import { aiConfig } from './ai.js';
import { createApp } from './app.js';
import { ensureReady } from './bootstrap.js';
import { save, storeMode } from './db.js';
import { ensureNudges, reconcile } from './logic.js';

const PORT = Number(process.env.PORT) || 3001;

async function main(): Promise<void> {
  await ensureReady();
  reconcile();
  await save();
  void ensureNudges();

  const app = createApp({ staticDir: path.resolve(import.meta.dirname, '../client/dist') });
  app.listen(PORT, () => {
    const ai = aiConfig();
    console.log(`\n  MessBunk API  →  http://localhost:${PORT}`);
    console.log(`  Storage       →  ${storeMode()}`);
    console.log(`  AI mode       →  ${ai.mode === 'groq' ? `Groq live (vision: ${ai.visionModel}, text: ${ai.textModel})` : 'mock (set GROQ_API_KEY in .env to go live)'}\n`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
