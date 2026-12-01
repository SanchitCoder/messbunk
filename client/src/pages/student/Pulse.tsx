import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Camera, CheckCircle2, ImagePlus, Sparkles, Users } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { WEEKDAYS, type MealName, type TodayMenuDTO, type Weekday, type WeekMenu } from '@shared/types';
import { Button, Card, Chip, Skeleton, cx } from '../../components/ui';
import { api, bump, errMsg } from '../../lib/api';
import { useApp } from '../../lib/app';
import { usePoll } from '../../lib/hooks';
import { fileToResizedBase64, makeSampleMenuImage } from '../../lib/image';
import { useStudent } from './ctx';

const MEALS: MealName[] = ['breakfast', 'lunch', 'dinner'];

interface Picked {
  base64: string;
  previewUrl: string;
}

function ImagePicker({ kind, busy, onPicked }: { kind: 'weekly' | 'today'; busy: boolean; onPicked: (p: Picked) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const { toast } = useApp();
  return (
    <div className="space-y-2">
      <input
        ref={ref}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            onPicked(await fileToResizedBase64(f));
          } catch (err) {
            toast(errMsg(err), 'error');
          }
        }}
      />
      <button
        onClick={() => ref.current?.click()}
        disabled={busy}
        className="flex w-full flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed border-brand/50 bg-brand-soft/50 px-4 py-6 text-center transition hover:bg-brand-soft disabled:opacity-50"
      >
        <Camera className="h-8 w-8 text-brand" />
        <span className="font-semibold">{kind === 'weekly' ? 'Photograph the weekly menu chart' : 'Photograph today’s menu board'}</span>
        <span className="text-xs text-ink-3">Resized to ≤1280px before upload</span>
      </button>
      <button
        onClick={() => onPicked(makeSampleMenuImage(kind))}
        disabled={busy}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-sm font-semibold text-brand-dark hover:bg-brand-soft/60 disabled:opacity-50"
      >
        <ImagePlus className="h-4 w-4" /> No photo handy? Use a sample chart
      </button>
    </div>
  );
}

type Draft = Record<Weekday, Record<MealName, string>>;
const toDraft = (menu: WeekMenu): Draft => {
  const d = {} as Draft;
  for (const w of WEEKDAYS) d[w] = { breakfast: menu[w].breakfast.join(', '), lunch: menu[w].lunch.join(', '), dinner: menu[w].dinner.join(', ') };
  return d;
};
const fromDraft = (d: Draft): WeekMenu => {
  const out = {} as WeekMenu;
  const split = (s: string): string[] =>
    s
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
  for (const w of WEEKDAYS) out[w] = { breakfast: split(d[w].breakfast), lunch: split(d[w].lunch), dinner: split(d[w].dinner) };
  return out;
};

