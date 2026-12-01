import { Router } from 'express';
import { z } from 'zod';
import type { HostelId } from '../../shared/types';
import { fmtMinute } from '../../shared/constants';
import { HOSTELS } from '../catalog';
import { db, save } from '../db';
import { HttpError, parse } from '../http';
import { clockNow, ensureNudges, getStudent, scoreFor } from '../logic';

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
  void ensureNudges();
  res.json({ ...scoreFor(body.hostelId, day), myRating: body.stars });
});
