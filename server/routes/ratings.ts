import { Router } from 'express';
import { z } from 'zod';
import type { HostelId } from '../../shared/types.js';
import { fmtMinute } from '../../shared/constants.js';
import { HOSTELS } from '../catalog.js';
import { db, save } from '../db.js';
import { HttpError, parse } from '../http.js';
import { clockNow, afterWrite,
  ensureNudges, getStudent, scoreFor } from '../logic.js';

export const ratingsRouter = Router();

const ratingBody = z.object({
  studentId: z.string(),
  hostelId: z.enum(HOSTELS.map((h) => h.id) as [HostelId, ...HostelId[]]),
  stars: z.number().int().min(1).max(5),
});

const DINNER_CUTOFF = 18 * 60 + 30;

// One vote per student per meal; editable until the dinner cutoff.
ratingsRouter.post('/ratings', async (req, res) => {
  const body = parse(ratingBody, req.body);
  const student = getStudent(body.studentId);
  if (body.hostelId === 'ab') throw new HttpError(400, 'Day scholars do not rate the mess');
  if (student.hostelId !== body.hostelId) throw new HttpError(403, 'You can only rate your own hostel mess');
  const { day, minute } = clockNow();
  if (minute >= DINNER_CUTOFF) throw new HttpError(409, `Rating closed at ${fmtMinute(DINNER_CUTOFF)}`);
  const existing = db.data.ratings.find((r) => r.studentId === student.id && r.hostelId === body.hostelId && r.day === day && r.meal === 'dinner');
  if (existing) existing.stars = body.stars;
  else db.data.ratings.push({ studentId: student.id, hostelId: body.hostelId, day, meal: 'dinner', stars: body.stars });
  await save();
  await afterWrite(ensureNudges());
  res.json({ ...scoreFor(body.hostelId, day), myRating: body.stars });
});
