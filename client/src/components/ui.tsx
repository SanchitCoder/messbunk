import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, Star, X } from 'lucide-react';
import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react';

export const cx = (...a: (string | false | null | undefined)[]): string => a.filter(Boolean).join(' ');

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('rounded-3xl p-4 shadow-card', !/(^|\s)!?bg-/.test(className ?? '') && 'bg-white', className)} {...rest}>
      {children}
    </div>
  );
}

type Tone = 'neutral' | 'brand' | 'green' | 'red' | 'blue' | 'dark';
const TONES: Record<Tone, string> = {
  neutral: 'bg-stone-100 text-ink-2',
  brand: 'bg-brand-soft text-brand-dark',
  green: 'bg-emerald-50 text-emerald-800',
  red: 'bg-red-50 text-red-700',
  blue: 'bg-sky-50 text-sky-800',
  dark: 'bg-ink text-white',
};

export function Chip({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold', TONES[tone], className)}>
      {children}
    </span>
  );
}

export function SimChip({ className }: { className?: string }) {
  return (
    <span
      title="Generated for the prototype. Not real student data."
      className={cx('inline-flex items-center rounded border border-ink/20 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-ink-3', className)}
    >
      Simulated data
    </span>
  );
}

interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'dark' | 'ghost' | 'soft' | 'danger';
  loading?: boolean;
  block?: boolean;
  size?: 'md' | 'sm';
}
export function Button({ variant = 'primary', loading, block, size = 'md', className, children, disabled, ...rest }: BtnProps) {
  const styles: Record<NonNullable<BtnProps['variant']>, string> = {
    primary: 'bg-brand text-white hover:bg-brand-dark',
    dark: 'bg-ink text-white hover:bg-black',
    ghost: 'bg-white text-ink border border-ink/20 hover:bg-stone-50',
    soft: 'bg-brand-soft text-brand-dark hover:bg-orange-100',
    danger: 'bg-red-600 text-white hover:bg-red-700',
  };
  return (
    <button
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-45',
        size === 'md' ? 'min-h-[44px] px-5 py-2.5 text-[15px]' : 'px-3 py-1.5 text-sm',
        block && 'w-full',
        styles[variant],
        className,
      )}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton', className)} />;
}

export function Empty({ icon, title, hint, action }: { icon: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed border-ink/20 bg-white/60 px-6 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-stone-100 text-ink-3 [&>svg]:h-5 [&>svg]:w-5">{icon}</div>
      <div className="font-display text-lg font-semibold">{title}</div>
      {hint && <p className="max-w-xs text-sm text-ink-3">{hint}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function ProgressBar({ value, max, ticks, className }: { value: number; max: number; ticks?: number[]; className?: string }) {
  const pct = Math.min(100, (value / max) * 100);
  return (
    <div className={cx('relative h-2 w-full overflow-hidden rounded-full bg-stone-200', className)}>
      <motion.div className="h-full rounded-full bg-brand" initial={false} animate={{ width: `${pct}%` }} transition={{ duration: 0.5, ease: 'easeOut' }} />
      {ticks?.map((t) => (
        <span key={t} className="absolute top-0 h-full w-px bg-white" style={{ left: `${(t / max) * 100}%` }} />
      ))}
    </div>
  );
}

export function Stars({ value, onChange, disabled, size = 32 }: { value: number | null; onChange?: (n: number) => void; disabled?: boolean; size?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  return (
    <div className="flex items-center gap-0.5" onMouseLeave={() => setHover(null)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={disabled}
          onMouseEnter={() => !disabled && setHover(n)}
          onClick={() => onChange?.(n)}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          className="p-0.5 disabled:cursor-not-allowed"
        >
          <Star style={{ width: size, height: size }} className={cx('transition-colors', n <= shown ? 'fill-brand text-brand' : 'fill-transparent text-stone-300')} />
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, children, title, dismissible = true }: { open: boolean; onClose?: () => void; children: ReactNode; title?: string; dismissible?: boolean }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="absolute inset-0 z-50 flex items-end justify-center bg-ink/50 p-3 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={() => dismissible && onClose?.()}
        >
          <motion.div
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 8, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            className="max-h-full w-full max-w-[420px] overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl"
          >
            {(title || dismissible) && (
              <div className="mb-3 flex items-start justify-between gap-3">
                <h3 className="font-display text-xl font-semibold leading-tight">{title}</h3>
                {dismissible && (
                  <button onClick={onClose} className="rounded-md p-1.5 hover:bg-black/5" aria-label="Close">
                    <X className="h-5 w-5" />
                  </button>
                )}
              </div>
            )}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Placeholder food tile: soft tint of the combo colour with a small emoji. No photography used. */
export function FoodArt({ emoji, gradient, size = 64, className }: { emoji: string; gradient: [string, string]; size?: number; className?: string }) {
  return (
    <div
      className={cx('flex shrink-0 items-center justify-center rounded-2xl', className)}
      style={{ width: size, height: size, background: `${gradient[0]}33`, fontSize: size * 0.44 }}
      aria-hidden="true"
    >
      {emoji}
    </div>
  );
}

export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <div className="flex shrink-0 items-center justify-center rounded-xl bg-brand font-display font-bold text-white" style={{ width: size, height: size, fontSize: size * 0.56 }} aria-hidden="true">
      M
    </div>
  );
}

export function Logo({ small }: { small?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      <div className="leading-tight">
        <div className="font-display text-[17px] font-bold">MessBunk</div>
        {!small && <div className="hidden text-[11px] text-ink-3 sm:block">a Swiggy concept by Team Astra</div>}
      </div>
    </div>
  );
}
