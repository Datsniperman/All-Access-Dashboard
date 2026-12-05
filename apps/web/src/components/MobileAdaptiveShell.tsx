import { memo, useState } from 'react';
import {
  Activity,
  CheckSquare,
  Clock,
  Megaphone,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  SkipBack,
  SkipForward,
  Tv,
  X,
} from 'lucide-react';
import {
  computeTimerMetrics,
  formatClockMs,
  formatSignedDriftMs,
  type AudioMetersFrame,
  type AudioRouteConfig,
  type ProductionNote,
  type RtaSmoothing,
  type RtaSpectrumFrame,
  type SystemSnapshot,
  type TimerAction,
  type WsClientMessage,
} from '@all-access/protocol';
import type { FoldPostureState } from '../hooks/useViewportProfile';
import { useSyncedClock } from '../hooks/useSyncedClock';
import { RunOfShowWidget } from './widgets/RunOfShowWidget';
import { ServiceChecklistWidget } from './widgets/ServiceChecklistWidget';
import { ProductionNotesWidget } from './widgets/ProductionNotesWidget';
import { SplMeterWidget } from './widgets/SplMeterWidget';
import { RtaAnalyzerWidget } from './widgets/RtaAnalyzerWidget';
import { AudioDeviceMonitorWidget } from './widgets/AudioDeviceMonitorWidget';
import { RfWirelessWidget } from './widgets/RfWirelessWidget';
import { StageGearWidget } from './widgets/StageGearWidget';
import { ProPresenterWidget } from './widgets/ProPresenterWidget';
import { ShowControlWidget } from './widgets/ShowControlWidget';
import { VideoMonitorWidget } from './widgets/VideoMonitorWidget';
import { BroadcastMetricsWidget } from './widgets/BroadcastMetricsWidget';
import { CommsTranscriptWidget } from './widgets/CommsTranscriptWidget';

interface MobileAdaptiveShellProps {
  viewport: FoldPostureState;
  snapshot: SystemSnapshot;
  audioMeters: AudioMetersFrame;
  rtaSpectrum: RtaSpectrumFrame;
  selectedRoomId: string;
  isAdmin: boolean;
  canOperateShow: boolean;
  canOperateAudio: boolean;
  onSelectRoom: (roomId: string) => void;
  onTimerCommand: (roomId: string, action: TimerAction) => void;
  onClearStageMessage: (roomId: string) => void;
  onOpenStageMessage: () => void;
  onRefreshAudio: () => void;
  onToggleAudioSimulation: (enabled: boolean) => void;
  onStartAudioCapture: (deviceId: string, sampleRate: number, bufferSize: number) => void;
  onStopAudioCapture: () => void;
  onResetLeq: () => void;
  onSaveAudioRoute: (route: AudioRouteConfig) => void;
  onDeleteAudioRoute: (routeId: string) => void;
  onChangeRtaSmoothing: (smoothing: RtaSmoothing) => void;
  onShowCommand: (payload: Extract<WsClientMessage, { type: 'show.command' }>['payload']) => void;
  onToggleChecklist: (roomId: string, itemId: string, completed: boolean) => Promise<void>;
  onResetChecklist: (roomId: string) => Promise<void>;
  onAddNote: (input: {
    roomId: string;
    cueTitle?: string | null;
    category: ProductionNote['category'];
    severity: ProductionNote['severity'];
    text: string;
  }) => Promise<void>;
  onUpdateNoteSeverity: (id: string, severity: ProductionNote['severity']) => Promise<void>;
}

type MobileTab = 'cues' | 'ops' | 'audio' | 'show' | 'feeds';

