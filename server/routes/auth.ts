import { Router } from 'express';
import { z } from 'zod';
import type { HostelId, Student } from '../../shared/types.js';
import { HOSTELS } from '../catalog.js';
import { db, save, uid } from '../db.js';
import { HttpError, parse } from '../http.js';
import { getStudent } from '../logic.js';

export const authRouter = Router();

const verifyBody = z
  .object({
    email: z.string().trim().toLowerCase().optional(),
    idPhotoName: z.string().trim().max(200).optional(),
    idPhotoSize: z.number().int().nonnegative().optional(),
  })
  .refine((b) => !!b.email || !!b.idPhotoName, { message: 'Enter your college email or upload your ID photo' });

// Mock "Swiggy Student Rewards" check: any @kiet.edu address or any uploaded ID photo passes.
authRouter.post('/auth/verify', async (req, res) => {
  const body = parse(verifyBody, req.body);
  let student: Student | undefined;
  if (body.email) {
    if (!/^[a-z0-9._%+-]+@kiet\.edu$/.test(body.email)) {
      throw new HttpError(422, 'Use your college email ending in @kiet.edu');
    }
    student = db.data.students.find((s) => s.email === body.email);
    if (!student) {
      student = {
        id: uid('stu'),
        name: 'New Student',
        email: body.email,
        hostelId: null,
        verified: true,
        verifiedVia: 'email',
        idPhotoName: null,
        walletInr: 0,
        bot: false,
      };
      db.data.students.push(student);
    }
    student.verified = true;
    student.verifiedVia = 'email';
  } else {
    student = {
      id: uid('stu'),
      name: 'New Student',
      email: null,
      hostelId: null,
      verified: true,
      verifiedVia: 'id',
      idPhotoName: body.idPhotoName ?? 'id.jpg', // only the file name is stored — the image itself is discarded
      walletInr: 0,
      bot: false,
    };
    db.data.students.push(student);
  }
  await save();
  res.json({ student });
});

const hostelBody = z.object({
  studentId: z.string().min(1),
  hostelId: z.enum(HOSTELS.map((h) => h.id) as [HostelId, ...HostelId[]]),
});

authRouter.post('/auth/hostel', async (req, res) => {
  const body = parse(hostelBody, req.body);
  const student = getStudent(body.studentId);
  student.hostelId = body.hostelId;
  await save();
  res.json({ student });
});

authRouter.get('/students/:id', (req, res) => {
  res.json({ student: getStudent(req.params.id) });
});
