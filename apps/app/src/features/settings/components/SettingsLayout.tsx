import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { cx } from '@/shared/utils/cx';

export function GroupLabel({ children }: { children: string }) {
  return (
    <h2 className="px-1 text-[13px] font-bold tracking-[-0.01em] text-ink select-none">
      {children}
    </h2>
  );
}

export function SettingsCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx('overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface', className)}>
      {children}
    </div>
  );
}

export function SettingsNavRow({
  label,
  value,
  onClick,
  leading,
}: {
  label: string;
  value?: string;
  onClick: () => void;
  leading?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full min-h-[52px] items-center justify-between gap-3 border-b border-line px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-surface-2 active:bg-surface-3 touch-manipulation"
    >
      <span className="flex min-w-0 items-center gap-3 text-[14px] font-medium text-ink">
        {leading ? (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink">
            {leading}
          </span>
        ) : null}
        <span className="truncate">{label}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        {value ? <span className="max-w-[140px] truncate text-[12.5px] text-ink-muted">{value}</span> : null}
        <ChevronRight className="size-4 text-ink-muted" aria-hidden />
      </span>
    </button>
  );
}
