import { type ReactNode } from 'react';

interface BentoKpiProps {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  suffix?: ReactNode;
  trend?: { direction: 'up' | 'down' | 'flat'; text: string };
  progress?: { current: number; total: number };
  accent?: 'primary' | 'secondary' | 'tertiary';
  className?: string;
}

const accentMap = {
  primary: { fg: 'text-primary', bg: 'bg-primary/15', grad: 'from-primary to-primary-container' },
  secondary: { fg: 'text-secondary', bg: 'bg-secondary/15', grad: 'from-secondary to-secondary-container' },
  tertiary: { fg: 'text-tertiary', bg: 'bg-tertiary/15', grad: 'from-tertiary to-tertiary-container' },
};

export default function BentoKpi({
  label,
  value,
  icon,
  suffix,
  trend,
  progress,
  accent = 'primary',
  className = '',
}: BentoKpiProps) {
  const { fg, bg, grad } = accentMap[accent];
  const pct = progress ? Math.min(100, Math.round((progress.current / Math.max(1, progress.total)) * 100)) : null;

  return (
    <div className={`bg-surface-container-low rounded-2xl p-6 relative overflow-hidden border border-outline-variant/10 shadow-lg ${className}`}>
      <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full blur-2xl opacity-40 bg-primary/10 pointer-events-none" />
      <div className="relative z-10 flex flex-col gap-4 h-full">
        <div className="flex items-start justify-between">
          <h3 className="font-headline text-sm text-on-surface-variant tracking-tight">{label}</h3>
          {icon && (
            <div className={`w-10 h-10 rounded-xl ${bg} flex items-center justify-center ${fg} shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]`}>
              {icon}
            </div>
          )}
        </div>
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="font-headline text-4xl font-bold text-on-surface tabular-nums leading-none">
            {value}
          </span>
          {suffix && <span className="text-sm text-on-surface-variant">{suffix}</span>}
        </div>
        {trend && (
          <p className={`text-xs font-medium flex items-center gap-1 ${trend.direction === 'up' ? 'text-secondary' : trend.direction === 'down' ? 'text-error' : 'text-on-surface-variant'}`}>
            <span className="material-symbols-outlined text-[14px]">
              {trend.direction === 'up' ? 'trending_up' : trend.direction === 'down' ? 'trending_down' : 'trending_flat'}
            </span>
            {trend.text}
          </p>
        )}
        {progress && pct !== null && (
          <div className="mt-auto">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-on-surface-variant">{progress.current} / {progress.total}</span>
              <span className={fg}>{pct}%</span>
            </div>
            <div className="w-full h-2 bg-surface-container rounded-full overflow-hidden">
              <div className={`h-full rounded-full bg-gradient-to-r ${grad} transition-[width] duration-700`} style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
