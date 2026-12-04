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
  accentClass = 'border-[#1e2633]',
  onRemove,
  headerRight,
  children,
}: WidgetShellProps) {
  return (
    <div
      className={`flex h-full w-full flex-col overflow-hidden rounded-lg border bg-[#0b0e14] shadow-lg transition-colors ${accentClass}`}
    >
      <div
        className={`flex items-center justify-between border-b border-[#18202c] bg-[#0e131b] px-3 py-1.5 ${
          isLocked ? '' : 'widget-drag-handle cursor-grab active:cursor-grabbing'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          {!isLocked && <GripHorizontal className="h-3.5 w-3.5 shrink-0 text-slate-500" />}
          {room && (
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: room.color }}
              title={room.name}
            />
          )}
          <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-300">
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
              className="rounded p-0.5 text-slate-500 hover:bg-red-500/15 hover:text-red-400"
              title="Remove widget"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-3">{children}</div>
    </div>
  );
}
