'use client';

import { cn } from '@/lib/utils';

type ProgressTrackerProps = {
  total: number;
  paid: number;
  className?: string;
};

export function ProgressTracker({ total, paid, className }: ProgressTrackerProps) {
  const percentage = total > 0 ? Math.round((paid / total) * 100) : 0;
  const remaining = total - paid;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;

  return (
    <div className={cn('flex flex-col items-center gap-6', className)}>
      <div className="relative h-32 w-32">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 120 120">
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="hsl(var(--muted))"
            strokeWidth="10"
          />
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="hsl(var(--primary))"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-bold font-display text-foreground">{percentage}%</span>
          <span className="text-xs text-muted-foreground">Complete</span>
        </div>
      </div>

      <div className="w-full space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Fees Paid</span>
          <span className="font-semibold text-success">{paid} / {total}</span>
        </div>
        {remaining > 0 ? (
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Remaining</span>
            <span className="font-semibold text-warning">{remaining} fee{remaining !== 1 ? 's' : ''}</span>
          </div>
        ) : (
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Status</span>
            <span className="font-semibold text-success">All fees cleared</span>
          </div>
        )}
      </div>
    </div>
  );
}
