import { Router } from 'express';
import { opsMetrics, predictions, slotCsv } from '../analytics.js';

export const opsRouter = Router();

opsRouter.get('/ops/metrics', (_req, res) => {
  res.json(opsMetrics());
});

opsRouter.get('/ops/predictions', async (_req, res) => {
  res.json(await predictions());
});

opsRouter.get('/ops/export.csv', (_req, res) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="messbunk-slot-data.csv"');
  res.send(slotCsv());
});
