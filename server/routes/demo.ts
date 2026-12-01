import { Router } from 'express';
import { z } from 'zod';
import { DAY_START_MIN, feeForCount } from '../../shared/constants.js';
import type { ConfigDTO, HostelId } from '../../shared/types.js';
import { tripCost } from '../analytics.js';
import { aiConfig } from '../ai.js';
import { HOSTELS, RESTAURANTS } from '../catalog.js';
import { db, save } from '../db.js';
import { HttpError, parse } from '../http.js';
import {
  batchOrders,
  clockDTO,
  clockNow,
  afterWrite,
  ensureNudges,
  getSlot,
  reconcile,
  scoreFor,
  setClock,
  simulateOrders,
  slotOrders,
  slotRestaurantIds,
  slotStatus,
  startNextDay,
} from '../logic.js';
import { seedDatabase } from '../seed.js';

export const demoRouter = Router();

export function configDTO(): ConfigDTO {
  const ai = aiConfig();
  return {
    aiMode: ai.mode,
    visionModel: ai.visionModel,
    textModel: ai.textModel,
    tripCostInr: tripCost(),
    hostels: HOSTELS,
    restaurants: RESTAURANTS,
    clock: clockDTO(),
  };
}

demoRouter.get('/health', (_req, res) => {
  res.json({ ok: true, aiMode: aiConfig().mode });
});

demoRouter.get('/config', (_req, res) => {
  res.json(configDTO());
});

demoRouter.get('/demo/clock', (_req, res) => {
  res.json({ clock: clockDTO() });
});

const clockBody = z.union([z.object({ minute: z.number().int().min(0).max(1439) }), z.object({ nextDay: z.literal(true) })]);
demoRouter.post('/demo/clock', async (req, res) => {
  const body = parse(clockBody, req.body);
  if ('nextDay' in body) {
    await startNextDay();
  } else {
    const now = clockNow();
    if (body.minute < now.minute) {
      throw new HttpError(409, 'The demo clock only moves forward. Use "Next day" or "Reset demo" to go back.');
    }
    await setClock(now.day, body.minute);
  }
  res.json({ clock: clockDTO() });
});

const simBody = z.object({
  hostelId: z.enum(HOSTELS.map((h) => h.id) as [HostelId, ...HostelId[]]),
  count: z.number().int().min(1).max(60).default(20),
  slotId: z.string().optional(),
});
demoRouter.post('/demo/simulate-orders', async (req, res) => {
  const body = parse(simBody, req.body);
  const { day } = clockNow();
  const candidates = db.data.slots
    .filter((s) => s.day === day && s.hostelId === body.hostelId && slotStatus(s) === 'open')
    .sort((a, b) => a.cutoffMin - b.cutoffMin);
  const slot = body.slotId ? getSlot(body.slotId) : candidates[0];
  if (!slot) throw new HttpError(409, 'No slot is open for ordering right now. Move the demo clock to 5:00 PM first.');
  if (slotStatus(slot) !== 'open') throw new HttpError(409, 'That slot is not open for ordering');
  const added = simulateOrders(slot, body.count);
  await save();
  res.json({ added, slotId: slot.id, total: batchOrders(slot.id).length });
});

// Ops: fill every open slot on campus with demand that follows tonight's Mess Score.
demoRouter.post('/demo/simulate-campus', async (_req, res) => {
  const { day } = clockNow();
  const results: { slotId: string; added: number }[] = [];
  for (const slot of db.data.slots.filter((s) => s.day === day && slotStatus(s) === 'open')) {
    const host = HOSTELS.find((h) => h.id === slot.hostelId);
    if (!host) continue;
    const { score } = scoreFor(slot.hostelId, day);
    let target: number;
    if (slot.kind === 'lunch') target = 14 + Math.floor(Math.random() * 8);
    else {
      const demand = host.residents * (0.3 - 0.065 * (score ?? 3.2));
      target = Math.round((slot.kind === 'late' ? demand * 0.5 : demand) + (Math.random() * 4 - 2));
    }
    const need = Math.max(0, Math.min(45, target) - batchOrders(slot.id).length);
    if (need > 0) results.push({ slotId: slot.id, added: simulateOrders(slot, need) });
  }
  await save();
  res.json({ results });
});

const collectBody = z.object({ slotId: z.string() });
// Demo helper: bots collect their orders so you don't have to type 20 codes on camera.
demoRouter.post('/demo/collect-bots', async (req, res) => {
  const { slotId } = parse(collectBody, req.body);
  const slot = getSlot(slotId);
  if (slot.arrivedMin === null) throw new HttpError(409, 'Mark "Arrived at gate" first');
  let n = 0;
  for (const o of slotOrders(slot.id)) {
    const student = db.data.students.find((s) => s.id === o.studentId);
    if (student?.bot && o.status === 'confirmed') {
      o.status = 'collected';
      o.collectedMin = clockNow().minute + 1 + (n % 7);
      n += 1;
    }
  }
  if (batchOrders(slot.id).every((o) => o.status === 'collected')) slot.completedMin = clockNow().minute;
  await save();
  res.json({ collected: n });
});

// Demo helper: every restaurant in the batch marks ready.
demoRouter.post('/demo/mark-ready', async (req, res) => {
  const { slotId } = parse(collectBody, req.body);
  const slot = getSlot(slotId);
  if (slot.phase !== 'confirmed') throw new HttpError(409, 'This slot is not a confirmed batch');
  slot.readyRestaurants = slotRestaurantIds(slot);
  await save();
  res.json({ ok: true });
});

demoRouter.post('/demo/reset', async (_req, res) => {
  await seedDatabase();
  reconcile();
  await save();
  await afterWrite(ensureNudges());
  res.json({ ok: true, clock: clockDTO(), dayStartMin: DAY_START_MIN, sampleFee: feeForCount(1) });
});
