import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { ClockDTO, ConfigDTO } from '@shared/types';
import { useLocalStorage, usePoll } from './hooks';

type ToastKind = 'success' | 'error' | 'info';
interface Toast {
  id: number;
  msg: string;
  kind: ToastKind;
}

interface AppCtx {
  config: ConfigDTO | null;
  clock: ClockDTO | null;
  serverDown: boolean;
  studentId: string | null;
  setStudentId: (id: string | null) => void;
  onboardedId: string | null;
  setOnboardedId: (id: string | null) => void;
  toast: (msg: string, kind?: ToastKind) => void;
  embed: boolean;
}

const Ctx = createContext<AppCtx | null>(null);

export function AppProvider({ children, embed }: { children: ReactNode; embed: boolean }) {
  const cfg = usePoll<ConfigDTO>('/config');
  const [studentId, setStudentId] = useLocalStorage('mb_student', null);
  const [onboardedId, setOnboardedId] = useLocalStorage('mb_onboarded', null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = useCallback((msg: string, kind: ToastKind = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, msg, kind }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  }, []);

  const value = useMemo<AppCtx>(
    () => ({
      config: cfg.data,
      clock: cfg.data?.clock ?? null,
      serverDown: !!cfg.error && !cfg.data,
      studentId,
      setStudentId,
      onboardedId,
      setOnboardedId,
      toast,
      embed,
    }),
    [cfg.data, cfg.error, studentId, setStudentId, onboardedId, setOnboardedId, toast, embed],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[100] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-5 sm:items-end">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ y: 24, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 12, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              className="pointer-events-auto flex max-w-md items-center gap-2.5 rounded-2xl bg-ink px-4 py-3 text-sm font-medium text-white shadow-2xl"
            >
              {t.kind === 'success' ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
              ) : t.kind === 'error' ? (
                <AlertTriangle className="h-5 w-5 shrink-0 text-red-400" />
              ) : (
                <Info className="h-5 w-5 shrink-0 text-sky-300" />
              )}
              <span>{t.msg}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}

export function useApp(): AppCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside AppProvider');
  return v;
}
