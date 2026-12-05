import { Pause, Play } from 'lucide-react';
import {
  computeTimerMetrics,
  formatClockMs,
  formatSignedDriftMs,
  type Room,
  type RoomTimerState,
  type ServiceItem,
  type TimerAction,
} from '@all-access/protocol';
import { useSyncedClock } from '../../hooks/useSyncedClock';

interface MultiRoomOverviewWidgetProps {
  rooms: Room[];
  timersByRoom: Record<string, RoomTimerState>;
  itemsByRoom: Record<string, ServiceItem[]>;
  nowMs?: number;
  selectedRoomId: string;
  onSelectRoom: (roomId: string) => void;
  onCommand: (roomId: string, action: TimerAction) => void;
}

export function MultiRoomOverviewWidget({
  rooms,
  timersByRoom,
  itemsByRoom,
  nowMs,
  selectedRoomId,
  onSelectRoom,
  onCommand,
}: MultiRoomOverviewWidgetProps) {
  const anyRunning = Object.values(timersByRoom).some((t) => t.status === 'running');
  const localNowMs = useSyncedClock(undefined, 250, anyRunning && nowMs === undefined);
  const effectiveNow = nowMs ?? localNowMs;

  return (
    <div className="grid h-full grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
      {rooms.map((room) => {
        const timer = timersByRoom[room.id];
        const items = itemsByRoom[room.id] ?? [];
        const activeItem = items.find((i) => i.id === timer?.activeItemId);
        const metrics = timer ? computeTimerMetrics(timer, effectiveNow) : null;
        const isSelected = room.id === selectedRoomId;

        const clockColor =
          metrics?.alertLevel === 'overtime' || metrics?.alertLevel === 'critical'
            ? 'text-red-400'
            : metrics?.alertLevel === 'warning'
              ? 'text-amber-400'
              : 'text-emerald-400';

        return (
          <div
            key={room.id}
            onClick={() => onSelectRoom(room.id)}
            className={`flex cursor-pointer flex-col justify-between rounded-md border p-3 transition-colors ${
              isSelected
                ? 'border-sky-500/60 bg-[#0d1420]'
                : 'border-[#18202c] bg-[#080b10] hover:border-[#2a3649]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: room.color }}
                  />
                  <span className="truncate text-xs font-semibold text-slate-100">
                    {room.name}
                  </span>
                </div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500">
                  {room.campus}
                </div>
              </div>

              {timer && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCommand(room.id, {
                      action: timer.status === 'running' ? 'pause' : 'start',
                    });
                  }}
                  className="rounded border border-[#232d3d] bg-[#111620] p-1.5 text-slate-200 hover:bg-[#1a2230]"
                  title={timer.status === 'running' ? 'Pause' : 'Start'}
                >
                  {timer.status === 'running' ? (
                    <Pause className="h-3.5 w-3.5 text-amber-300" />
                  ) : (
                    <Play className="h-3.5 w-3.5 text-emerald-300" />
                  )}
                </button>
              )}
            </div>

            <div className="my-2">
              <div className={`font-mono text-3xl font-bold tabular-nums ${clockColor}`}>
                {metrics ? formatClockMs(metrics.remainingMs) : '--:--'}
              </div>
              <div className="mt-0.5 truncate text-xs text-slate-300">
                {activeItem ? activeItem.title : 'Idle'}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[#161e2b] pt-1.5 font-mono text-[10px] tabular-nums">
              <span className="text-slate-500">
                {timer?.status === 'running' ? 'RUNNING' : (timer?.status ?? 'idle').toUpperCase()}
              </span>
              <span
                className={
                  (metrics?.liveDriftMs ?? 0) > 0 ? 'text-amber-400' : 'text-sky-400'
                }
              >
                DRIFT {metrics ? formatSignedDriftMs(metrics.liveDriftMs) : '00:00'}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
