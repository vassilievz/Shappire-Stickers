import { ChevronRight } from 'lucide-react';
import { cx } from '@/shared/utils/cx';

export function SheetActionRow({
  label,
  onClick,
  tone = 'default',
}: {
  label: string;
  onClick: () => void;
  tone?: 'default' | 'danger';
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={cx(
          'flex min-h-[50px] w-full items-center justify-between gap-3 rounded-[16px] border border-line px-4 py-3 text-left text-[14.5px] font-semibold transition-colors touch-manipulation',
          tone === 'danger'
            ? 'bg-surface-2 text-ink hover:bg-surface-3'
            : 'bg-surface text-ink hover:bg-surface-2 active:bg-surface-3',
        )}
      >
        <span className="truncate">{label}</span>
        <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
      </button>
    </li>
  );
}
