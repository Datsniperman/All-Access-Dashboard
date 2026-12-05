import type { ReactNode } from 'react';
import { GripHorizontal, X } from 'lucide-react';
import type { Room, WidgetInstance } from '@all-access/protocol';

interface WidgetShellProps {
  widget: WidgetInstance;
  room?: Room;
  isLocked: boolean;
  accentClass?: string;
  onRemove?: (id: string) => void;
  headerRight?: ReactNode;
  children: ReactNode;
}

export function WidgetShell({
  widget,
  room,
  isLocked,
  accentClass = '',
  onRemove,
  headerRight,
  children,
}: WidgetShellProps) {
  const accentColor = room?.color ?? 'var(--lg-accent)';

  return (
    <div
      className={`studio-card glass-enter flex h-full w-full flex-col overflow-hidden rounded-[22px] ${accentClass}`}
    >
      <div
        className={`flex items-center justify-between border-b border-white/[0.09] bg-white/[0.04] px-4 py-2.5 ${
          isLocked ? '' : 'widget-drag-handle cursor-grab active:cursor-grabbing'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {!isLocked && <GripHorizontal className="h-3.5 w-3.5 shrink-0 text-white/40" />}
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{
              backgroundColor: accentColor,
              boxShadow: `0 0 12px ${accentColor}`,
            }}
            title={room?.name ?? 'System'}
          />
          <span className="truncate text-xs font-semibold tracking-wide text-white/90">
            {widget.title}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {headerRight}
          {!isLocked && onRemove && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRemove(widget.id);
              }}
              className="rounded-full p-1 text-white/45 transition-colors hover:bg-red-500/20 hover:text-red-300"
              title="Remove widget"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-3.5">{children}</div>
    </div>
  );
}
