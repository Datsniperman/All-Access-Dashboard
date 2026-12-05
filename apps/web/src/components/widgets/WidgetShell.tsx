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
  const accentColor = room?.color ?? '#22d3ee';

  return (
    <div
      className={`studio-card flex h-full w-full flex-col overflow-hidden rounded-2xl border-l-2 transition-colors hover:border-white/[0.16] ${accentClass}`}
      style={{ borderLeftColor: accentColor }}
    >
      <div
        className={`flex items-center justify-between border-b border-white/[0.06] bg-black/30 px-3.5 py-2 ${
          isLocked ? '' : 'widget-drag-handle cursor-grab active:cursor-grabbing'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          {!isLocked && <GripHorizontal className="h-3.5 w-3.5 shrink-0 text-slate-500" />}
          <span
            className="h-2 w-2 shrink-0 rounded-sm"
            style={{ backgroundColor: accentColor }}
            title={room?.name ?? 'System'}
          />
          <span className="truncate font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-200">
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
              className="rounded-lg p-1 text-slate-500 transition-colors hover:bg-red-500/15 hover:text-red-400"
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
