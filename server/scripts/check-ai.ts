// Usage: npm run ai:check
// Verifies the configured Groq model IDs exist for your key and runs one tiny text call.
import path from 'node:path';
import dotenv from 'dotenv';
import Groq from 'groq-sdk';
import { aiConfig, generateSlotNudge } from '../ai.js';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../.env') });

const cfg = aiConfig();
console.log(`Mode: ${cfg.mode}\nVision model: ${cfg.visionModel}\nText model:   ${cfg.textModel}`);

if (cfg.mode === 'mock') {
  console.log('\nGROQ_API_KEY is empty → app runs in mock mode. Add the key to .env to go live.');
  process.exit(0);
}

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const list = await groq.models.list();
const ids = new Set(list.data.map((m) => m.id));
for (const [label, id] of [
  ['vision', cfg.visionModel],
  ['text', cfg.textModel],
] as const) {
  console.log(`${ids.has(id) ? '✔' : '✘'} ${label} model "${id}" ${ids.has(id) ? 'is available' : 'NOT found for this key'}`);
}
if (![...ids].some((id) => id === cfg.visionModel)) {
  console.log('\nAvailable models:\n  ' + [...ids].sort().join('\n  '));
}
const nudge = await generateSlotNudge({ hostel: 'Boys Hostel 2', dishes: ['Lauki', 'Dal'], messScore: 2.3, joined: 14, cutoff: '6:30 PM' });
console.log(`\nSample nudge (${nudge.source}): ${nudge.data}`);
