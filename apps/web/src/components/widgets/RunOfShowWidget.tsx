import { useEffect, useState } from 'react';
import {
  Calendar,
  Clock,
  Film,
  Hand,
  MessageSquare,
  Music,
  Play,
  Radio,
  RefreshCw,
} from 'lucide-react';
import {
  formatClockMs,
  type PcoLiveStatus,
  type PcoPlanSummary,
  type PcoServiceType,
  type Room,
  type RoomTimerState,
  type ServiceItem,
  type TimerAction,
} from '@all-access/protocol';

interface RunOfShowWidgetProps {
  room?: Room;
  timer?: RoomTimerState;
  items: ServiceItem[];
  pcoLive: PcoLiveStatus;
  onCommand: (roomId: string, action: TimerAction) => void;
  onSyncPcoDemo: (roomId: string) => void;
}

function itemIcon(type: ServiceItem['itemType']) {
  switch (type) {
    case 'song':
      return <Music className="h-3.5 w-3.5 text-sky-400" />;
    case 'message':
      return <MessageSquare className="h-3.5 w-3.5 text-purple-400" />;
    case 'countdown':
      return <Clock className="h-3.5 w-3.5 text-amber-400" />;
    case 'video':
      return <Film className="h-3.5 w-3.5 text-emerald-400" />;
    default:
      return <Radio className="h-3.5 w-3.5 text-slate-400" />;
  }
}

