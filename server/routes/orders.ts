import { Router } from 'express';
import { z } from 'zod';
import type { OrderDTO } from '../../shared/types.js';
import { db, save } from '../db.js';
import { HttpError, notFound, parse } from '../http.js';
import {
  cancelOrder,
  clockDTO,
  clockNow,
  createOrder,
  afterWrite,
  ensureNudges,
  getSlot,
  getStudent,
  notificationsFor,
  orderDTO,
  processCutoff,
  setClock,
  slotDTO,
  switchToNormalDelivery,
} from '../logic.js';

export const ordersRouter = Router();

const idQuery = (v: unknown): string => {
  if (typeof v !== 'string' || !v) throw new HttpError(400, 'studentId is required');
  return v;
};

ordersRouter.get('/slots', (req, res) => {
  const student = getStudent(idQuery(req.query.studentId));
  const { day } = clockNow();
  const slots = db.data.slots
    .filter((s) => s.day === day && s.hostelId === student.hostelId)
    .sort((a, b) => a.slotMin - b.slotMin)
    .map((s) => slotDTO(s, student.id));
  res.json({ clock: clockDTO(), slots });
});

const orderBody = z.object({
  studentId: z.string(),
  slotId: z.string(),
  items: z
    .array(z.object({ comboId: z.string(), qty: z.number().int().min(1).max(5) }))
    .min(1, 'Add at least one combo')
    .max(8),
});

ordersRouter.post('/orders', async (req, res) => {
  const body = parse(orderBody, req.body);
  const student = getStudent(body.studentId);
  const slot = getSlot(body.slotId);
  const order = createOrder(student, slot, body.items, false);
  await save();
  await afterWrite(ensureNudges());
  res.status(201).json({ order: orderDTO(order) });
});

ordersRouter.get('/orders', (req, res) => {
  const student = getStudent(idQuery(req.query.studentId));
  const orders: OrderDTO[] = db.data.orders
    .filter((o) => o.studentId === student.id)
    .sort((a, b) => b.day - a.day || b.createdMin - a.createdMin)
    .map(orderDTO);
  res.json({ clock: clockDTO(), orders });
});

function ownOrder(id: string, studentId: string) {
  const order = db.data.orders.find((o) => o.id === id) ?? notFound('Order');
  if (order.studentId !== studentId) throw new HttpError(403, 'This is not your order');
  return order;
}

const decisionBody = z.object({ studentId: z.string(), action: z.enum(['normal', 'cancel']) });
ordersRouter.post('/orders/:id/decision', async (req, res) => {
  const body = parse(decisionBody, req.body);
  const order = ownOrder(req.params.id, body.studentId);
  if (body.action === 'normal') switchToNormalDelivery(order);
  else cancelOrder(order);
  await save();
  res.json({ order: orderDTO(order) });
});

ordersRouter.delete('/orders/:id', async (req, res) => {
  const order = ownOrder(req.params.id, idQuery(req.query.studentId));
  cancelOrder(order);
  await save();
  res.json({ order: orderDTO(order) });
});

// Demo / ops: close ordering for a slot right now.
ordersRouter.post('/slots/:id/cutoff', async (req, res) => {
  const slot = getSlot(req.params.id);
  const clock = clockNow();
  if (slot.phase === 'collecting') {
    if (clock.day < slot.day || (clock.day === slot.day && clock.minute < slot.cutoffMin)) {
      await setClock(slot.day, slot.cutoffMin);
    } else {
      processCutoff(slot);
      await save();
    }
  }
  res.json({ slot: slotDTO(slot, null) });
});

ordersRouter.get('/notifications', (req, res) => {
  res.json({ notifications: notificationsFor(getStudent(idQuery(req.query.studentId))) });
});

ordersRouter.post('/notifications/:id/read', async (req, res) => {
  const { studentId } = parse(z.object({ studentId: z.string() }), req.body);
  const n = db.data.notifications.find((x) => x.id === req.params.id) ?? notFound('Notification');
  if (!n.readBy.includes(studentId)) n.readBy.push(studentId);
  await save();
  res.json({ ok: true });
});
