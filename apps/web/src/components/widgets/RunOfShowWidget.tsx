import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Clock,
  Film,
  Hand,
  MessageSquare,
  Music,
  Pencil,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatClockMs,
  type PcoLiveStatus,
  type PcoPlanSummary,
  type PcoServiceType,
  type Room,
  type RoomTimerState,
  type ServiceItem,
  type ServiceItemType,
  type TimerAction,
} from '@all-access/protocol';
import { apiFetch } from '../../lib/api';

interface RunOfShowWidgetProps {
  room?: Room;
  timer?: RoomTimerState;
  items: ServiceItem[];
  pcoLive: PcoLiveStatus;
  canOperate?: boolean;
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
  canOperate = true,
  onCommand,
}: RunOfShowWidgetProps) {
  const [serviceTypes, setServiceTypes] = useState<PcoServiceType[]>([]);
  const [selectedServiceType, setSelectedServiceType] = useState<string>('');
  const [plans, setPlans] = useState<PcoPlanSummary[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [pcoMode, setPcoMode] = useState<'live' | 'demo'>('demo');
  const [syncing, setSyncing] = useState(false);

  // Manual Cue Editor state (usable with or without PCO)
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [cueTitle, setCueTitle] = useState('');
  const [cueType, setCueType] = useState<ServiceItemType>('element');
  const [cueMinutes, setCueMinutes] = useState(5);
  const [cueSeconds, setCueSeconds] = useState(0);
  const [cueKey, setCueKey] = useState('');
  const [cueBpm, setCueBpm] = useState('');
  const [cueArrangement, setCueArrangement] = useState('');
  const [cueNotes, setCueNotes] = useState('');
  const [savingCue, setSavingCue] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch('/api/pco/service-types');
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
        const res = await apiFetch(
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
    if (!canOperate) return;
    setSyncing(true);
    try {
      await apiFetch('/api/pco/sync', {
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
    if (!canOperate) return;
    setSyncing(true);
    try {
      const res = await apiFetch('/api/pco/auto-pull', {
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
    if (!canOperate) return;
    await apiFetch('/api/pco/live/take-control', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId: room.id }),
    });
  };

  const openAddCue = () => {
    setEditingId(null);
    setCueTitle('');
    setCueType('element');
    setCueMinutes(5);
    setCueSeconds(0);
    setCueKey('');
    setCueBpm('');
    setCueArrangement('');
    setCueNotes('');
    setEditorOpen(true);
  };

  const openEditCue = (item: ServiceItem) => {
    setEditingId(item.id);
    setCueTitle(item.title);
    setCueType(item.itemType);
    setCueMinutes(Math.floor(item.plannedDurationSec / 60));
    setCueSeconds(item.plannedDurationSec % 60);
    setCueKey(item.songKey ?? '');
    setCueBpm(item.bpm ? String(item.bpm) : '');
    setCueArrangement(item.arrangement ?? '');
    setCueNotes(item.notes ?? '');
    setEditorOpen(true);
  };

  const handleSaveCue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cueTitle.trim()) return;
    setSavingCue(true);
    try {
      const plannedDurationSec = Math.max(5, cueMinutes * 60 + cueSeconds);
      const parsedBpm = Number(cueBpm);
      await apiFetch(`/api/rooms/${encodeURIComponent(room.id)}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingId ?? undefined,
          title: cueTitle.trim(),
          itemType: cueType,
          plannedDurationSec,
          songKey: cueKey.trim() || null,
          bpm: Number.isFinite(parsedBpm) && parsedBpm > 0 ? parsedBpm : null,
          arrangement: cueArrangement.trim() || null,
          notes: cueNotes.trim() || null,
        }),
      });
      setEditorOpen(false);
    } finally {
      setSavingCue(false);
    }
  };

  const handleDeleteCue = async (itemId: string) => {
    if (!canOperate) return;
    if (confirmDeleteId !== itemId) {
      setConfirmDeleteId(itemId);
      setTimeout(() => {
        setConfirmDeleteId((cur) => (cur === itemId ? null : cur));
      }, 3000);
      return;
    }
    setConfirmDeleteId(null);
    await apiFetch(`/api/rooms/${encodeURIComponent(room.id)}/items/${encodeURIComponent(itemId)}`, {
      method: 'DELETE',
    });
  };

  const handleMoveCue = async (index: number, direction: -1 | 1) => {
    if (!canOperate) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    const reordered = [...items];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    await apiFetch(`/api/rooms/${encodeURIComponent(room.id)}/items/reorder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderedIds: reordered.map((i) => i.id) }),
    });
  };

  const totalPlannedSec = items.reduce((acc, item) => acc + item.plannedDurationSec, 0);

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

      {/* Service Duration Summary & Manual Cue Creator Bar */}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-mono text-[10px] text-slate-400">
          {items.length} CUES · {formatClockMs(totalPlannedSec * 1000)} TOTAL PLANNED
        </span>
        {canOperate && (
          <button
            type="button"
            onClick={() => (editorOpen ? setEditorOpen(false) : openAddCue())}
            className="flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/25"
          >
            {editorOpen ? (
              <>
                <X className="h-3 w-3" /> Close Editor
              </>
            ) : (
              <>
                <Plus className="h-3 w-3" /> Add Cue
              </>
            )}
          </button>
        )}
      </div>

      {editorOpen && (
        <form
          onSubmit={(e) => void handleSaveCue(e)}
          className="flex flex-col gap-2 rounded border border-[#1e2633] bg-[#080b10] p-2.5 text-[11px]"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-bold uppercase text-sky-300">
              {editingId ? 'Edit Cue' : 'New Run-of-Show Cue'}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
            <input
              type="text"
              required
              placeholder="Cue Title (e.g. Praise Opener)"
              value={cueTitle}
              onChange={(e) => setCueTitle(e.target.value)}
              className="rounded border border-[#263142] bg-[#0e131b] px-2 py-1 text-slate-100 sm:col-span-2"
            />
            <select
              value={cueType}
              onChange={(e) => setCueType(e.target.value as ServiceItemType)}
              className="rounded border border-[#263142] bg-[#0e131b] px-2 py-1 text-slate-200"
            >
              <option value="song">Song</option>
              <option value="message">Message</option>
              <option value="element">Element / Transition</option>
              <option value="countdown">Countdown</option>
              <option value="video">Video</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            <label className="flex items-center gap-1 text-slate-400">
              Min
              <input
                type="number"
                min={0}
                max={180}
                value={cueMinutes}
                onChange={(e) => setCueMinutes(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded border border-[#263142] bg-[#0e131b] px-1.5 py-1 font-mono text-slate-100"
              />
            </label>
            <label className="flex items-center gap-1 text-slate-400">
              Sec
              <input
                type="number"
                min={0}
                max={59}
                value={cueSeconds}
                onChange={(e) =>
                  setCueSeconds(Math.min(59, Math.max(0, Number(e.target.value) || 0)))
                }
                className="w-full rounded border border-[#263142] bg-[#0e131b] px-1.5 py-1 font-mono text-slate-100"
              />
            </label>
            <input
              type="text"
              placeholder="Key (e.g. A)"
              value={cueKey}
              onChange={(e) => setCueKey(e.target.value)}
              className="rounded border border-[#263142] bg-[#0e131b] px-2 py-1 text-slate-100"
            />
            <input
              type="number"
              min={30}
              max={260}
              placeholder="BPM"
              value={cueBpm}
              onChange={(e) => setCueBpm(e.target.value)}
              className="rounded border border-[#263142] bg-[#0e131b] px-2 py-1 font-mono text-slate-100"
            />
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            <input
              type="text"
              placeholder="Arrangement / Team"
              value={cueArrangement}
              onChange={(e) => setCueArrangement(e.target.value)}
              className="rounded border border-[#263142] bg-[#0e131b] px-2 py-1 text-slate-100"
            />
            <input
              type="text"
              placeholder="Production notes"
              value={cueNotes}
              onChange={(e) => setCueNotes(e.target.value)}
              className="rounded border border-[#263142] bg-[#0e131b] px-2 py-1 text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="rounded border border-[#263142] bg-[#111620] px-2.5 py-1 text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingCue}
              className="rounded bg-emerald-500/20 px-3 py-1 font-semibold text-emerald-200 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30 disabled:opacity-50"
            >
              {savingCue ? 'Saving...' : editingId ? 'Update Cue' : 'Add Cue'}
            </button>
          </div>
        </form>
      )}

      {/* Items Queue */}
      <div className="flex flex-col gap-1.5">
        {items.map((item, index) => {
          const isActive = timer?.activeItemId === item.id;
          const baseStartMs = timer?.startedAtMs ?? Date.now();
          const activeIndex = items.findIndex((x) => x.id === timer?.activeItemId);
          let offsetSec = 0;
          if (activeIndex >= 0 && index >= activeIndex) {
            for (let k = activeIndex; k < index; k++) {
              offsetSec += items[k].plannedDurationSec;
            }
          } else {
            for (let k = 0; k < index; k++) {
              offsetSec += items[k].plannedDurationSec;
            }
          }
          const wallClock = new Date(
            (activeIndex >= 0 && index >= activeIndex ? baseStartMs : Date.now()) + offsetSec * 1000,
          ).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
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
                  <span className="hidden rounded bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9px] tabular-nums text-cyan-300 sm:inline">
                    {wallClock}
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
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => void handleMoveCue(index, -1)}
                    className="rounded border border-[#232d3d] bg-[#111620] p-1 text-slate-400 opacity-60 hover:text-slate-200 disabled:opacity-20 group-hover:opacity-100"
                    title="Move cue up"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={index === items.length - 1}
                    onClick={() => void handleMoveCue(index, 1)}
                    className="rounded border border-[#232d3d] bg-[#111620] p-1 text-slate-400 opacity-60 hover:text-slate-200 disabled:opacity-20 group-hover:opacity-100"
                    title="Move cue down"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditCue(item)}
                    className="rounded border border-[#232d3d] bg-[#111620] p-1 text-slate-400 opacity-60 hover:border-sky-500/40 hover:text-sky-200 group-hover:opacity-100"
                    title="Edit cue"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCue(item.id)}
                    className={`rounded border px-1 py-1 text-[10px] font-semibold transition-colors ${
                      confirmDeleteId === item.id
                        ? 'border-red-500 bg-red-600/30 text-red-100'
                        : 'border-[#232d3d] bg-[#111620] text-slate-400 opacity-60 hover:border-red-500/40 hover:text-red-300 group-hover:opacity-100'
                    }`}
                    title={confirmDeleteId === item.id ? 'Click again to delete' : 'Delete cue'}
                  >
                    {confirmDeleteId === item.id ? 'Del?' : <Trash2 className="h-3 w-3" />}
                  </button>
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