export function RunOfShowWidget({
  room,
  timer,
  items,
  pcoLive,
  onCommand,
}: RunOfShowWidgetProps) {
  const [serviceTypes, setServiceTypes] = useState<PcoServiceType[]>([]);
  const [selectedServiceType, setSelectedServiceType] = useState<string>('');
  const [plans, setPlans] = useState<PcoPlanSummary[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [pcoMode, setPcoMode] = useState<'live' | 'demo'>('demo');
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/pco/service-types');
        if (res.ok) {
          const data = (await res.json()) as {
            mode: 'live' | 'demo';
            serviceTypes: PcoServiceType[];
          };
          setPcoMode(data.mode);
          setServiceTypes(data.serviceTypes);
          if (data.serviceTypes[0]) {
            setSelectedServiceType(data.serviceTypes[0].id);
          }
        }
      } catch {
        // Ignore offline fetch
      }
    })();
  }, []);

  useEffect(() => {
    if (!selectedServiceType) return;
    void (async () => {
      try {
        const res = await fetch(
          `/api/pco/plans?serviceTypeId=${encodeURIComponent(selectedServiceType)}`,
        );
        if (res.ok) {
          const data = (await res.json()) as {
            mode: 'live' | 'demo';
            plans: PcoPlanSummary[];
          };
          setPcoMode(data.mode);
          setPlans(data.plans);
          if (data.plans[0]) setSelectedPlanId(data.plans[0].id);
        }
      } catch {
        // Ignore
      }
    })();
  }, [selectedServiceType]);

  if (!room) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-slate-500">
        Select a room to view Run of Show
      </div>
    );
  }

  const handlePullSelected = async () => {
    setSyncing(true);
    try {
      await fetch('/api/pco/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: room.id,
          mode: pcoMode,
          config: {
            serviceTypeId: selectedServiceType,
            planId: selectedPlanId,
          },
        }),
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleAutoPullNextWeek = async () => {
    setSyncing(true);
    try {
      const res = await fetch('/api/pco/auto-pull', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: room.id,
          serviceTypeId: selectedServiceType,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { plan: PcoPlanSummary | null };
        if (data.plan) setSelectedPlanId(data.plan.id);
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleTakeControl = async () => {
    await fetch('/api/pco/live/take-control', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId: room.id }),
    });
  };

  return (
    <div className="flex flex-col gap-2">
      {/* PCO Plan Selector & Weekly Auto-Pull Bar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[#161e2b] pb-2 text-[10px] font-mono">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`rounded px-1.5 py-0.5 font-bold ${
              pcoMode === 'live'
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-slate-700/40 text-slate-300'
            }`}
          >
            PCO {pcoMode.toUpperCase()}
          </span>
          <select
            value={selectedServiceType}
            onChange={(e) => setSelectedServiceType(e.target.value)}
            className="max-w-[140px] rounded border border-[#1e2633] bg-[#0e131b] px-1.5 py-0.5 text-slate-200"
          >
            {serviceTypes.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </select>
          <select
            value={selectedPlanId}
            onChange={(e) => setSelectedPlanId(e.target.value)}
            className="max-w-[175px] rounded border border-[#1e2633] bg-[#0e131b] px-1.5 py-0.5 text-sky-200"
          >
            {plans.map((pl) => (
              <option key={pl.id} value={pl.id}>
                {pl.dates ? `${pl.dates} — ` : ''}
                {pl.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleAutoPullNextWeek()}
            className="flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <Calendar className="h-3 w-3" /> Auto-Pull Week
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handlePullSelected()}
            className="flex items-center gap-1 rounded border border-sky-500/30 bg-sky-500/15 px-2 py-0.5 text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} /> Load
          </button>
        </div>
      </div>

      {/* PCO Live Two-Way Control Status Strip */}
      {pcoMode === 'live' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#18202c] bg-[#080b10] px-2 py-1 font-mono text-[10px]">
          <div className="flex items-center gap-2">
            <span
              className={`rounded px-1.5 py-0.5 font-bold ${
                pcoLive.hasControl
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : pcoLive.connected
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-red-500/20 text-red-300'
              }`}
            >
              {pcoLive.hasControl
                ? 'PCO LIVE: CONTROLLING'
                : pcoLive.connected
                  ? `CTRL: ${pcoLive.controllerName ?? 'NONE'}`
                  : 'PCO LIVE: DISCONNECTED'}
            </span>
            {pcoLive.lastError && (
              <span className="truncate text-amber-300">{pcoLive.lastError}</span>
            )}
          </div>

          {!pcoLive.hasControl && (
            <button
              type="button"
              onClick={() => void handleTakeControl()}
              className="flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-amber-200 hover:bg-amber-500/25"
            >
              <Hand className="h-3 w-3" /> Take PCO Control
            </button>
          )}
        </div>
      )}

      {/* Items Queue */}
      <div className="flex flex-col gap-1.5">
        {items.map((item, index) => {
          const isActive = timer?.activeItemId === item.id;
          return (
            <div
              key={item.id}
              className={`group flex flex-col gap-1 rounded-md border px-2.5 py-2 transition-colors ${
                isActive
                  ? 'border-sky-500/60 bg-sky-500/10'
                  : 'border-[#18202c] bg-[#080b10] hover:border-[#2a3649]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="w-4 font-mono text-[10px] tabular-nums text-slate-500">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  {itemIcon(item.itemType)}
                  <span
                    className={`truncate text-xs font-semibold ${
                      isActive ? 'text-sky-100' : 'text-slate-200'
                    }`}
                  >
                    {item.title}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {item.songKey && (
                    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                      {item.songKey}
                    </span>
                  )}
                  {item.bpm && (
                    <span className="rounded bg-purple-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-purple-300">
                      {item.bpm}
                    </span>
                  )}
                  <span className="font-mono text-xs tabular-nums text-slate-300">
                    {formatClockMs(item.plannedDurationSec * 1000)}
                  </span>
                  {!isActive && (
                    <button
                      type="button"
                      onClick={() =>
                        onCommand(room.id, { action: 'jump_to_item', itemId: item.id })
                      }
                      className="rounded border border-[#232d3d] bg-[#111620] p-1 text-slate-400 opacity-70 hover:border-sky-500/50 hover:text-sky-300 group-hover:opacity-100"
                      title="Cue this item"
                    >
                      <Play className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              {(item.arrangement || item.notes) && (
                <div className="pl-6 text-[11px] text-slate-400">
                  {item.arrangement && (
                    <div className="font-mono text-[10px] text-slate-500">{item.arrangement}</div>
                  )}
                  {item.notes && <div className="truncate">{item.notes}</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
