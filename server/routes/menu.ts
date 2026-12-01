import { Router } from 'express';
import { z } from 'zod';
import { REPORTS_TO_VERIFY } from '../../shared/constants.js';
import type { HostelId, WeekMenu } from '../../shared/types.js';
import { aiConfig, extractTodaysMeal, extractWeeklyMenu, weekSchema } from '../ai.js';
import { HOSTELS, hostelById } from '../catalog.js';
import { db, save } from '../db.js';
import { HttpError, notFound, parse } from '../http.js';
import {
  awardFirstUpload,
  clockNow,
  afterWrite,
  ensureNudges,
  ensureBots,
  getStudent,
  refreshVerification,
  submitMenuChange,
  todayMenuDTO,
} from '../logic.js';

export const menuRouter = Router();

const hostelIdSchema = z.enum(HOSTELS.map((h) => h.id) as [HostelId, ...HostelId[]]);
const imageBody = z.object({ imageBase64: z.string().min(100, 'Image looks empty').max(12_000_000, 'Image too large') });

function mustBeHostelMember(studentId: string, hostelId: HostelId) {
  const s = getStudent(studentId);
  if (hostelId === 'ab') throw new HttpError(400, 'Day scholars have no mess menu');
  if (s.hostelId !== hostelId) throw new HttpError(403, `Only ${hostelById(hostelId)?.name} residents can update this menu`);
  return s;
}

menuRouter.get('/menu/weekly', (req, res) => {
  const hostelId = parse(hostelIdSchema, req.query.hostelId);
  const meta = db.data.scheduleMeta[hostelId];
  res.json({ hostelId, schedule: db.data.schedules[hostelId], updatedBy: meta?.updatedBy ?? null });
});

// photo → AI → editable review table (nothing saved yet)
menuRouter.post('/menu/weekly/extract', async (req, res) => {
  const { imageBase64 } = parse(imageBody, req.body);
  const result = await extractWeeklyMenu(imageBase64);
  res.json({ menu: result.data, source: result.source });
});

const saveWeeklyBody = z.object({ studentId: z.string(), hostelId: hostelIdSchema, menu: weekSchema });
menuRouter.post('/menu/weekly', async (req, res) => {
  const body = parse(saveWeeklyBody, req.body);
  mustBeHostelMember(body.studentId, body.hostelId);
  db.data.schedules[body.hostelId] = body.menu as WeekMenu;
  db.data.scheduleMeta[body.hostelId] = { updatedBy: body.studentId, day: clockNow().day };
  const reward = awardFirstUpload(body.studentId, body.hostelId);
  await save();
  res.json({ saved: true, hostelName: hostelById(body.hostelId)?.name, reward });
});

menuRouter.get('/menu/today', (req, res) => {
  const hostelId = parse(hostelIdSchema, req.query.hostelId);
  const studentId = typeof req.query.studentId === 'string' ? req.query.studentId : null;
  if (hostelId === 'ab') throw new HttpError(400, 'Day scholars have no mess menu');
  res.json(todayMenuDTO(hostelId, studentId));
});

menuRouter.post('/menu/extract-today', async (req, res) => {
  const { imageBase64 } = parse(imageBody, req.body);
  const result = await extractTodaysMeal(imageBase64);
  res.json({ meal: result.data.meal, dishes: result.data.dishes, source: result.source });
});

const changeBody = z.object({
  studentId: z.string(),
  hostelId: hostelIdSchema,
  meal: z.enum(['lunch', 'dinner']),
  dishes: z
    .array(z.string().trim().min(1).max(40))
    .min(1, 'Add at least one dish')
    .max(10),
});
menuRouter.post('/menu/change', async (req, res) => {
  const body = parse(changeBody, req.body);
  mustBeHostelMember(body.studentId, body.hostelId);
  const result = submitMenuChange(body.studentId, body.hostelId, body.meal, body.dishes);
  await save();
  await afterWrite(ensureNudges());
  res.json({
    status: result.status,
    reward: result.reward,
    changeId: result.change?.id ?? null,
    reports: result.change?.reporterIds.length ?? 0,
    needed: REPORTS_TO_VERIFY,
  });
});

const reportBody = z.object({ studentId: z.string() });
menuRouter.post('/menu/change/:id/report', async (req, res) => {
  const { studentId } = parse(reportBody, req.body);
  const change = db.data.menuChanges.find((c) => c.id === req.params.id) ?? notFound('Menu change');
  mustBeHostelMember(studentId, change.hostelId);
  if (!change.reporterIds.includes(studentId)) change.reporterIds.push(studentId);
  refreshVerification(change);
  await save();
  res.json({ reports: change.reporterIds.length, verified: change.verified });
});

// demo helper: two more hostel-mates confirm the change
menuRouter.post('/menu/change/:id/simulate-reports', async (req, res) => {
  const change = db.data.menuChanges.find((c) => c.id === req.params.id) ?? notFound('Menu change');
  const bots = ensureBots(change.hostelId, 30).filter((b) => !change.reporterIds.includes(b.id));
  let added = 0;
  for (const b of bots) {
    if (added >= 2 || change.reporterIds.length >= REPORTS_TO_VERIFY) break;
    change.reporterIds.push(b.id);
    added += 1;
  }
  refreshVerification(change);
  await save();
  res.json({ reports: change.reporterIds.length, verified: change.verified });
});

menuRouter.get('/ai/status', (_req, res) => {
  res.json(aiConfig());
});
