import { Router } from 'express';
import { z } from 'zod';
import type { PrepSheetDTO, RestaurantPrepDTO } from '../../shared/types.js';
import { RESTAURANTS, comboById, hostelById, restaurantById } from '../catalog.js';
import { db, save } from '../db.js';
import { HttpError, notFound, parse } from '../http.js';
import { batchOrders, clockDTO, clockNow, getSlot, slotStatus } from '../logic.js';

export const restaurantRouter = Router();

restaurantRouter.get('/restaurants', (_req, res) => {
  res.json({ restaurants: RESTAURANTS });
});

restaurantRouter.get('/restaurant/:id/prep', (req, res) => {
  const restaurant = restaurantById(req.params.id) ?? notFound('Restaurant');
  const { day } = clockNow();
  const sheets: PrepSheetDTO[] = db.data.slots
    .filter((s) => s.day === day)
    .sort((a, b) => a.slotMin - b.slotMin)
    .map((slot) => {
      const lines = new Map<string, number>();
      const combos = new Map<string, number>();
      let totalOrders = 0;
      for (const o of batchOrders(slot.id)) {
        let mine = false;
        for (const it of o.items) {
          const combo = comboById(it.comboId);
          if (!combo || combo.restaurantId !== restaurant.id) continue;
          mine = true;
          combos.set(combo.name, (combos.get(combo.name) ?? 0) + it.qty);
          for (const comp of combo.components) lines.set(comp.name, (lines.get(comp.name) ?? 0) + comp.qty * it.qty);
        }
        if (mine) totalOrders += 1;
      }
      const status = slotStatus(slot);
      return {
        slotId: slot.id,
        hostelId: slot.hostelId,
        hostelName: hostelById(slot.hostelId)?.name ?? slot.hostelId,
        slotLabel: slot.label,
        date: slot.date,
        slotMin: slot.slotMin,
        cutoffMin: slot.cutoffMin,
        readyByMin: slot.readyByMin,
        point: slot.point,
        status,
        locked: slot.phase !== 'collecting',
        totalOrders,
        lines: [...lines].map(([name, qty]) => ({ name, qty })).sort((a, b) => b.qty - a.qty),
        combos: [...combos].map(([name, qty]) => ({ name, qty })).sort((a, b) => b.qty - a.qty),
        ready: slot.readyRestaurants.includes(restaurant.id),
      };
    });
  const body: RestaurantPrepDTO = {
    restaurant: { id: restaurant.id, name: restaurant.name, emoji: restaurant.emoji },
    clock: clockDTO(),
    sheets,
  };
  res.json(body);
});

const readyBody = z.object({ slotId: z.string() });
restaurantRouter.post('/restaurant/:id/ready', async (req, res) => {
  const restaurant = restaurantById(req.params.id) ?? notFound('Restaurant');
  const { slotId } = parse(readyBody, req.body);
  const slot = getSlot(slotId);
  if (slot.phase === 'collecting') throw new HttpError(409, 'Prep sheet is still open — it locks at cutoff');
  if (slot.phase !== 'confirmed') throw new HttpError(409, 'This batch was not confirmed, nothing to prepare');
  const involved = batchOrders(slot.id).some((o) => o.items.some((it) => comboById(it.comboId)?.restaurantId === restaurant.id));
  if (!involved) throw new HttpError(409, 'No orders for this restaurant in the batch');
  if (!slot.readyRestaurants.includes(restaurant.id)) slot.readyRestaurants.push(restaurant.id);
  await save();
  res.json({ ok: true });
});
