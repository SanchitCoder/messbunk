import { AnimatePresence, motion } from 'framer-motion';
import { BadgeCheck, Building2, GraduationCap, IdCard, Mail, ShieldCheck } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { HostelId, Student } from '@shared/types';
import { Button, LogoMark, cx } from '../../components/ui';
import { api, errMsg } from '../../lib/api';
import { useApp } from '../../lib/app';

export default function Onboarding() {
  const { config, setStudentId, setOnboardedId, toast } = useApp();
  const navigate = useNavigate();
  const [step, setStep] = useState<'verify' | 'hostel'>('verify');
  const [method, setMethod] = useState<'email' | 'id'>('email');
  const [email, setEmail] = useState('');
  const [idFile, setIdFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [student, setStudent] = useState<Student | null>(null);
  const [picked, setPicked] = useState<HostelId | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const verify = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const body = method === 'email' ? { email: email.trim() } : { idPhotoName: idFile?.name ?? '', idPhotoSize: idFile?.size ?? 0 };
      if (method === 'email' && !email.trim()) throw new Error('Enter your college email');
      if (method === 'id' && !idFile) throw new Error('Choose a photo of your student ID');
      await new Promise((r) => setTimeout(r, 650)); // let the "checking" state breathe
      const res = await api.post<{ student: Student }>('/auth/verify', body);
      setStudent(res.student);
      setPicked(res.student.hostelId);
      setStep('hostel');
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const finish = async (): Promise<void> => {
    if (!student || !picked) return;
    setBusy(true);
    try {
      await api.post('/auth/hostel', { studentId: student.id, hostelId: picked });
      setStudentId(student.id);
      setOnboardedId(student.id);
      toast('Welcome to MessBunk');
      navigate('/student');
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const choices = config?.hostels ?? [];

  return (
    <div className="scroll-hide flex-1 overflow-y-auto">
      <div className="border-b border-ink/10 bg-white px-6 pb-6 pt-6">
        <LogoMark size={40} />
        <div className="mt-4 font-display text-3xl font-bold leading-tight">MessBunk</div>
        <p className="mt-1.5 max-w-[280px] text-[15px] text-ink-2">Skip the bad mess night. Order together, pay less, pick up at the gate.</p>
      </div>
      <div className="px-5 pb-8 pt-6">
        <AnimatePresence mode="wait">
          {step === 'verify' ? (
            <motion.div key="v" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-brand" />
                <h2 className="font-display text-xl font-bold">Verify with Swiggy Student Rewards</h2>
              </div>
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-stone-200/70 p-1">
                {(
                  [
                    ['email', 'College email', Mail],
                    ['id', 'ID photo', IdCard],
                  ] as const
                ).map(([k, label, Icon]) => (
                  <button
                    key={k}
                    onClick={() => {
                      setMethod(k);
                      setError(null);
                    }}
                    className={cx('flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold transition', method === k ? 'bg-white shadow-sm' : 'text-ink-3')}
                  >
                    <Icon className="h-4 w-4" /> {label}
                  </button>
                ))}
              </div>
              {method === 'email' ? (
                <div>
                  <label htmlFor="mb-email" className="mb-1.5 block text-sm font-semibold">
                    College email
                  </label>
                  <input
                    id="mb-email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    inputMode="email"
                    autoComplete="off"
                    placeholder="you@kiet.edu"
                    className="tap w-full rounded-2xl border-2 border-transparent bg-white px-4 text-[16px] shadow-card outline-none focus:border-brand"
                    onKeyDown={(e) => e.key === 'Enter' && void verify()}
                  />
                  <button className="mt-2 text-sm font-semibold text-brand-dark underline-offset-2 hover:underline" onClick={() => setEmail('demo@kiet.edu')}>
                    Use demo email (demo@kiet.edu)
                  </button>
                </div>
              ) : (
                <div>
                  <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => setIdFile(e.target.files?.[0] ?? null)} />
                  <button
                    onClick={() => fileRef.current?.click()}
                    className="flex w-full flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed border-ink/20 bg-white px-4 py-7 text-center transition hover:border-brand"
                  >
                    <IdCard className="h-8 w-8 text-brand" />
                    <span className="font-semibold">{idFile ? idFile.name : 'Upload your student ID photo'}</span>
                    <span className="text-xs text-ink-3">Prototype: only the file name is stored.</span>
                  </button>
                </div>
              )}
              {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
              <Button block loading={busy} onClick={() => void verify()}>
                {busy ? 'Checking Swiggy Student Rewards…' : 'Verify me'}
              </Button>
              <p className="text-center text-xs text-ink-3">Mock verification for the demo. Any @kiet.edu email or ID photo passes.</p>
            </motion.div>
          ) : (
            <motion.div key="h" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex items-center gap-2 rounded-2xl bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-800"
              >
                <BadgeCheck className="h-5 w-5" /> Verified via {student?.verifiedVia === 'id' ? 'student ID' : 'college email'}
              </motion.div>
              <h2 className="font-display text-xl font-bold">Where do you eat?</h2>
              <div className="space-y-2.5">
                {choices.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => setPicked(h.id)}
                    className={cx(
                      'flex w-full items-center gap-3 rounded-2xl border-2 bg-white p-3.5 text-left shadow-card transition active:scale-[.99]',
                      picked === h.id ? 'border-brand' : 'border-transparent',
                    )}
                  >
                    <div className={cx('flex h-11 w-11 items-center justify-center rounded-xl', h.kind === 'academic' ? 'bg-sky-100 text-sky-700' : 'bg-brand-soft text-brand-dark')}>
                      {h.kind === 'academic' ? <GraduationCap className="h-6 w-6" /> : <Building2 className="h-6 w-6" />}
                    </div>
                    <div className="flex-1">
                      <div className="font-semibold">{h.kind === 'academic' ? 'Day scholar' : h.name}</div>
                      <div className="text-xs text-ink-3">{h.kind === 'academic' ? 'Lunch-break pickup · Academic Block Gate' : `Pickup at ${h.point}`}</div>
                    </div>
                    <div className={cx('h-5 w-5 rounded-full border-2', picked === h.id ? 'border-brand bg-brand' : 'border-stone-300')} />
                  </button>
                ))}
              </div>
              {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
              <Button block disabled={!picked} loading={busy} onClick={() => void finish()}>
                Continue
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
