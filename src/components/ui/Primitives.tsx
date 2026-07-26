import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/utils/cn';

// ----------------------------- Button -------------------------------
type ButtonVariant = 'primary' | 'accent' | 'ghost' | 'outline' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-brand text-white hover:bg-brand-700 active:scale-[0.98] shadow-sm shadow-brand/30',
  accent:
    'bg-accent text-white hover:bg-accent-600 active:scale-[0.98] shadow-sm shadow-accent/30',
  ghost:
    'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-ink-700',
  outline:
    'border border-slate-300 text-ink hover:bg-slate-50 dark:border-ink-700 dark:text-slate-100 dark:hover:bg-ink-800',
  danger: 'bg-red-500 text-white hover:bg-red-600 active:scale-[0.98]',
};
const sizes: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-12 px-6 text-base gap-2',
  icon: 'h-10 w-10 justify-center',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...rest
}) => (
  <button
    className={cn(
      'inline-flex select-none items-center justify-center rounded-xl font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
      variants[variant],
      sizes[size],
      className
    )}
    {...rest}
  >
    {children}
  </button>
);

// ------------------------------- Card -------------------------------
export const Card: React.FC<
  React.HTMLAttributes<HTMLDivElement> & { padded?: boolean }
> = ({ className, padded = true, children, ...rest }) => (
  <div className={cn('card', padded && 'p-4 sm:p-5', className)} {...rest}>
    {children}
  </div>
);

// ------------------------------ Badge -------------------------------
export const Badge: React.FC<{
  children: React.ReactNode;
  color?: string;
  className?: string;
}> = ({ children, color, className }) => (
  <span
    className={cn(
      'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
      !color && 'bg-slate-100 text-slate-600 dark:bg-ink-700 dark:text-slate-300',
      className
    )}
    style={
      color
        ? { backgroundColor: `${color}1f`, color }
        : undefined
    }
  >
    {children}
  </span>
);

// --------------------------- ProgressBar ----------------------------
export const ProgressBar: React.FC<{
  value: number; // 0-100
  color?: string;
  className?: string;
}> = ({ value, color = '#2563EB', className }) => (
  <div
    className={cn(
      'h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-ink-700',
      className
    )}
  >
    <div
      className="h-full rounded-full transition-[width] duration-500"
      style={{ width: `${Math.min(100, Math.max(0, value))}%`, backgroundColor: color }}
    />
  </div>
);

// ------------------------------ Ring --------------------------------
// Anello di avanzamento — elemento "signature" del design.
export const Ring: React.FC<{
  value: number; // 0-100
  size?: number;
  stroke?: number;
  color?: string;
  label?: React.ReactNode;
}> = ({ value, size = 96, stroke = 9, color = '#22C55E', label }) => {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, value)) / 100) * c;
  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          className="stroke-slate-200 dark:stroke-ink-700"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.6s ease' }}
        />
      </svg>
      {label && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          {label}
        </div>
      )}
    </div>
  );
};

// ---------------------------- StatCard ------------------------------
export const StatCard: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  hint?: string;
  accent?: string;
}> = ({ icon, label, value, hint, accent = '#2563EB' }) => (
  <Card className="flex items-center gap-4">
    <div
      className="grid h-12 w-12 shrink-0 place-items-center rounded-xl"
      style={{ backgroundColor: `${accent}1f`, color: accent }}
    >
      {icon}
    </div>
    <div className="min-w-0">
      <p className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="font-display text-xl font-bold leading-tight">{value}</p>
      {hint && <p className="truncate text-xs text-slate-400">{hint}</p>}
    </div>
  </Card>
);

// --------------------------- EmptyState -----------------------------
export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 px-6 py-16 text-center dark:border-ink-700">
    <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-ink-800">
      {icon}
    </div>
    <h3 className="font-display text-lg font-semibold">{title}</h3>
    {description && (
      <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
        {description}
      </p>
    )}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

// ---------------------------- NumberField --------------------------
// Campo numerico robusto: niente "0" forzato alla cancellazione e niente
// "05" digitando su un valore esistente (al focus seleziona tutto).
type NumberFieldProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'type'
> & {
  value: number;
  onChange: (value: number) => void;
  selectOnFocus?: boolean;
};

export const NumberField: React.FC<NumberFieldProps> = ({
  value,
  onChange,
  selectOnFocus = true,
  className,
  ...rest
}) => {
  const [text, setText] = useState(value === 0 ? '' : String(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(value === 0 ? '' : String(value));
  }, [value]);

  return (
    <input
      type="number"
      inputMode="decimal"
      value={text}
      placeholder="0"
      onFocus={(e) => {
        focused.current = true;
        if (selectOnFocus) e.target.select();
      }}
      onBlur={() => {
        focused.current = false;
        setText(value === 0 ? '' : String(value));
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        const n = raw === '' || raw === '-' ? 0 : Number(raw);
        if (!Number.isNaN(n)) onChange(n);
      }}
      className={className}
      {...rest}
    />
  );
};

// ---------------------------- Skeleton ------------------------------
export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div
    className={cn(
      'relative overflow-hidden rounded-xl bg-slate-200 dark:bg-ink-700',
      className
    )}
  >
    <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/30 to-transparent dark:via-white/10" />
  </div>
);
