import { memo, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  Bookmark,
  CheckCircle2,
  CheckSquare,
  Clock,
  Crown,
  KeyRound,
  LayoutDashboard,
  Megaphone,
  Monitor,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Server,
  Sliders,
  SkipBack,
  SkipForward,
  Star,
  Tv,
  X,
} from 'lucide-react';
import {
  computeTimerMetrics,
  formatClockMs,
  formatSignedDriftMs,
  type AudioMetersFrame,
  type AudioRouteConfig,
  type DashboardPreset,
  type OperatorAccount,
  type ProductionNote,
  type RtaSmoothing,
  type RtaSpectrumFrame,
  type SystemSnapshot,
  type TapLinkRule,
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
import { ConsoleMirrorWidget } from './widgets/ConsoleMirrorWidget';
import { CrewPagingWidget } from './widgets/CrewPagingWidget';
import { TapLinkSignageWidget } from './widgets/TapLinkSignageWidget';

interface MobileAdaptiveShellProps {
  viewport: FoldPostureState;
  snapshot: SystemSnapshot;
  audioMeters: AudioMetersFrame;
  rtaSpectrum: RtaSpectrumFrame;
  selectedRoomId: string;
  activePreset: DashboardPreset;
  currentOperator: OperatorAccount | null;
  isAdmin: boolean;
  canOperateShow: boolean;
  canOperateAudio: boolean;
  onSelectRoom: (roomId: string) => void;
  onSelectDashboard: (presetId: string) => void;
  onSetDefaultDashboard: (presetId: string) => Promise<void>;
  onOpenSaveDashboard: () => void;
  onOpenAuthModal: (tab?: 'login' | 'register' | 'dashboards' | 'change_pin') => void;
  onOpenHostModal: () => void;
  onOpenStageMode: () => void;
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
  onConsoleCommand: (payload: Extract<WsClientMessage, { type: 'console.command' }>['payload']) => void;
  onCrewCommand: (payload: Extract<WsClientMessage, { type: 'crew.command' }>['payload']) => void;
  onTapLinkCommand: (payload: Extract<WsClientMessage, { type: 'taplink.command' }>['payload']) => void;
  onSaveTapLink: (defaultUrl: string, rules: TapLinkRule[]) => Promise<void>;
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

type MobileTab = 'cues' | 'audio' | 'show' | 'ops' | 'feeds';

export const MobileAdaptiveShell = memo(function MobileAdaptiveShell({
  viewport,
  snapshot,
  audioMeters,
  rtaSpectrum,
  selectedRoomId,
  activePreset,
  currentOperator,
  isAdmin,
  canOperateShow,
  canOperateAudio,
  onSelectRoom,
  onSelectDashboard,
  onSetDefaultDashboard,
  onOpenSaveDashboard,
  onOpenAuthModal,
  onOpenHostModal,
  onOpenStageMode,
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
  onConsoleCommand,
  onCrewCommand,
  onTapLinkCommand,
  onSaveTapLink,
  onToggleChecklist,
  onResetChecklist,
  onAddNote,
  onUpdateNoteSeverity,
}: MobileAdaptiveShellProps) {
  const [tab, setTab] = useState<MobileTab>('cues');
  const [foldRightTab, setFoldRightTab] = useState<'audio' | 'show' | 'ops' | 'feeds'>('audio');
  const [splSettings, setSplSettings] = useState<Record<string, unknown>>(
    () => activePreset.widgets.find((w) => w.widgetType === 'spl-meter')?.settings ?? {},
  );

  const room = snapshot.rooms.find((r) => r.id === selectedRoomId) ?? snapshot.rooms[0];
  const timer = snapshot.timersByRoom[selectedRoomId];
  const items = snapshot.serviceItemsByRoom[selectedRoomId] ?? [];
  const checklist = snapshot.checklistsByRoom[selectedRoomId] ?? [];
  const stageMsg = snapshot.stageMessagesByRoom[selectedRoomId] ?? null;

  const isRunning = timer?.status === 'running';
  const nowMs = useSyncedClock(undefined, 250, isRunning);
  const metrics = timer ? computeTimerMetrics(timer, nowMs) : null;
  const activeIdx = items.findIndex((i) => i.id === timer?.activeItemId);
  const activeItem = activeIdx >= 0 ? items[activeIdx] : null;
  const nextItem = activeIdx >= 0 && activeIdx + 1 < items.length ? items[activeIdx + 1] : null;

  const splRoute = snapshot.audioRoutes.find((r) => r.targetRole === 'spl_rta');
  const splChannel =
    (splRoute ? audioMeters.channels.find((c) => c.routeId === splRoute.id) : undefined) ??
    audioMeters.channels[0];
  const pendingChecklist = checklist.filter((c) => !c.completed).length;

  const myDisplayName = currentOperator?.displayName ?? '';
  const pendingPageForMe =
    snapshot.crewPages.find(
      (pg) =>
        (!pg.targetOperatorId || pg.targetOperatorId === currentOperator?.id) &&
        (!myDisplayName || !pg.confirmedBy.includes(myDisplayName)) &&
        pg.confirmedBy.length === 0,
    ) ?? null;

  const lastVibratedIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (pendingPageForMe?.urgent && pendingPageForMe.id !== lastVibratedIdRef.current) {
      lastVibratedIdRef.current = pendingPageForMe.id;
      try {
        navigator.vibrate?.([220, 100, 220]);
      } catch {
        // Ignore on unsupported devices
      }
    }
  }, [pendingPageForMe]);

  const timerTone =
    metrics?.alertLevel === 'overtime'
      ? 'text-red-400'
      : metrics?.alertLevel === 'critical'
        ? 'text-rose-400'
        : metrics?.alertLevel === 'warning'
          ? 'text-amber-300'
          : 'text-emerald-300';

  const heroBorderTone =
    metrics?.alertLevel === 'overtime'
      ? 'border-red-500/45 shadow-[0_0_24px_rgba(239,68,68,0.12)]'
      : isRunning
        ? 'border-sky-500/35 shadow-[0_0_24px_rgba(56,189,248,0.08)]'
        : 'border-white/10';

  // 1. Z Flip / Razr External Cover Screen Mode (ultra-compact <= 380x430px)
  if (viewport.isCoverScreen) {
    return (
      <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
        {stageMsg?.text && (
          <div className="rounded-xl border border-amber-400/60 bg-amber-950/60 px-2.5 py-1.5 text-center text-[11px] font-bold text-amber-100">
            {stageMsg.text}
          </div>
        )}
        <div className="studio-inset flex flex-1 flex-col items-center justify-center rounded-2xl p-3 text-center">
          <div className="truncate font-mono text-[10px] uppercase tracking-wider text-slate-400">
            {room?.name} · {activeItem?.title ?? 'Standby'}
          </div>
          <div className={`mt-1 font-mono text-5xl font-black tabular-nums ${timerTone}`}>
            {metrics ? formatClockMs(metrics.remainingMs) : '00:00'}
          </div>
          {nextItem && (
            <div className="mt-1 truncate font-mono text-[10px] text-slate-500">
              NEXT: {nextItem.title}
            </div>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={!canOperateShow || !room}
            onClick={() => room && onTimerCommand(room.id, { action: 'prev_item' })}
            className="touch-chip flex items-center justify-center rounded-2xl border border-white/10 bg-white/[0.06] text-slate-100 disabled:opacity-40"
          >
            <SkipBack className="h-5 w-5" />
          </button>
          <button
            type="button"
            disabled={!canOperateShow || !room}
            onClick={() =>
              room && onTimerCommand(room.id, { action: isRunning ? 'pause' : 'start' })
            }
            className={`touch-chip flex items-center justify-center rounded-2xl font-bold ring-1 disabled:opacity-40 ${
              isRunning
                ? 'bg-amber-500/25 text-amber-100 ring-amber-400/50'
                : 'bg-emerald-500/25 text-emerald-100 ring-emerald-400/50'
            }`}
          >
            {isRunning ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
          </button>
          <button
            type="button"
            disabled={!canOperateShow || !room}
            onClick={() => room && onTimerCommand(room.id, { action: 'next_item' })}
            className="touch-chip flex items-center justify-center rounded-2xl bg-sky-500/25 font-bold text-sky-100 ring-1 ring-sky-400/50 disabled:opacity-40"
          >
            <SkipForward className="h-5 w-5" />
          </button>
        </div>
      </div>
    );
  }

  // 2. Z Flip Flex Posture (Bent horizontally at 90 degrees: Upper Half = Clock, Lower Half = Touch Controls)
  if (viewport.isFlipFlex) {
    return (
      <div className="flip-flex-layout grid flex-1 grid-rows-2 gap-3 p-3">
        <section className={`studio-card flex flex-col justify-between rounded-3xl border p-4 ${heroBorderTone}`}>
          <div className="flex items-center justify-between text-xs">
            <span className="rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-sky-200">
              FLEX VIEW · {room?.name}
            </span>
            {metrics && (
              <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-200 tabular-nums">
                PACE {formatSignedDriftMs(metrics.liveDriftMs)}
              </span>
            )}
          </div>

          {stageMsg?.text && (
            <div className="flex items-center justify-between rounded-xl border border-amber-400/60 bg-amber-950/50 px-3 py-1.5 text-xs font-bold text-amber-100">
              <span className="truncate">{stageMsg.text}</span>
              {canOperateShow && room && (
                <button type="button" className="p-1" onClick={() => onClearStageMessage(room.id)}>
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          <div className="my-auto text-center">
            <div className="truncate text-sm font-bold text-slate-100">
              {activeItem?.title ?? 'Standby'}
            </div>
            <div className={`font-mono text-6xl font-black tracking-tight tabular-nums ${timerTone}`}>
              {metrics ? formatClockMs(metrics.remainingMs) : '00:00'}
            </div>
            {nextItem && (
              <div className="truncate font-mono text-[10px] text-slate-400">
                NEXT: {nextItem.title}
              </div>
            )}
          </div>

          <div className="truncate text-center font-mono text-[11px] text-purple-300">
            Slide: {snapshot.proPresenter.currentSlide?.text ?? 'None'}
          </div>
        </section>

        <section className="studio-card flex min-h-0 flex-col gap-3 rounded-3xl p-3.5">
          <div className="grid grid-cols-5 gap-2">
            <button
              type="button"
              disabled={!canOperateShow || !room}
              onClick={() => room && onTimerCommand(room.id, { action: 'prev_item' })}
              className="touch-chip flex items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] text-slate-100 disabled:opacity-40"
            >
              <SkipBack className="h-5 w-5" />
            </button>
            <button
              type="button"
              disabled={!canOperateShow || !room}
              onClick={() =>
                room && onTimerCommand(room.id, { action: isRunning ? 'pause' : 'start' })
              }
              className={`touch-chip col-span-2 flex items-center justify-center gap-1.5 rounded-2xl text-xs font-bold ring-1 disabled:opacity-40 ${
                isRunning
                  ? 'bg-amber-500/25 text-amber-100 ring-amber-400/50'
                  : 'bg-emerald-500/25 text-emerald-100 ring-emerald-400/50'
              }`}
            >
              {isRunning ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
              {isRunning ? 'Pause' : 'Start'}
            </button>
            <button
              type="button"
              disabled={!canOperateShow || !room}
              onClick={() => room && onTimerCommand(room.id, { action: 'next_item' })}
              className="touch-chip flex items-center justify-center rounded-2xl bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/50 disabled:opacity-40"
            >
              <SkipForward className="h-5 w-5" />
            </button>
            <button
              type="button"
              disabled={!canOperateShow}
              onClick={onOpenStageMessage}
              className="touch-chip flex items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/15 text-amber-200 disabled:opacity-40"
            >
              <Megaphone className="h-5 w-5" />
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
      <div className="fold-book-layout grid flex-1 grid-cols-2 gap-5 p-4">
        {/* Left Hinge Pane: Hero Timer, Accounts/Saved Dashboards, & Run of Show */}
        <div className="flex min-h-0 flex-col gap-3">
          {/* Quick Account + Saved Dashboards Strip */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => onOpenAuthModal(currentOperator ? 'dashboards' : 'login')}
              className={`touch-chip flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold ${
                isAdmin
                  ? 'border-amber-400/45 bg-amber-500/15 text-amber-100'
                  : 'border-white/15 bg-white/[0.06] text-slate-100'
              }`}
            >
              {isAdmin ? (
                <Crown className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <KeyRound className="h-3.5 w-3.5 text-sky-400" />
              )}
              <span>{currentOperator ? currentOperator.displayName : 'Sign In'}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAuthModal('dashboards')}
              className="touch-chip flex shrink-0 items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/15 px-3.5 text-xs font-semibold text-sky-100"
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              <span>{activePreset.name}</span>
            </button>

            {currentOperator && (
              <button
                type="button"
                onClick={onOpenSaveDashboard}
                className="touch-chip flex shrink-0 items-center gap-1 rounded-full border border-white/15 bg-white/[0.05] px-3 text-xs font-medium text-slate-200"
              >
                <Save className="h-3.5 w-3.5 text-sky-300" />
                <span>Save View</span>
              </button>
            )}
          </div>

          <div className={`studio-card rounded-3xl border p-4 ${heroBorderTone}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase text-sky-300">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: room?.color ?? '#38bdf8' }}
                  />
                  <span>{room?.name} · DUAL-PANE</span>
                </div>
                <div className="mt-0.5 truncate text-base font-bold text-slate-100">
                  {activeItem?.title ?? 'Standby'}
                </div>
                {nextItem && (
                  <div className="truncate font-mono text-[10px] text-slate-400">
                    NEXT: {nextItem.title}
                  </div>
                )}
              </div>
              <div className={`font-mono text-4xl font-black tracking-tight tabular-nums ${timerTone}`}>
                {metrics ? formatClockMs(metrics.remainingMs) : '00:00'}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-5 gap-2">
              <button
                type="button"
                disabled={!canOperateShow || !room}
                onClick={() => room && onTimerCommand(room.id, { action: 'prev_item' })}
                className="touch-chip flex items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] text-slate-100 disabled:opacity-40"
                title="Previous Cue"
              >
                <SkipBack className="h-5 w-5" />
              </button>
              <button
                type="button"
                disabled={!canOperateShow || !room}
                onClick={() =>
                  room && onTimerCommand(room.id, { action: isRunning ? 'pause' : 'start' })
                }
                className={`touch-chip col-span-2 flex items-center justify-center gap-1.5 rounded-2xl text-xs font-bold ring-1 disabled:opacity-40 ${
                  isRunning
                    ? 'bg-amber-500/25 text-amber-100 ring-amber-400/50'
                    : 'bg-emerald-500/25 text-emerald-100 ring-emerald-400/50'
                }`}
              >
                {isRunning ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                {isRunning ? 'Pause' : 'Start Cue'}
              </button>
              <button
                type="button"
                disabled={!canOperateShow || !room}
                onClick={() => room && onTimerCommand(room.id, { action: 'next_item' })}
                className="touch-chip flex items-center justify-center rounded-2xl bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/50 disabled:opacity-40"
                title="Next Cue"
              >
                <SkipForward className="h-5 w-5" />
              </button>
              <button
                type="button"
                disabled={!canOperateShow || !room}
                onClick={() => room && onTimerCommand(room.id, { action: 'reset' })}
                className="touch-chip flex items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] text-slate-300 disabled:opacity-40"
                title="Reset Cue"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="studio-card min-h-0 flex-1 overflow-auto rounded-3xl p-4">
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

        {/* Right Hinge Pane: Floating Capsule Switcher + Live Tools */}
        <div className="flex min-h-0 flex-col gap-3">
          <div className="floating-dock grid grid-cols-4 gap-1 rounded-full p-1.5">
            {(
              [
                ['audio', 'Audio', Activity],
                ['show', 'Control', Sliders],
                ['ops', 'Ready', CheckSquare],
                ['feeds', 'Feeds', Tv],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFoldRightTab(id)}
                className={`touch-chip flex items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-all ${
                  foldRightTab === id
                    ? 'bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/50 shadow-[0_0_16px_rgba(56,189,248,0.2)]'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-auto pr-0.5">
            {foldRightTab === 'audio' && (
              <>
                <div className="studio-card rounded-3xl p-4">
                  <ConsoleMirrorWidget
                    state={snapshot.consoleMirror}
                    canOperate={canOperateAudio}
                    onSetModel={(model) => onConsoleCommand({ action: 'set_model', model })}
                    onSetFader={(ch, faderDb) =>
                      onConsoleCommand({ action: 'set_fader', ch, faderDb })
                    }
                    onToggleMute={(ch) => onConsoleCommand({ action: 'toggle_mute', ch })}
                    onToggleSolo={(ch) => onConsoleCommand({ action: 'toggle_solo', ch })}
                    onToggleAutomixHold={() => onConsoleCommand({ action: 'toggle_automix_hold' })}
                    onPushPcoNames={() =>
                      onConsoleCommand({ action: 'push_pco_names', roomId: selectedRoomId })
                    }
                  />
                </div>
                <div className="studio-card rounded-3xl p-4">
                  <SplMeterWidget
                    meters={audioMeters}
                    routes={snapshot.audioRoutes}
                    smaart={snapshot.smaart}
                    settings={splSettings}
                    isAdmin={isAdmin}
                    onUpdateSettings={setSplSettings}
                    onSaveAudioRoute={onSaveAudioRoute}
                    onResetLeq={onResetLeq}
                    onToggleSimulation={onToggleAudioSimulation}
                  />
                </div>
                <div className="studio-card rounded-3xl p-4">
                  <RtaAnalyzerWidget
                    spectrum={rtaSpectrum}
                    onChangeSmoothing={onChangeRtaSmoothing}
                    onToggleSimulation={onToggleAudioSimulation}
                  />
                </div>
                <div className="studio-card rounded-3xl p-4">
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

            {foldRightTab === 'show' && (
              <>
                <div className="studio-card rounded-3xl p-4">
                  <ProPresenterWidget
                    state={snapshot.proPresenter}
                    onNext={() =>
                      onShowCommand({
                        target: 'propresenter',
                        action: 'next',
                        roomId: selectedRoomId,
                      })
                    }
                    onPrev={() =>
                      onShowCommand({
                        target: 'propresenter',
                        action: 'prev',
                        roomId: selectedRoomId,
                      })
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
                    onClearLayer={(layer) =>
                      onShowCommand({
                        target: 'propresenter',
                        action: layer,
                        roomId: selectedRoomId,
                      })
                    }
                  />
                </div>
                <div className="studio-card rounded-3xl p-4">
                  <TapLinkSignageWidget
                    roomId={selectedRoomId}
                    tapLink={snapshot.tapLink}
                    childCall={snapshot.childCallByRoom[selectedRoomId] ?? null}
                    timingHistory={snapshot.serviceTimingHistory}
                    isAdmin={isAdmin}
                    canOperateShow={canOperateShow}
                    onSetChildCall={(rid, code, note) =>
                      onTapLinkCommand({ action: 'child_call_set', roomId: rid, code, note })
                    }
                    onClearChildCall={(rid) =>
                      onTapLinkCommand({ action: 'child_call_clear', roomId: rid })
                    }
                    onSaveTapLink={onSaveTapLink}
                  />
                </div>
                <div className="studio-card rounded-3xl p-4">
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

            {foldRightTab === 'ops' && (
              <>
                <div className="studio-card rounded-3xl p-4">
                  <CrewPagingWidget
                    operators={snapshot.operators}
                    pages={snapshot.crewPages}
                    presence={snapshot.crewPresence}
                    currentOperator={currentOperator}
                    canOperate={canOperateShow || canOperateAudio}
                    onSendPage={(targetOperatorId, message, urgent) =>
                      onCrewCommand({ action: 'send_page', targetOperatorId, message, urgent })
                    }
                    onConfirmPage={(pageId) =>
                      onCrewCommand({ action: 'confirm_page', pageId })
                    }
                    onSetCheckIn={(checkedIn) =>
                      onCrewCommand({ action: 'check_in', checkedIn })
                    }
                  />
                </div>
                <div className="studio-card rounded-3xl p-4">
                  <ServiceChecklistWidget
                    room={room}
                    items={checklist}
                    canOperate={canOperateShow || canOperateAudio}
                    isAdmin={isAdmin}
                    onToggle={onToggleChecklist}
                    onReset={onResetChecklist}
                  />
                </div>
                <div className="studio-card rounded-3xl p-4">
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
                <div className="studio-card rounded-3xl p-4">
                  <StageGearWidget
                    roomId={selectedRoomId}
                    assignments={snapshot.stageGear}
                    rfChannels={snapshot.rfChannels}
                    canOperate={canOperateShow || canOperateAudio}
                  />
                </div>
              </>
            )}

            {foldRightTab === 'feeds' && (
              <>
                <div className="studio-card rounded-3xl p-4">
                  <VideoMonitorWidget
                    feeds={snapshot.videoFeeds}
                    ndiSources={snapshot.ndiSources}
                    isAdmin={isAdmin}
                    canOperate={canOperateShow}
                  />
                </div>
                <div className="studio-card rounded-3xl p-4">
                  <BroadcastMetricsWidget metrics={snapshot.broadcastMetrics} />
                </div>
                <div className="studio-card rounded-3xl p-4">
                  <CommsTranscriptWidget lines={snapshot.commsTranscript} />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 4. Standard Phone / Compact Tablet Portrait Responsive Layout with Floating Capsule Dock
  return (
    <div className="relative flex flex-1 flex-col overflow-hidden">
      {/* Scrollable Content Workspace with safe clearance for the Floating Tab Dock */}
      <div className="flex-1 space-y-3 overflow-y-auto px-3 pb-28 pt-2.5">
        {/* Top Quick-Access Account, Saved Dashboards & Rooms Chips */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => onOpenAuthModal(currentOperator ? 'dashboards' : 'login')}
            className={`touch-chip flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold ${
              isAdmin
                ? 'border-amber-400/45 bg-amber-500/15 text-amber-100'
                : currentOperator
                  ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-100'
                  : 'border-sky-400/40 bg-sky-500/15 text-sky-100'
            }`}
          >
            {isAdmin ? (
              <Crown className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <KeyRound className="h-3.5 w-3.5" />
            )}
            <span>{currentOperator ? currentOperator.displayName : 'Account Sign-In'}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenAuthModal('dashboards')}
            className="touch-chip flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 text-xs font-semibold text-slate-100"
          >
            <Bookmark className="h-3.5 w-3.5 text-sky-300" />
            <span>{activePreset.name}</span>
          </button>

          <button
            type="button"
            onClick={onOpenHostModal}
            className="touch-chip flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 text-xs text-slate-300"
          >
            <Server className="h-3.5 w-3.5 text-cyan-300" />
            <span>Host</span>
          </button>

          <button
            type="button"
            onClick={onOpenStageMode}
            className="touch-chip flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 text-xs text-slate-300"
          >
            <Monitor className="h-3.5 w-3.5 text-purple-300" />
            <span>Stage</span>
          </button>
        </div>

        {/* Multi-room tap strip */}
        {snapshot.rooms.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {snapshot.rooms.map((r) => {
              const rRunning = snapshot.timersByRoom[r.id]?.status === 'running';
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onSelectRoom(r.id)}
                  className={`touch-chip flex shrink-0 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold ${
                    r.id === selectedRoomId
                      ? 'border-sky-400/50 bg-sky-500/20 text-sky-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-400'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${rRunning ? 'ring-2 ring-emerald-400/50' : ''}`}
                    style={{ backgroundColor: r.color }}
                  />
                  <span>{r.name}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Incoming Targeted Crew Page Alert */}
        {pendingPageForMe && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-cyan-400/60 bg-cyan-950/70 px-3.5 py-2.5 text-xs text-cyan-50 shadow-[0_0_24px_rgba(34,211,238,0.2)]">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-cyan-300">
                <Bell className="h-3.5 w-3.5" />
                PAGE FROM {pendingPageForMe.senderName}
              </div>
              <div className="mt-0.5 font-semibold">{pendingPageForMe.message}</div>
            </div>
            <button
              type="button"
              onClick={() =>
                onCrewCommand({ action: 'confirm_page', pageId: pendingPageForMe.id })
              }
              className="touch-chip flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-emerald-500/25 px-3 font-bold text-emerald-100 ring-1 ring-emerald-400/50"
            >
              <CheckCircle2 className="h-4 w-4" />
              Confirm
            </button>
          </div>
        )}

        {/* Active Stage Alert Banner */}
        {stageMsg?.text && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-400/60 bg-amber-950/60 px-3.5 py-2.5 text-xs text-amber-100">
            <span className="font-semibold">
              STAGE ({stageMsg.sentBy}): {stageMsg.text}
            </span>
            {canOperateShow && room && (
              <button
                type="button"
                onClick={() => onClearStageMessage(room.id)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {/* Intuitive Hero Live Timer & Thumb Transport Deck */}
        <section className={`studio-card rounded-3xl border p-4 ${heroBorderTone}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-300">
                  {room?.name ?? 'Main'}
                </span>
                {metrics && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                      metrics.liveDriftMs > 0
                        ? 'bg-amber-500/20 text-amber-200'
                        : 'bg-emerald-500/20 text-emerald-200'
                    }`}
                  >
                    PACE {formatSignedDriftMs(metrics.liveDriftMs)}
                  </span>
                )}
              </div>
              <div className="mt-1.5 truncate text-base font-bold text-slate-100">
                {activeItem?.title ?? 'Standby — Ready'}
              </div>
              {nextItem && (
                <div className="truncate font-mono text-[11px] text-slate-400">
                  Next: {nextItem.title}
                </div>
              )}
            </div>

            <div className="text-right">
              <div className={`font-mono text-4xl font-black tracking-tight tabular-nums ${timerTone}`}>
                {metrics ? formatClockMs(metrics.remainingMs) : '00:00'}
              </div>
              <div className="font-mono text-[10px] text-slate-400">
                {isRunning ? 'RUNNING' : timer?.status === 'paused' ? 'PAUSED' : 'IDLE'}
              </div>
            </div>
          </div>

          {/* Primary Ergonomic Touch Transport Row */}
          {canOperateShow && room && (
            <div className="mt-3.5 grid grid-cols-5 gap-2">
              <button
                type="button"
                onClick={() => onTimerCommand(room.id, { action: 'prev_item' })}
                className="touch-chip flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] text-slate-200"
              >
                <SkipBack className="h-4 w-4" />
                <span className="text-[9px] font-semibold">Prev</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onTimerCommand(room.id, { action: isRunning ? 'pause' : 'start' })
                }
                className={`touch-chip col-span-2 flex items-center justify-center gap-1.5 rounded-2xl text-xs font-bold ring-1 ${
                  isRunning
                    ? 'bg-amber-500/25 text-amber-100 ring-amber-400/50'
                    : 'bg-emerald-500/25 text-emerald-100 ring-emerald-400/50'
                }`}
              >
                {isRunning ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                <span>{isRunning ? 'Pause' : 'Start'}</span>
              </button>
              <button
                type="button"
                onClick={() => onTimerCommand(room.id, { action: 'next_item' })}
                className="touch-chip flex flex-col items-center justify-center rounded-2xl bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/50"
              >
                <SkipForward className="h-4 w-4" />
                <span className="text-[9px] font-semibold">Next</span>
              </button>
              <button
                type="button"
                onClick={onOpenStageMessage}
                className="touch-chip flex flex-col items-center justify-center rounded-2xl border border-amber-500/35 bg-amber-500/15 text-amber-200"
              >
                <Megaphone className="h-4 w-4" />
                <span className="text-[9px] font-semibold">Stage</span>
              </button>
            </div>
          )}

          {/* Quick Telemetry Bar */}
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-2.5 font-mono text-[10px]">
            <button
              type="button"
              onClick={() => setTab('audio')}
              className="rounded-xl bg-black/30 px-2 py-1.5 text-left"
            >
              <div className="text-slate-500">SPL</div>
              <div className="font-bold text-emerald-300 tabular-nums">
                {splChannel ? `${splChannel.splDba.toFixed(1)} dBA` : '--'}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setTab('show')}
              className="rounded-xl bg-black/30 px-2 py-1.5 text-left"
            >
              <div className="text-slate-500">OBS SCENE</div>
              <div className="truncate font-bold text-sky-200">
                {snapshot.obs.programScene || 'N/A'}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setTab('ops')}
              className="rounded-xl bg-black/30 px-2 py-1.5 text-left"
            >
              <div className="text-slate-500">CHECKLIST</div>
              <div className="font-bold text-amber-200">
                {pendingChecklist === 0 ? 'All Ready' : `${pendingChecklist} open`}
              </div>
            </button>
          </div>
        </section>

        {/* Horizontal Saved Dashboards Switcher Carousel */}
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Saved Dashboards
            </span>
            {currentOperator && (
              <button
                type="button"
                onClick={onOpenSaveDashboard}
                className="flex items-center gap-1 font-mono text-[10px] font-semibold text-sky-300"
              >
                <Plus className="h-3 w-3" /> Save Current
              </button>
            )}
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {snapshot.presets.map((p) => {
              const isSelected = p.id === activePreset.id;
              const isStarred = currentOperator?.defaultPresetId === p.id;
              return (
                <div
                  key={p.id}
                  className={`flex shrink-0 items-center gap-1 rounded-2xl border p-1 ${
                    isSelected
                      ? 'border-sky-400/55 bg-sky-500/15'
                      : 'border-white/10 bg-white/[0.03]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectDashboard(p.id)}
                    className="touch-chip flex flex-col justify-center px-2.5 text-left"
                  >
                    <span className="text-xs font-semibold text-slate-100">{p.name}</span>
                    <span className="font-mono text-[9px] text-slate-400">
                      {p.ownerId ? 'Personal' : 'Shared'} · {p.widgets.length} cards
                    </span>
                  </button>
                  {currentOperator && (
                    <button
                      type="button"
                      onClick={() => void onSetDefaultDashboard(p.id)}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                        isStarred ? 'text-amber-300' : 'text-slate-500 hover:text-amber-200'
                      }`}
                      title="Set as default login dashboard"
                    >
                      <Star className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Active Mobile Tab Content (Spring Glass Entrance on Tab Switch) */}
        <div key={tab} className="glass-enter space-y-3">
        {tab === 'cues' && (
          <div className="studio-card rounded-3xl p-4">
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
        )}

        {tab === 'audio' && (
          <>
            <div className="studio-card rounded-3xl p-4">
              <ConsoleMirrorWidget
                state={snapshot.consoleMirror}
                canOperate={canOperateAudio}
                onSetModel={(model) => onConsoleCommand({ action: 'set_model', model })}
                onSetFader={(ch, faderDb) =>
                  onConsoleCommand({ action: 'set_fader', ch, faderDb })
                }
                onToggleMute={(ch) => onConsoleCommand({ action: 'toggle_mute', ch })}
                onToggleSolo={(ch) => onConsoleCommand({ action: 'toggle_solo', ch })}
                onToggleAutomixHold={() => onConsoleCommand({ action: 'toggle_automix_hold' })}
                onPushPcoNames={() =>
                  onConsoleCommand({ action: 'push_pco_names', roomId: selectedRoomId })
                }
              />
            </div>
            <div className="studio-card rounded-3xl p-4">
              <SplMeterWidget
                meters={audioMeters}
                routes={snapshot.audioRoutes}
                smaart={snapshot.smaart}
                settings={splSettings}
                isAdmin={isAdmin}
                onUpdateSettings={setSplSettings}
                onSaveAudioRoute={onSaveAudioRoute}
                onResetLeq={onResetLeq}
                onToggleSimulation={onToggleAudioSimulation}
              />
            </div>
            <div className="studio-card rounded-3xl p-4">
              <RtaAnalyzerWidget
                spectrum={rtaSpectrum}
                onChangeSmoothing={onChangeRtaSmoothing}
                onToggleSimulation={onToggleAudioSimulation}
              />
            </div>
            <div className="studio-card rounded-3xl p-4">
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
            <div className="studio-card rounded-3xl p-4">
              <RfWirelessWidget channels={snapshot.rfChannels} />
            </div>
          </>
        )}

        {tab === 'show' && (
          <>
            <div className="studio-card rounded-3xl p-4">
              <ProPresenterWidget
                state={snapshot.proPresenter}
                onNext={() =>
                  onShowCommand({
                    target: 'propresenter',
                    action: 'next',
                    roomId: selectedRoomId,
                  })
                }
                onPrev={() =>
                  onShowCommand({
                    target: 'propresenter',
                    action: 'prev',
                    roomId: selectedRoomId,
                  })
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
                onClearLayer={(layer) =>
                  onShowCommand({
                    target: 'propresenter',
                    action: layer,
                    roomId: selectedRoomId,
                  })
                }
              />
            </div>
            <div className="studio-card rounded-3xl p-4">
              <TapLinkSignageWidget
                roomId={selectedRoomId}
                tapLink={snapshot.tapLink}
                childCall={snapshot.childCallByRoom[selectedRoomId] ?? null}
                timingHistory={snapshot.serviceTimingHistory}
                isAdmin={isAdmin}
                canOperateShow={canOperateShow}
                onSetChildCall={(rid, code, note) =>
                  onTapLinkCommand({ action: 'child_call_set', roomId: rid, code, note })
                }
                onClearChildCall={(rid) =>
                  onTapLinkCommand({ action: 'child_call_clear', roomId: rid })
                }
                onSaveTapLink={onSaveTapLink}
              />
            </div>
            <div className="studio-card rounded-3xl p-4">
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

        {tab === 'ops' && (
          <>
            <div className="studio-card rounded-3xl p-4">
              <CrewPagingWidget
                operators={snapshot.operators}
                pages={snapshot.crewPages}
                presence={snapshot.crewPresence}
                currentOperator={currentOperator}
                canOperate={canOperateShow || canOperateAudio}
                onSendPage={(targetOperatorId, message, urgent) =>
                  onCrewCommand({ action: 'send_page', targetOperatorId, message, urgent })
                }
                onConfirmPage={(pageId) =>
                  onCrewCommand({ action: 'confirm_page', pageId })
                }
                onSetCheckIn={(checkedIn) =>
                  onCrewCommand({ action: 'check_in', checkedIn })
                }
              />
            </div>
            <div className="studio-card rounded-3xl p-4">
              <ServiceChecklistWidget
                room={room}
                items={checklist}
                canOperate={canOperateShow || canOperateAudio}
                isAdmin={isAdmin}
                onToggle={onToggleChecklist}
                onReset={onResetChecklist}
              />
            </div>
            <div className="studio-card rounded-3xl p-4">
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
            <div className="studio-card rounded-3xl p-4">
              <StageGearWidget
                roomId={selectedRoomId}
                assignments={snapshot.stageGear}
                rfChannels={snapshot.rfChannels}
                canOperate={canOperateShow || canOperateAudio}
              />
            </div>
          </>
        )}

        {tab === 'feeds' && (
          <>
            <div className="studio-card rounded-3xl p-4">
              <VideoMonitorWidget
                feeds={snapshot.videoFeeds}
                ndiSources={snapshot.ndiSources}
                isAdmin={isAdmin}
                canOperate={canOperateShow}
              />
            </div>
            <div className="studio-card rounded-3xl p-4">
              <BroadcastMetricsWidget metrics={snapshot.broadcastMetrics} />
            </div>
            <div className="studio-card rounded-3xl p-4">
              <CommsTranscriptWidget lines={snapshot.commsTranscript} />
            </div>
          </>
        )}
        </div>
      </div>

      {/* Floating Liquid Glass Capsule Tab Dock */}
      <nav
        className="floating-dock fixed bottom-3 left-3 right-3 z-30 mx-auto grid max-w-md grid-cols-5 gap-1 rounded-full p-1.5"
        style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        {[
          { id: 'cues' as const, label: 'Cues', icon: Clock, badge: Boolean(stageMsg?.text) },
          { id: 'audio' as const, label: 'Desk', icon: Activity, badge: false },
          { id: 'show' as const, label: 'Director', icon: Sliders, badge: false },
          {
            id: 'ops' as const,
            label: 'Crew',
            icon: CheckSquare,
            badge: pendingChecklist > 0 || Boolean(pendingPageForMe),
          },
          { id: 'feeds' as const, label: 'Video', icon: Tv, badge: false },
        ].map(({ id, label, icon: Icon, badge }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`touch-chip relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-semibold transition-all duration-200 ${
                active
                  ? 'bg-gradient-to-b from-white/25 to-white/10 text-white ring-1 ring-white/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_0_20px_var(--lg-accent-glow)]'
                  : 'text-white/55 hover:text-white'
              }`}
            >
              <Icon className={`h-4 w-4 transition-transform duration-200 ${active ? '-translate-y-0.5 scale-110' : ''}`} />
              <span>{label}</span>
              {badge && !active && (
                <span className="absolute right-3 top-2 h-2 w-2 animate-pulse rounded-full bg-amber-400" />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
});
