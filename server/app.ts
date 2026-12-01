import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type Express } from 'express';
import { ensureReady } from './bootstrap.js';
import { errorHandler, rateLimit } from './http.js';
import { authRouter } from './routes/auth.js';
import { demoRouter } from './routes/demo.js';
import { menuRouter } from './routes/menu.js';
import { opsRouter } from './routes/ops.js';
import { ordersRouter } from './routes/orders.js';
import { ratingsRouter } from './routes/ratings.js';
import { restaurantRouter } from './routes/restaurant.js';
import { riderRouter } from './routes/rider.js';

/**
 * Builds the Express app. Used by:
 *  - server/index.ts (local dev, Render, any long-running host), optionally serving the built client
 *  - api/index.ts (Vercel serverless function)
 */
export function createApp(opts: { staticDir?: string } = {}): Express {
  const app = express();
  app.set('trust proxy', 1); // correct client IPs behind proxies (Vercel, Render, …)
  app.use(cors());
  app.use(express.json({ limit: '4mb' })); // Vercel functions cap request bodies at ~4.5 MB
  // Only the endpoints that call Groq's vision model are limited (10 per minute per IP, per instance).
  app.use(['/api/menu/weekly/extract', '/api/menu/extract-today'], rateLimit(10, 60_000));

  // Load the latest shared state (and seed on first run) before every API call.
  app.use('/api', async (_req, _res, next) => {
    try {
      await ensureReady();
      next();
    } catch (err) {
      next(err);
    }
  });

  app.use('/api', authRouter, menuRouter, ratingsRouter, ordersRouter, restaurantRouter, riderRouter, opsRouter, demoRouter);
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Unknown API route' });
  });

  if (opts.staticDir && fs.existsSync(path.join(opts.staticDir, 'index.html'))) {
    const dir = opts.staticDir;
    app.use(express.static(dir, { maxAge: '1h', index: false }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
      res.sendFile(path.join(dir, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