function WeeklyTab() {
  const { student, hostel } = useStudent();
  const { toast, clock } = useApp();
  const current = usePoll<{ schedule: WeekMenu; updatedBy: string | null }>(`/menu/weekly?hostelId=${student.hostelId}`);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [source, setSource] = useState<'groq' | 'mock' | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);

  const onPicked = async (p: Picked): Promise<void> => {
    setPicked(p);
    setDraft(null);
    setSaved(null);
    setExtracting(true);
    try {
      const r = await api.post<{ menu: WeekMenu; source: 'groq' | 'mock' }>('/menu/weekly/extract', { imageBase64: p.base64 });
      setDraft(toDraft(r.menu));
      setSource(r.source);
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setExtracting(false);
    }
  };

  const save = async (): Promise<void> => {
    if (!draft) return;
    setSaving(true);
    try {
      const r = await api.post<{ hostelName: string; reward: number }>('/menu/weekly', { studentId: student.id, hostelId: student.hostelId, menu: fromDraft(draft) });
      setSaved(`Saved for all of ${r.hostelName}`);
      toast(r.reward ? `Saved for all of ${r.hostelName} · +₹${r.reward} Swiggy Money` : `Saved for all of ${r.hostelName}`);
      setDraft(null);
      setPicked(null);
      bump();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  const today = clock?.weekday;
  const sched = current.data?.schedule;
  return (
    <div className="space-y-4">
      <Card>
        <h3 className="font-display text-lg font-bold">Upload weekly menu chart</h3>
        <p className="mb-3 mt-0.5 text-sm text-ink-3">AI reads the chart. You review it, and it becomes the default schedule for your whole hostel.</p>
        {!picked && <ImagePicker kind="weekly" busy={extracting} onPicked={(p) => void onPicked(p)} />}
        {picked && (
          <div className="space-y-3">
            <img src={picked.previewUrl} alt="Uploaded menu chart" className="max-h-40 w-full rounded-2xl border border-ink/10 object-cover object-top" />
            {extracting && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-brand-dark">
                  <Sparkles className="h-4 w-4 animate-pulse" /> AI is reading the menu…
                </div>
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-4/5" />
              </div>
            )}
            {draft && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold">Review &amp; fix anything wrong</div>
                  <Chip tone={source === 'groq' ? 'green' : 'neutral'}>{source === 'groq' ? 'Read by Groq AI' : 'AI mock mode'}</Chip>
                </div>
                <div className="space-y-2.5">
                  {WEEKDAYS.map((w) => (
                    <div key={w} className="rounded-2xl bg-cream p-2.5">
                      <div className="mb-1 text-xs font-bold uppercase tracking-wide text-ink-2">{w}</div>
                      <div className="space-y-1.5">
                        {MEALS.map((m) => (
                          <label key={m} className="flex items-center gap-2">
                            <span className="w-[62px] shrink-0 text-[11px] font-semibold uppercase text-ink-3">{m === 'breakfast' ? 'Brkfst' : m}</span>
                            <input
                              value={draft[w][m]}
                              onChange={(e) => setDraft({ ...draft, [w]: { ...draft[w], [m]: e.target.value } })}
                              className="min-w-0 flex-1 rounded-lg border border-transparent bg-white px-2.5 py-1.5 text-[13px] font-medium outline-none focus:border-brand"
                              aria-label={`${w} ${m}`}
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <Button block loading={saving} onClick={() => void save()}>
                  Save as {hostel?.name} default schedule
                </Button>
                <Button
                  block
                  variant="ghost"
                  onClick={() => {
                    setDraft(null);
                    setPicked(null);
                  }}
                >
                  Discard
                </Button>
              </motion.div>
            )}
          </div>
        )}
        <AnimatePresence>
          {saved && (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="mt-3 flex items-center gap-2 rounded-2xl bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-800">
              <CheckCircle2 className="h-5 w-5" /> {saved}
            </motion.div>
          )}
        </AnimatePresence>
      </Card>

      <Card>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-display text-lg font-bold">Current schedule · {hostel?.name}</h3>
        </div>
        {!sched ? (
          <Skeleton className="h-40 w-full" />
        ) : (
          <div className="divide-y divide-ink/10">
            {WEEKDAYS.map((w) => (
              <div key={w} className={cx('py-2 text-[13px]', w === today && 'rounded-xl bg-brand-soft/60 px-2')}>
                <div className="flex items-center justify-between">
                  <span className="font-bold capitalize">{w}</span>
                  {w === today && <Chip tone="brand">Today</Chip>}
                </div>
                <div className="text-ink-2">
                  <span className="font-semibold text-ink-3">Dinner:</span> {sched[w].dinner.join(', ') || '—'}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function TodayTab() {
  const { student } = useStudent();
  const { toast } = useApp();
  const menu = usePoll<TodayMenuDTO>(`/menu/today?hostelId=${student.hostelId}&studentId=${student.id}`);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [meal, setMeal] = useState<'lunch' | 'dinner'>('dinner');
  const [dishes, setDishes] = useState<string | null>(null);
  const [source, setSource] = useState<'groq' | 'mock' | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const onPicked = async (p: Picked): Promise<void> => {
    setPicked(p);
    setDishes(null);
    setExtracting(true);
    try {
      const r = await api.post<{ meal: 'lunch' | 'dinner'; dishes: string[]; source: 'groq' | 'mock' }>('/menu/extract-today', { imageBase64: p.base64 });
      setMeal(r.meal);
      setDishes(r.dishes.join(', '));
      setSource(r.source);
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setExtracting(false);
    }
  };

  const submit = async (): Promise<void> => {
    if (!dishes) return;
    setSaving(true);
    try {
      const list = dishes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const r = await api.post<{ status: string; reward: number; reports: number; needed: number }>('/menu/change', {
        studentId: student.id,
        hostelId: student.hostelId,
        meal,
        dishes: list,
      });
      if (r.status === 'matches_schedule') toast('That matches the saved schedule — no change to report', 'info');
      else if (r.status === 'verified') toast('Change verified by 3 hostel-mates ✓');
      else toast(`Change reported · ${r.reports}/${r.needed} reports${r.reward ? ` · +₹${r.reward} Swiggy Money` : ''}`);
      setPicked(null);
      setDishes(null);
      bump();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  const act = async (path: string, ok: string): Promise<void> => {
    setBusyId(path);
    try {
      await api.post(path, { studentId: student.id });
      toast(ok);
      bump();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const m = menu.data;
  return (
    <div className="space-y-4">
      <Card>
        <h3 className="font-display text-lg font-bold">Menu changed today?</h3>
        <p className="mb-3 mt-0.5 text-sm text-ink-3">Snap the board. It shows as pending until 3 different students report the same change.</p>
        {!picked && <ImagePicker kind="today" busy={extracting} onPicked={(p) => void onPicked(p)} />}
        {picked && (
          <div className="space-y-3">
            <img src={picked.previewUrl} alt="Uploaded menu board" className="max-h-36 w-full rounded-2xl border border-ink/10 object-cover" />
            {extracting && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-brand-dark">
                  <Sparkles className="h-4 w-4 animate-pulse" /> AI is reading the board…
                </div>
                <Skeleton className="h-10 w-full" />
              </div>
            )}
            {dishes !== null && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold">AI found these dishes</div>
                  <Chip tone={source === 'groq' ? 'green' : 'neutral'}>{source === 'groq' ? 'Read by Groq AI' : 'AI mock mode'}</Chip>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(['lunch', 'dinner'] as const).map((k) => (
                    <button key={k} onClick={() => setMeal(k)} className={cx('rounded-xl py-2 text-sm font-semibold capitalize', meal === k ? 'bg-ink text-white' : 'bg-stone-100')}>
                      {k}
                    </button>
                  ))}
                </div>
                <input value={dishes} onChange={(e) => setDishes(e.target.value)} aria-label="Dishes (comma separated)" className="tap w-full rounded-xl border-2 border-transparent bg-cream px-3 text-[15px] font-medium outline-none focus:border-brand" />
                <Button block loading={saving} onClick={() => void submit()}>
                  Report this change
                </Button>
                <Button block variant="ghost" onClick={() => setPicked(null)}>
                  Discard
                </Button>
              </motion.div>
            )}
          </div>
        )}
      </Card>

      <Card>
        <h3 className="font-display text-lg font-bold">Today&apos;s dinner, both versions</h3>
        {!m ? (
          <Skeleton className="mt-2 h-24 w-full" />
        ) : (
          <div className="mt-2 space-y-3">
            <div className="rounded-2xl bg-cream p-3">
              <div className="mb-1 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-ink-3">
                <span>Saved schedule</span>
                {!m.verifiedChange && <Chip tone="green">In use</Chip>}
              </div>
              <div className="font-medium">{m.defaultDishes.join(', ')}</div>
            </div>
            {m.verifiedChange && (
              <div className="rounded-2xl bg-emerald-50 p-3">
                <div className="mb-1 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-emerald-800">
                  <span>Verified change</span>
                  <Chip tone="green">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {m.verifiedChange.reports}/{m.verifiedChange.needed} · in use
                  </Chip>
                </div>
                <div className="font-medium">{m.verifiedChange.dishes.join(', ')}</div>
              </div>
            )}
            {m.pendingChanges.map((c) => (
              <div key={c.id} className="rounded-2xl border-2 border-dashed border-brand/50 bg-brand-soft/40 p-3">
                <div className="mb-1 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-brand-dark">
                  <span>Reported today · unverified</span>
                  <Chip tone="brand">
                    <Users className="h-3.5 w-3.5" /> {c.reports}/{c.needed} reports
                  </Chip>
                </div>
                <div className="font-medium">{c.dishes.join(', ')}</div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {!c.reportedByMe && (
                    <Button size="sm" variant="dark" loading={busyId === `/menu/change/${c.id}/report`} onClick={() => void act(`/menu/change/${c.id}/report`, 'Thanks — report added')}>
                      I see this too
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" loading={busyId === `/menu/change/${c.id}/simulate-reports`} onClick={() => void act(`/menu/change/${c.id}/simulate-reports`, 'Two more hostel-mates reported it')}>
                    Demo: simulate 2 more reports
                  </Button>
                </div>
              </div>
            ))}
            {!m.verifiedChange && m.pendingChanges.length === 0 && <p className="text-sm text-ink-3">No change reported today. The saved schedule is in use.</p>}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function Pulse() {
  const [tab, setTab] = useState<'weekly' | 'today'>('today');
  const { isScholar } = useStudent();
  if (isScholar) {
    return (
      <div className="p-5">
        <Link to="/student" className="text-sm font-semibold text-brand-dark">
          ← Back
        </Link>
        <p className="mt-4 text-ink-2">Day scholars don&apos;t have a mess, so there&apos;s no Mess Pulse here.</p>
      </div>
    );
  }
  return (
    <div className="space-y-4 px-4 pb-6 pt-2">
      <div className="flex items-center gap-2">
        <Link to="/student" aria-label="Back" className="rounded-full p-2 hover:bg-black/5">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="font-display text-2xl font-bold leading-tight">Mess Pulse</h1>
          <div className="text-[13px] text-ink-3">Crowd-sourced, AI-read mess menu · first upload of the day earns ₹10</div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-stone-200/70 p-1">
        {(
          [
            ['today', 'Changed today?'],
            ['weekly', 'Weekly chart'],
          ] as const
        ).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={cx('rounded-xl py-2.5 text-sm font-semibold transition', tab === k ? 'bg-white shadow-sm' : 'text-ink-3')}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'weekly' ? <WeeklyTab /> : <TodayTab />}
      <p className="text-center text-[11px] text-ink-3">Photos are resized on your device and sent to our server. The AI key never reaches your browser.</p>
    </div>
  );
}
