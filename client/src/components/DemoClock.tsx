import { CalendarClock, Play, RotateCcw, Users } from 'lucide-react';
import { useState } from 'react';
import { CLOCK_PRESETS } from '@shared/constants';
import type { HostelId } from '@shared/types';
import { api, bump, errMsg } from '../lib/api';
import { useApp } from '../lib/app';
import { cx, Button } from './ui';

export function DemoClockPanel({ className }: { className?: string }) {
  const { clock, config, toast } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const [hostel, setHostel] = useState<HostelId>('bh2');
  const [confirmReset, setConfirmReset] = useState(false);

  const run = async (key: string, fn: () => Promise<string | void>): Promise<void> => {
    setBusy(key);
    try {
      const msg = await fn();
      if (msg) toast(msg);
      bump();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const setMinute = (minute: number, label: string) =>
    run(`m${minute}`, async () => {
      await api.post('/demo/clock', { minute });
      return `Demo clock → ${label}`;
    });

  return (
    <div className={cx('rounded-3xl bg-white p-4 shadow-card', className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-5 w-5 text-brand" />
          <div>
            <div className="font-display text-base font-bold leading-none">Demo clock</div>
            <div className="text-xs text-ink-3">All slots, cutoffs &amp; nudges use this simulated time</div>
          </div>
        </div>
        <div className="rounded-xl bg-ink px-3 py-1.5 text-sm font-semibold text-white">{clock?.label ?? '…'}</div>
      </div>

      <div className="flex flex-wrap gap-2">
        {CLOCK_PRESETS.filter((p) => p.group === 'hostel').map((p) => (
          <button
            key={p.label}
            onClick={() => setMinute(p.minute, p.label)}
            disabled={busy !== null}
            className={cx(
              'rounded-xl border px-3 py-2 text-sm font-semibold transition active:scale-95 disabled:opacity-50',
              clock?.minute === p.minute ? 'border-brand bg-brand text-white' : 'border-ink/15 bg-cream hover:border-brand',
            )}
          >
            {p.label}
          </button>
        ))}
        <button
          onClick={() => run('next', async () => {
            await api.post('/demo/clock', { nextDay: true });
            return 'New simulated day — 8:00 AM';
          })}
          disabled={busy !== null}
          className="rounded-xl border border-ink bg-ink px-3 py-2 text-sm font-semibold text-white transition active:scale-95 disabled:opacity-50"
        >
          Next day ▸
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-3">Day scholars</span>
        {CLOCK_PRESETS.filter((p) => p.group === 'scholar').map((p) => (
          <button
            key={p.label}
            onClick={() => setMinute(p.minute, p.label)}
            disabled={busy !== null}
            className={cx(
              'rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 disabled:opacity-50',
              clock?.minute === p.minute ? 'border-brand bg-brand text-white' : 'border-ink/15 bg-cream hover:border-brand',
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed border-ink/15 pt-3">
        <select
          value={hostel}
          onChange={(e) => setHostel(e.target.value as HostelId)}
          className="rounded-xl border border-ink/15 bg-cream px-2.5 py-2 text-sm font-medium"
          aria-label="Hostel to simulate"
        >
          {config?.hostels.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          variant="soft"
          loading={busy === 'sim'}
          onClick={() =>
            run('sim', async () => {
              const r = await api.post<{ added: number; total: number }>('/demo/simulate-orders', { hostelId: hostel, count: 20 });
              return `${r.added} hostel-mates ordered · ${r.total} in the slot now`;
            })
          }
        >
          <Users className="h-4 w-4" /> Simulate 20 hostel-mates ordering
        </Button>
        <Button
          size="sm"
          variant="ghost"
          loading={busy === 'campus'}
          onClick={() =>
            run('campus', async () => {
              await api.post('/demo/simulate-campus');
              return 'Campus-wide demand simulated for all open slots';
            })
          }
        >
          <Play className="h-4 w-4" /> Fill all open slots
        </Button>
        <div className="ml-auto">
          {confirmReset ? (
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="danger"
                loading={busy === 'reset'}
                onClick={() =>
                  run('reset', async () => {
                    await api.post('/demo/reset');
                    setConfirmReset(false);
                    return 'Demo reset to 1:00 PM on day 1';
                  })
                }
              >
                Yes, reset
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmReset(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setConfirmReset(true)}>
              <RotateCcw className="h-4 w-4" /> Reset demo
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