export const MobileAdaptiveShell = memo(function MobileAdaptiveShell({
  viewport,
  snapshot,
  audioMeters,
  rtaSpectrum,
  selectedRoomId,
  isAdmin,
  canOperateShow,
  canOperateAudio,
  onSelectRoom,
  onTimerCommand,
  onClearStageMessage,
  onOpenStageMessage,
  onRefreshAudio,
  onToggleAudioSimulation,
  onStartAudioCapture,
  onStopAudioCapture,
  onResetLeq,
  onSaveAudioRoute,
  onDeleteAudioRoute,
  onChangeRtaSmoothing,
  onShowCommand,
  onToggleChecklist,
  onResetChecklist,
  onAddNote,
  onUpdateNoteSeverity,
}: MobileAdaptiveShellProps) {
  const [tab, setTab] = useState<MobileTab>('cues');
  const [foldRightTab, setFoldRightTab] = useState<'ops' | 'audio' | 'show' | 'feeds'>('audio');

  const room = snapshot.rooms.find((r) => r.id === selectedRoomId) ?? snapshot.rooms[0];
  const timer = snapshot.timersByRoom[selectedRoomId];
  const items = snapshot.serviceItemsByRoom[selectedRoomId] ?? [];
  const checklist = snapshot.checklistsByRoom[selectedRoomId] ?? [];
  const stageMsg = snapshot.stageMessagesByRoom[selectedRoomId] ?? null;

  const isRunning = timer?.status === 'running';
  const nowMs = useSyncedClock(undefined, 250, isRunning);
  const metrics = timer ? computeTimerMetrics(timer, nowMs) : null;
  const activeItem = items.find((i) => i.id === timer?.activeItemId) ?? null;

  const timerTone =
    metrics?.alertLevel === 'overtime'
      ? 'text-red-400'
      : metrics?.alertLevel === 'critical'
        ? 'text-rose-400'
        : metrics?.alertLevel === 'warning'
          ? 'text-amber-300'
          : 'text-emerald-300';

  // 1. Z Flip / Razr External Cover Screen Mode (ultra-compact <= 380x430px)
  if (viewport.isCoverScreen) {
    return (
      <div className="flex flex-1 flex-col justify-between gap-2 p-3">
        {stageMsg?.text && (
          <div className="rounded-lg border border-amber-400/60 bg-amber-950/60 px-2 py-1 text-center text-[11px] font-bold text-amber-100">
            {stageMsg.text}
          </div>
        )}
        <div className="studio-inset flex flex-1 flex-col items-center justify-center rounded-xl p-2 text-center">
          <div className="truncate font-mono text-[10px] uppercase text-slate-400">
            {room?.name} · {activeItem?.title ?? 'Standby'}
          </div>
          <div className={`mt-1 font-mono text-5xl font-black tabular-nums ${timerTone}`}>
            {metrics ? formatClockMs(metrics.remainingMs) : '00:00'}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={!canOperateShow || !room}
            onClick={() => room && onTimerCommand(room.id, { action: 'prev_item' })}
            className="flex min-h-[44px] items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-slate-200 disabled:opacity-40"
          >
            <SkipBack className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!canOperateShow || !room}
            onClick={() =>
              room && onTimerCommand(room.id, { action: isRunning ? 'pause' : 'start' })
            }
            className="flex min-h-[44px] items-center justify-center rounded-xl bg-emerald-500/20 font-bold text-emerald-200 ring-1 ring-emerald-500/40 disabled:opacity-40"
          >
            {isRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <button
            type="button"
            disabled={!canOperateShow || !room}
            onClick={() => room && onTimerCommand(room.id, { action: 'next_item' })}
            className="flex min-h-[44px] items-center justify-center rounded-xl bg-sky-500/25 font-bold text-sky-100 ring-1 ring-sky-400/50 disabled:opacity-40"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  // 2. Z Flip Flex Posture (Bent horizontally at 90 degrees: Upper Half = Telemetry/Clock, Lower Half = Controls)
  if (viewport.isFlipFlex) {
    return (
      <div className="flip-flex-layout grid flex-1 grid-rows-2 gap-3 p-3">
        {/* Top Hinge Half: Clean Hands-Free Clock & Slide Display */}
        <section className="studio-card flex flex-col justify-between rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono text-[10px] font-bold uppercase text-sky-300">
              FLEX VIEW · {room?.name}
            </span>
            {metrics && (
              <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                PACE {formatSignedDriftMs(metrics.liveDriftMs)}
              </span>
            )}
          </div>

          {stageMsg?.text && (
            <div className="flex items-center justify-between rounded-lg border border-amber-400/60 bg-amber-950/50 px-3 py-1 text-xs font-bold text-amber-100">
              <span className="truncate">{stageMsg.text}</span>
              {canOperateShow && room && (
                <button type="button" onClick={() => onClearStageMessage(room.id)}>
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          <div className="my-auto text-center">
            <div className="truncate text-sm font-semibold text-slate-200">
              {activeItem?.title ?? 'Standby'}
            </div>
            <div className={`font-mono text-6xl font-black tabular-nums ${timerTone}`}>
              {metrics ? formatClockMs(metrics.remainingMs) : '00:00'}
            </div>
          </div>

          <div className="truncate text-center font-mono text-[11px] text-purple-300">
            Slide: {snapshot.proPresenter.currentSlide?.text ?? 'None'}
          </div>
        </section>

        {/* Bottom Hinge Half: Ergonomic Thumb Deck & Cues */}
        <section className="studio-card flex min-h-0 flex-col gap-2.5 rounded-2xl p-3">
          <div className="grid grid-cols-5 gap-1.5">
            <button
              type="button"
              disabled={!canOperateShow || !room}
              onClick={() => room && onTimerCommand(room.id, { action: 'prev_item' })}
              className="flex min-h-[44px] items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-200 disabled:opacity-40"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={!canOperateShow || !room}
              onClick={() =>
                room && onTimerCommand(room.id, { action: isRunning ? 'pause' : 'start' })
              }
              className="col-span-2 flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 text-xs font-bold text-emerald-100 ring-1 ring-emerald-500/40 disabled:opacity-40"
            >
              {isRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {isRunning ? 'Pause' : 'Start'}
            </button>
            <button
              type="button"
              disabled={!canOperateShow || !room}
              onClick={() => room && onTimerCommand(room.id, { action: 'next_item' })}
              className="flex min-h-[44px] items-center justify-center rounded-xl bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/50 disabled:opacity-40"
            >
              <SkipForward className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={!canOperateShow}
              onClick={onOpenStageMessage}
              className="flex min-h-[44px] items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-200 disabled:opacity-40"
            >
              <Megaphone className="h-4 w-4" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-auto">
            <RunOfShowWidget
              room={room}
              timer={timer}
              items={items}
              pcoLive={snapshot.pcoLive}
              canOperate={canOperateShow}
              onCommand={onTimerCommand}
              onSyncPcoDemo={(rid) =>
                onShowCommand({ target: 'pco', action: 'sync_demo', roomId: rid })
              }
            />
          </div>
        </section>
      </div>
    );
  }

  // 3. Z Fold / Pixel Fold Dual-Pane Book Layout (zero crossing of the center crease)
  if (viewport.isFoldBook) {
    return (
      <div className="fold-book-layout grid flex-1 grid-cols-2 gap-4 p-3.5">
        {/* Left Hinge Pane: Timer, Transport & Live Run of Show */}
        <div className="flex min-h-0 flex-col gap-3">
          <div className="studio-card rounded-2xl p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono text-[10px] uppercase text-sky-300">
                  FOLD DUAL-PANE · {room?.name}
                </div>
                <div className="truncate text-sm font-bold text-slate-100">
                  {activeItem?.title ?? 'Standby'}
                </div>
              </div>
              <div className={`font-mono text-4xl font-black tabular-nums ${timerTone}`}>
                {metrics ? formatClockMs(metrics.remainingMs) : '00:00'}
              </div>
            </div>

            {stageMsg?.text && (
              <div className="mt-2 flex items-center justify-between rounded-lg border border-amber-400/60 bg-amber-950/50 px-3 py-1.5 text-xs text-amber-100">
                <span className="truncate font-semibold">{stageMsg.text}</span>
                {canOperateShow && room && (
                  <button type="button" onClick={() => onClearStageMessage(room.id)}>
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={!canOperateShow || !room}
                onClick={() =>
                  room && onTimerCommand(room.id, { action: isRunning ? 'pause' : 'start' })
                }
                className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-500/20 px-3.5 text-xs font-bold text-emerald-100 ring-1 ring-emerald-500/40 disabled:opacity-40"
              >
                {isRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {isRunning ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                disabled={!canOperateShow || !room}
                onClick={() => room && onTimerCommand(room.id, { action: 'prev_item' })}
                className="flex min-h-[40px] items-center rounded-xl border border-white/10 bg-white/[0.04] px-2.5 text-slate-200 disabled:opacity-40"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={!canOperateShow || !room}
                onClick={() => room && onTimerCommand(room.id, { action: 'next_item' })}
                className="flex min-h-[40px] items-center gap-1 rounded-xl bg-sky-500/25 px-3 text-xs font-bold text-sky-100 ring-1 ring-sky-400/50 disabled:opacity-40"
              >
                Next <SkipForward className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={!canOperateShow || !room}
                onClick={() => room && onTimerCommand(room.id, { action: 'reset' })}
                className="flex min-h-[40px] items-center rounded-xl border border-white/10 bg-white/[0.04] px-2.5 text-slate-200 disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={!canOperateShow}
                onClick={onOpenStageMessage}
                className="ml-auto flex min-h-[40px] items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 text-xs font-semibold text-amber-200 disabled:opacity-40"
              >
                <Megaphone className="h-3.5 w-3.5" /> Stage
              </button>
            </div>
          </div>

          <div className="studio-card min-h-0 flex-1 overflow-auto rounded-2xl p-3.5">
            <RunOfShowWidget
              room={room}
              timer={timer}
              items={items}
              pcoLive={snapshot.pcoLive}
              canOperate={canOperateShow}
              onCommand={onTimerCommand}
              onSyncPcoDemo={(rid) =>
                onShowCommand({ target: 'pco', action: 'sync_demo', roomId: rid })
              }
            />
          </div>
        </div>

        {/* Right Hinge Pane: Switchable Telemetry, Audio, Checklists & Video */}
        <div className="flex min-h-0 flex-col gap-3">
          <div className="flex gap-1.5 rounded-xl border border-white/[0.08] bg-black/35 p-1 text-xs">
            {[
              ['audio', 'Audio & RF'],
              ['ops', 'Checklists & Notes'],
              ['show', 'ProPresenter & Show'],
              ['feeds', 'Video & Broadcast'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFoldRightTab(id as typeof foldRightTab)}
                className={`flex-1 rounded-lg py-2 font-medium ${
                  foldRightTab === id
                    ? 'bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto pr-0.5">
            {foldRightTab === 'audio' && (
              <>
                <div className="studio-card rounded-2xl p-3.5">
                  <SplMeterWidget
                    meters={audioMeters}
                    routes={snapshot.audioRoutes}
                    smaart={snapshot.smaart}
                    settings={{}}
                    isAdmin={isAdmin}
                    onUpdateSettings={() => {}}
                    onSaveAudioRoute={onSaveAudioRoute}
                    onResetLeq={onResetLeq}
                    onToggleSimulation={onToggleAudioSimulation}
                  />
                </div>
                <div className="studio-card h-60 shrink-0 rounded-2xl p-3.5">
                  <RtaAnalyzerWidget
                    spectrum={rtaSpectrum}
                    onChangeSmoothing={onChangeRtaSmoothing}
                    onToggleSimulation={onToggleAudioSimulation}
                  />
                </div>
                <div className="studio-card rounded-2xl p-3.5">
                  <RfWirelessWidget channels={snapshot.rfChannels} />
                </div>
                <div className="studio-card rounded-2xl p-3.5">
                  <AudioDeviceMonitorWidget
                    devices={snapshot.audioDevices}
                    routes={snapshot.audioRoutes}
                    midiPorts={snapshot.midiPorts}
                    meters={audioMeters}
                    engineStatus={snapshot.health.audioEngineStatus}
                    isAdmin={isAdmin}
                    canOperateAudio={canOperateAudio}
                    onRefresh={onRefreshAudio}
                    onToggleSimulation={onToggleAudioSimulation}
                    onStartCapture={onStartAudioCapture}
                    onStopCapture={onStopAudioCapture}
                    onSaveRoute={onSaveAudioRoute}
                    onDeleteRoute={onDeleteAudioRoute}
                  />
                </div>
              </>
            )}

            {foldRightTab === 'ops' && (
              <>
                <div className="studio-card rounded-2xl p-3.5">
                  <ServiceChecklistWidget
                    room={room}
                    items={checklist}
                    canOperate={canOperateShow || canOperateAudio}
                    isAdmin={isAdmin}
                    onToggle={onToggleChecklist}
                    onReset={onResetChecklist}
                  />
                </div>
                <div className="studio-card rounded-2xl p-3.5">
                  <ProductionNotesWidget
                    room={room}
                    activeCueTitle={activeItem?.title ?? null}
                    notes={snapshot.productionNotes}
                    canOperate={canOperateShow || canOperateAudio}
                    isAdmin={isAdmin}
                    onAddNote={onAddNote}
                    onUpdateSeverity={onUpdateNoteSeverity}
                  />
                </div>
                <div className="studio-card rounded-2xl p-3.5">
                  <StageGearWidget
                    roomId={selectedRoomId}
                    assignments={snapshot.stageGear}
                    rfChannels={snapshot.rfChannels}
                    canOperate={canOperateShow || canOperateAudio}
                  />
                </div>
              </>
            )}

            {foldRightTab === 'show' && (
              <>
                <div className="studio-card rounded-2xl p-3.5">
                  <ProPresenterWidget
                    state={snapshot.proPresenter}
                    onNext={() =>
                      onShowCommand({ target: 'propresenter', action: 'next', roomId: selectedRoomId })
                    }
                    onPrev={() =>
                      onShowCommand({ target: 'propresenter', action: 'prev', roomId: selectedRoomId })
                    }
                    onTriggerCue={(cueName) =>
                      onShowCommand({
                        target: 'propresenter',
                        action: 'trigger_cue',
                        roomId: selectedRoomId,
                        cueName,
                      })
                    }
                    onToggleAutoTrack={(enabled) =>
                      onShowCommand({ target: 'propresenter', action: 'toggle_autotrack', enabled })
                    }
                  />
                </div>
                <div className="studio-card rounded-2xl p-3.5">
                  <ShowControlWidget
                    obs={snapshot.obs}
                    vmix={snapshot.vmix}
                    qsys={snapshot.qsys}
                    companion={snapshot.companion}
                    rules={snapshot.automationRules}
                    onObsScene={(sceneName) =>
                      onShowCommand({ target: 'obs', action: 'set_scene', sceneName })
                    }
                    onObsToggleStream={() =>
                      onShowCommand({ target: 'obs', action: 'toggle_stream' })
                    }
                    onObsToggleRecord={() =>
                      onShowCommand({ target: 'obs', action: 'toggle_record' })
                    }
                    onObsSync={() => onShowCommand({ target: 'obs', action: 'sync' })}
                    onVmixCut={(input) => onShowCommand({ target: 'vmix', action: 'cut', input })}
                    onQsysControl={(name, value) =>
                      onShowCommand({ target: 'qsys', action: 'set_control', name, value })
                    }
                    onCompanionPress={(page, row, col) =>
                      onShowCommand({ target: 'companion', action: 'press', page, row, col })
                    }
                  />
                </div>
              </>
            )}

            {foldRightTab === 'feeds' && (
              <>
                <div className="studio-card rounded-2xl p-3.5">
                  <VideoMonitorWidget
                    feeds={snapshot.videoFeeds}
                    ndiSources={snapshot.ndiSources}
                    isAdmin={isAdmin}
                    canOperate={canOperateShow}
                  />
                </div>
                <div className="studio-card rounded-2xl p-3.5">
                  <BroadcastMetricsWidget metrics={snapshot.broadcastMetrics} />
                </div>
                <div className="studio-card rounded-2xl p-3.5">
                  <CommsTranscriptWidget lines={snapshot.commsTranscript} />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 4. Standard Phone / Small Tablet Portrait Responsive Layout
  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Sticky Mobile Live Bar */}
      <div className="border-b border-white/[0.07] bg-black/40 px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-400">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: room?.color ?? '#38bdf8' }}
              />
              <span className="truncate uppercase">{room?.name}</span>
              {metrics && (
                <span className={metrics.liveDriftMs > 0 ? 'text-amber-300' : 'text-emerald-300'}>
                  {formatSignedDriftMs(metrics.liveDriftMs)}
                </span>
              )}
            </div>
            <div className="truncate text-xs font-bold text-slate-100">
              {activeItem?.title ?? 'Standby'}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className={`font-mono text-2xl font-black tabular-nums ${timerTone}`}>
              {metrics ? formatClockMs(metrics.remainingMs) : '00:00'}
            </span>
            {canOperateShow && room && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onTimerCommand(room.id, { action: isRunning ? 'pause' : 'start' })
                  }
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40"
                >
                  {isRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => onTimerCommand(room.id, { action: 'next_item' })}
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/50"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Multi-room horizontal tap strip on small screens */}
        {snapshot.rooms.length > 1 && (
          <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5">
            {snapshot.rooms.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelectRoom(r.id)}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                  r.id === selectedRoomId
                    ? 'bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/40'
                    : 'bg-white/[0.04] text-slate-400'
                }`}
              >
                {r.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Scrollable Active Mobile Tab Body */}
      <div className="flex-1 space-y-3 overflow-auto p-3 pb-20">
        {tab === 'cues' && (
          <>
            {stageMsg?.text && (
              <div className="flex items-center justify-between rounded-xl border border-amber-400/60 bg-amber-950/50 px-3 py-2 text-xs text-amber-100">
                <span className="font-semibold">
                  STAGE ({stageMsg.sentBy}): {stageMsg.text}
                </span>
                {canOperateShow && room && (
                  <button type="button" onClick={() => onClearStageMessage(room.id)}>
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}
            <div className="studio-card rounded-2xl p-3.5">
              <RunOfShowWidget
                room={room}
                timer={timer}
                items={items}
                pcoLive={snapshot.pcoLive}
                canOperate={canOperateShow}
                onCommand={onTimerCommand}
                onSyncPcoDemo={(rid) =>
                  onShowCommand({ target: 'pco', action: 'sync_demo', roomId: rid })
                }
              />
            </div>
          </>
        )}

        {tab === 'ops' && (
          <>
            <div className="studio-card rounded-2xl p-3.5">
              <ServiceChecklistWidget
                room={room}
                items={checklist}
                canOperate={canOperateShow || canOperateAudio}
                isAdmin={isAdmin}
                onToggle={onToggleChecklist}
                onReset={onResetChecklist}
              />
            </div>
            <div className="studio-card rounded-2xl p-3.5">
              <ProductionNotesWidget
                room={room}
                activeCueTitle={activeItem?.title ?? null}
                notes={snapshot.productionNotes}
                canOperate={canOperateShow || canOperateAudio}
                isAdmin={isAdmin}
                onAddNote={onAddNote}
                onUpdateSeverity={onUpdateNoteSeverity}
              />
            </div>
            <div className="studio-card rounded-2xl p-3.5">
              <StageGearWidget
                roomId={selectedRoomId}
                assignments={snapshot.stageGear}
                rfChannels={snapshot.rfChannels}
                canOperate={canOperateShow || canOperateAudio}
              />
            </div>
          </>
        )}

        {tab === 'audio' && (
          <>
            <div className="studio-card rounded-2xl p-3.5">
              <SplMeterWidget
                meters={audioMeters}
                routes={snapshot.audioRoutes}
                smaart={snapshot.smaart}
                settings={{}}
                isAdmin={isAdmin}
                onUpdateSettings={() => {}}
                onSaveAudioRoute={onSaveAudioRoute}
                onResetLeq={onResetLeq}
                onToggleSimulation={onToggleAudioSimulation}
              />
            </div>
            <div className="studio-card h-56 rounded-2xl p-3.5">
              <RtaAnalyzerWidget
                spectrum={rtaSpectrum}
                onChangeSmoothing={onChangeRtaSmoothing}
                onToggleSimulation={onToggleAudioSimulation}
              />
            </div>
            <div className="studio-card rounded-2xl p-3.5">
              <RfWirelessWidget channels={snapshot.rfChannels} />
            </div>
            <div className="studio-card rounded-2xl p-3.5">
              <AudioDeviceMonitorWidget
                devices={snapshot.audioDevices}
                routes={snapshot.audioRoutes}
                midiPorts={snapshot.midiPorts}
                meters={audioMeters}
                engineStatus={snapshot.health.audioEngineStatus}
                isAdmin={isAdmin}
                canOperateAudio={canOperateAudio}
                onRefresh={onRefreshAudio}
                onToggleSimulation={onToggleAudioSimulation}
                onStartCapture={onStartAudioCapture}
                onStopCapture={onStopAudioCapture}
                onSaveRoute={onSaveAudioRoute}
                onDeleteRoute={onDeleteAudioRoute}
              />
            </div>
          </>
        )}

        {tab === 'show' && (
          <>
            <div className="studio-card rounded-2xl p-3.5">
              <ProPresenterWidget
                state={snapshot.proPresenter}
                onNext={() =>
                  onShowCommand({ target: 'propresenter', action: 'next', roomId: selectedRoomId })
                }
                onPrev={() =>
                  onShowCommand({ target: 'propresenter', action: 'prev', roomId: selectedRoomId })
                }
                onTriggerCue={(cueName) =>
                  onShowCommand({
                    target: 'propresenter',
                    action: 'trigger_cue',
                    roomId: selectedRoomId,
                    cueName,
                  })
                }
                onToggleAutoTrack={(enabled) =>
                  onShowCommand({ target: 'propresenter', action: 'toggle_autotrack', enabled })
                }
              />
            </div>
            <div className="studio-card rounded-2xl p-3.5">
              <ShowControlWidget
                obs={snapshot.obs}
                vmix={snapshot.vmix}
                qsys={snapshot.qsys}
                companion={snapshot.companion}
                rules={snapshot.automationRules}
                onObsScene={(sceneName) =>
                  onShowCommand({ target: 'obs', action: 'set_scene', sceneName })
                }
                onObsToggleStream={() =>
                  onShowCommand({ target: 'obs', action: 'toggle_stream' })
                }
                onObsToggleRecord={() =>
                  onShowCommand({ target: 'obs', action: 'toggle_record' })
                }
                onObsSync={() => onShowCommand({ target: 'obs', action: 'sync' })}
                onVmixCut={(input) => onShowCommand({ target: 'vmix', action: 'cut', input })}
                onQsysControl={(name, value) =>
                  onShowCommand({ target: 'qsys', action: 'set_control', name, value })
                }
                onCompanionPress={(page, row, col) =>
                  onShowCommand({ target: 'companion', action: 'press', page, row, col })
                }
              />
            </div>
          </>
        )}

        {tab === 'feeds' && (
          <>
            <div className="studio-card rounded-2xl p-3.5">
              <VideoMonitorWidget
                feeds={snapshot.videoFeeds}
                ndiSources={snapshot.ndiSources}
                isAdmin={isAdmin}
                canOperate={canOperateShow}
              />
            </div>
            <div className="studio-card rounded-2xl p-3.5">
              <BroadcastMetricsWidget metrics={snapshot.broadcastMetrics} />
            </div>
            <div className="studio-card rounded-2xl p-3.5">
              <CommsTranscriptWidget lines={snapshot.commsTranscript} />
            </div>
          </>
        )}
      </div>

      {/* Bottom Thumb Navigation Bar (respects Android gesture bar safe-area) */}
      <nav
        className="studio-header-bar fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-white/10"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        {[
          { id: 'cues' as const, label: 'Cues', icon: Clock },
          { id: 'ops' as const, label: 'Ready', icon: CheckSquare },
          { id: 'audio' as const, label: 'Audio', icon: Activity },
          { id: 'show' as const, label: 'Show', icon: Sliders },
          { id: 'feeds' as const, label: 'Video', icon: Tv },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              tab === id ? 'text-sky-300' : 'text-slate-400'
            }`}
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
});
