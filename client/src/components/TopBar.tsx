import { AnimatePresence, motion } from 'framer-motion';
import { Bike, ChefHat, Clock3, Columns3, LayoutDashboard, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useApp } from '../lib/app';
import { DemoClockPanel } from './DemoClock';
import { Logo, cx } from './ui';

const ROLES = [
  { to: '/student', label: 'Student', icon: Smartphone },
  { to: '/restaurant', label: 'Restaurant', icon: ChefHat },
  { to: '/rider', label: 'Rider', icon: Bike },
  { to: '/ops', label: 'Ops', icon: LayoutDashboard },
  { to: '/split', label: 'Live split', icon: Columns3 },
];

export function TopBar() {
  const { config, clock, studentId, setStudentId, setOnboardedId, serverDown } = useApp();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const live = config?.aiMode === 'groq';

  return (
    <header className="sticky top-0 z-40 border-b border-ink/10 bg-white">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-6 gap-y-1 px-4">
        <div className="py-2.5">
          <Logo />
        </div>
        <nav className="order-3 -mb-px flex w-full items-stretch gap-1 overflow-x-auto scroll-hide md:order-none md:w-auto md:flex-1" aria-label="Role switcher">
          {ROLES.map((r) => (
            <NavLink
              key={r.to}
              to={r.to}
              className={({ isActive }) =>
                cx(
                  'flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-3.5 text-sm font-semibold transition-colors',
                  isActive ? 'border-brand text-ink' : 'border-transparent text-ink-3 hover:text-ink',
                )
              }
            >
              <r.icon className="h-4 w-4" />
              {r.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 py-2 md:ml-0">
          {pathname.startsWith('/student') && studentId && (
            <select
              aria-label="Demo persona"
              value={studentId === 'stu-scholar' ? 'stu-scholar' : studentId === 'stu-demo' ? 'stu-demo' : 'other'}
              onChange={(e) => {
                if (e.target.value === 'other') return;
                setStudentId(e.target.value);
                setOnboardedId(e.target.value);
              }}
              className="hidden rounded-lg border border-ink/20 bg-white px-2 py-1.5 text-xs font-semibold lg:block"
            >
              <option value="stu-demo">Demo Student · BH2</option>
              <option value="stu-scholar">Demo Scholar · Day scholar</option>
              <option value="other" disabled>
                Your own account
              </option>
            </select>
          )}
          <span
            className="flex items-center gap-1.5 rounded-lg border border-ink/15 px-2.5 py-1.5 text-xs font-semibold text-ink-2"
            title={live ? `Vision: ${config?.visionModel} · Text: ${config?.textModel}` : 'GROQ_API_KEY is empty. Realistic mock AI responses are used.'}
          >
            <span className={cx('h-2 w-2 rounded-full', serverDown ? 'bg-red-500' : live ? 'bg-emerald-500' : 'bg-amber-500')} />
            {serverDown ? 'API offline' : live ? 'AI: Groq live' : 'AI: mock mode'}
          </span>
          <div className="relative">
            <button
              onClick={() => setOpen((o) => !o)}
              className="flex items-center gap-2 rounded-lg bg-ink px-3 py-1.5 text-sm font-semibold text-white hover:bg-black"
              aria-expanded={open}
            >
              <Clock3 className="h-4 w-4 text-brand" />
              <span className="hidden 2xl:inline">Demo clock ·</span> {clock?.label ?? '…'}
            </button>
            <AnimatePresence>
              {open && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                  className="absolute right-0 top-full z-50 mt-2 w-[min(92vw,560px)]"
                >
                  <DemoClockPanel className="shadow-xl" />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
}
