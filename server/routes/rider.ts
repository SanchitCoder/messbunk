import { Router } from 'express';
import { z } from 'zod';
import type { RiderBatchDTO, RiderBatchesDTO } from '../../shared/types.js';
import { comboById, hostelById, restaurantById } from '../catalog.js';
import { db, save } from '../db.js';
import { HttpError, parse } from '../http.js';
import {
  allReady,
  batchOrders,
  clockDTO,
  clockNow,
  getSlot,
  getStudent,
  maskName,
  orderRestaurants,
  slotRestaurantIds,
  slotStatus,
} from '../logic.js';
import type { Slot } from '../../shared/types.js';

export const riderRouter = Router();

function batchDTO(slot: Slot, reveal: boolean): RiderBatchDTO {
  const orders = batchOrders(slot.id);
  const stops = slotRestaurantIds(slot).map((rid) => {
    const r = restaurantById(rid);
    const items = new Map<string, number>();
    let count = 0;
    for (const o of orders) {
      let mine = false;
      for (const it of o.items) {
        const c = comboById(it.comboId);
        if (c?.restaurantId !== rid) continue;
        mine = true;
        items.set(c.name, (items.get(c.name) ?? 0) + it.qty);
      }
      if (mine) count += 1;
    }
    return {
      restaurantId: rid,
      name: r?.name ?? rid,
      emoji: r?.emoji ?? '🍽️',
      ready: slot.readyRestaurants.includes(rid),
      orderCount: count,
      items: [...items].map(([name, qty]) => ({ name, qty })),
    };
  });
  return {
    slotId: slot.id,
    hostelName: hostelById(slot.hostelId)?.name ?? slot.hostelId,
    slotLabel: slot.label,
    point: slot.point,
    slotMin: slot.slotMin,
    readyByMin: slot.readyByMin,
    status: slotStatus(slot),
    riderName: slot.riderName,
    orderCount: orders.length,
    collectedCount: orders.filter((o) => o.status === 'collected').length,
    pickedUpMin: slot.pickedUpMin,
    arrivedMin: slot.arrivedMin,
    stops,
    orders: orders.map((o) => ({
      id: o.id,
      maskedName: maskName(db.data.students.find((s) => s.id === o.studentId)?.name ?? 'Student'),
      summary: o.items.map((it) => `${it.qty}× ${comboById(it.comboId)?.name ?? it.comboId}`).join(', '),
      collected: o.status === 'collected',
      collectedMin: o.collectedMin,
      code: reveal ? o.code : null,
    })),
  };
}

riderRouter.get('/rider/batches', (req, res) => {
  const reveal = req.query.reveal === '1';
  const { day } = clockNow();
  const batches = db.data.slots
    .filter((s) => s.day === day && s.phase === 'confirmed')
    .sort((a, b) => a.slotMin - b.slotMin)
    .map((s) => batchDTO(s, reveal));
  const body: RiderBatchesDTO = { clock: clockDTO(), batches };
  res.json(body);
});

const confirmedSlot = (id: string): Slot => {
  const slot = getSlot(id);
  if (slot.phase !== 'confirmed') throw new HttpError(409, 'This slot is not a confirmed batch');
  return slot;
};

riderRouter.post('/rider/batches/:slotId/picked-up', async (req, res) => {
  const slot = confirmedSlot(req.params.slotId);
  if (slot.pickedUpMin !== null) throw new HttpError(409, 'Batch already picked up');
  if (!allReady(slot)) {
    const waiting = slotRestaurantIds(slot)
      .filter((r) => !slot.readyRestaurants.includes(r))
      .map((r) => restaurantById(r)?.name ?? r);
    throw new HttpError(409, `Waiting for ${waiting.join(', ')} to mark the batch ready`);
  }
  slot.pickedUpMin = clockNow().minute;
  await save();
  res.json({ batch: batchDTO(slot, false) });
});

riderRouter.post('/rider/batches/:slotId/arrived', async (req, res) => {
  const slot = confirmedSlot(req.params.slotId);
  if (slot.pickedUpMin === null) throw new HttpError(409, 'Pick up the batch first');
  if (slot.arrivedMin !== null) throw new HttpError(409, 'Already marked arrived');
  slot.arrivedMin = clockNow().minute;
  await save();
  res.json({ batch: batchDTO(slot, false) });
});

const verifyBody = z.object({
  slotId: z.string(),
  code: z.string().regex(/^\d{4}$/, 'Enter the 4-digit code'),
  orderId: z.string().optional(),
});

riderRouter.post('/rider/verify-code', async (req, res) => {
  const body = parse(verifyBody, req.body);
  const slot = confirmedSlot(body.slotId);
  if (slot.arrivedMin === null) throw new HttpError(409, 'Mark "Arrived at gate" before handing over orders');
  const orders = batchOrders(slot.id);
  const order = body.orderId ? orders.find((o) => o.id === body.orderId) : orders.find((o) => o.code === body.code);
  if (!order || order.code !== body.code) throw new HttpError(422, 'Wrong code — ask the student to check the app');
  if (order.status === 'collected') throw new HttpError(409, 'Already collected');
  order.status = 'collected';
  order.collectedMin = clockNow().minute;
  if (orders.every((o) => o.status === 'collected')) slot.completedMin = clockNow().minute;
  await save();
  const student = getStudent(order.studentId);
  res.json({ ok: true, orderId: order.id, maskedName: maskName(student.name), batch: batchDTO(slot, false), restaurants: orderRestaurants(order) });
});
