// Vercel serverless entry. vercel.json rewrites /api/* to this function.
// State lives in Redis (Upstash) because function instances are stateless and short-lived.
import { createApp } from '../server/app.js';

export default createApp();
