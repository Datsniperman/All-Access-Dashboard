import { memo, useMemo } from 'react';
import { Responsive, WidthProvider, type Layout } from 'react-grid-layout';
import type {
  AudioMetersFrame,
  AudioRouteConfig,
  DashboardPreset,
  OperatorAccount,
  ProductionNote,
  RtaSmoothing,
  RtaSpectrumFrame,
  SystemSnapshot,
  TapLinkRule,
  TimerAction,
  WidgetInstance,
  WsClientMessage,
} from '@all-access/protocol';
import { WidgetShell } from './widgets/WidgetShell';
import { ShowTimerWidget } from './widgets/ShowTimerWidget';
import { OverUnderDriftWidget } from './widgets/OverUnderDriftWidget';
import { RunOfShowWidget } from './widgets/RunOfShowWidget';
import { MultiRoomOverviewWidget } from './widgets/MultiRoomOverviewWidget';
import { AudioDeviceMonitorWidget } from './widgets/AudioDeviceMonitorWidget';
import { SplMeterWidget } from './widgets/SplMeterWidget';
import { RtaAnalyzerWidget } from './widgets/RtaAnalyzerWidget';
import { ProPresenterWidget } from './widgets/ProPresenterWidget';
import { ShowControlWidget } from './widgets/ShowControlWidget';
import { RfWirelessWidget } from './widgets/RfWirelessWidget';
import { StageGearWidget } from './widgets/StageGearWidget';
import { VideoMonitorWidget } from './widgets/VideoMonitorWidget';
import { BroadcastMetricsWidget } from './widgets/BroadcastMetricsWidget';
import { CommsTranscriptWidget } from './widgets/CommsTranscriptWidget';
import { ServiceChecklistWidget } from './widgets/ServiceChecklistWidget';
import { ProductionNotesWidget } from './widgets/ProductionNotesWidget';
import { PluginWidget } from './widgets/PluginWidget';
import { SystemStatusWidget } from './widgets/SystemStatusWidget';
import { ConsoleMirrorWidget } from './widgets/ConsoleMirrorWidget';
import { CrewPagingWidget } from './widgets/CrewPagingWidget';
import { TapLinkSignageWidget } from './widgets/TapLinkSignageWidget';

const ResponsiveGridLayout = WidthProvider(Responsive);

const MemoShowTimer = memo(ShowTimerWidget);
const MemoOverUnder = memo(OverUnderDriftWidget);
const MemoRunOfShow = memo(RunOfShowWidget);
const MemoMultiRoom = memo(MultiRoomOverviewWidget);
const MemoAudioDevices = memo(AudioDeviceMonitorWidget);
const MemoSplMeter = memo(SplMeterWidget);
const MemoRta = memo(RtaAnalyzerWidget);
const MemoProPresenter = memo(ProPresenterWidget);
const MemoShowControl = memo(ShowControlWidget);
const MemoRfWireless = memo(RfWirelessWidget);
const MemoStageGear = memo(StageGearWidget);
const MemoVideoMonitor = memo(VideoMonitorWidget);
const MemoBroadcast = memo(BroadcastMetricsWidget);
const MemoComms = memo(CommsTranscriptWidget);
const MemoChecklist = memo(ServiceChecklistWidget);
const MemoNotes = memo(ProductionNotesWidget);
const MemoPlugin = memo(PluginWidget);
const MemoSystemStatus = memo(SystemStatusWidget);
const MemoConsoleMirror = memo(ConsoleMirrorWidget);
const MemoCrewPaging = memo(CrewPagingWidget);
const MemoTapLink = memo(TapLinkSignageWidget);

interface DashboardGridProps {
  preset: DashboardPreset;
  snapshot: SystemSnapshot;
  audioMeters: AudioMetersFrame;
  rtaSpectrum: RtaSpectrumFrame;
  selectedRoomId: string;
  currentOperator: OperatorAccount | null;
  isAdmin: boolean;
  canOperateShow: boolean;
  canOperateAudio: boolean;
  onSelectRoom: (roomId: string) => void;
  onTimerCommand: (roomId: string, action: TimerAction) => void;
  onSaveWidgets: (widgets: WidgetInstance[]) => void;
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
  onOpenStageMessage?: () => void;
  onClearStageMessage?: (roomId: string) => void;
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

export const DashboardGrid = memo(function DashboardGrid({
  preset,
  snapshot,
  audioMeters,
  rtaSpectrum,
  selectedRoomId,
  currentOperator,
  isAdmin,
  canOperateShow,
  canOperateAudio,
  onSelectRoom,
  onTimerCommand,
  onSaveWidgets,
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
  onOpenStageMessage,
  onClearStageMessage,
  onToggleChecklist,
  onResetChecklist,
  onAddNote,
  onUpdateNoteSeverity,
}: DashboardGridProps) {
  const effectiveLocked = preset.isLocked || !isAdmin;

  const layoutItems = useMemo<Layout[]>(
    () =>
      preset.widgets.map((w) => ({
        i: w.id,
        x: w.layout.x,
        y: w.layout.y,
        w: w.layout.w,
        h: w.layout.h,
        minW: w.layout.minW ?? 2,
        minH: w.layout.minH ?? 3,
      })),
    [preset.widgets],
  );

  const commitLayout = (nextLayout: Layout[]) => {
    if (effectiveLocked) return;
    const byId = new Map(nextLayout.map((l) => [l.i, l]));
    const updated = preset.widgets.map((w) => {
      const item = byId.get(w.id);
      if (!item) return w;
      return {
        ...w,
        layout: {
          ...w.layout,
          x: item.x,
          y: item.y,
          w: item.w,
          h: item.h,
        },
      };
    });
    onSaveWidgets(updated);
  };

  const handleRemoveWidget = (widgetId: string) => {
    if (effectiveLocked) return;
    onSaveWidgets(preset.widgets.filter((w) => w.id !== widgetId));
  };

  const handleUpdateWidgetSettings = (widgetId: string, nextSettings: Record<string, unknown>) => {
    if (!isAdmin) return;
    onSaveWidgets(
      preset.widgets.map((w) => (w.id === widgetId ? { ...w, settings: nextSettings } : w)),
    );
  };

  const roomScopedTypes = new Set([
    'show-timer',
    'over-under',
    'run-of-show',
    'stage-gear',
    'service-checklist',
    'production-notes',
  ]);

  if (preset.widgets.length === 0) {
    return (
      <div className="glass-enter flex flex-1 items-center justify-center p-6">
        <div className="studio-card max-w-md rounded-[28px] p-6 text-center">
          <div className="text-sm font-bold text-white">{preset.name} is empty</div>
          <p className="mt-1.5 text-xs text-white/60">
            Click <strong>Add Widget</strong> in the top bar (or switch to a preset view) to add timers, audio meters, console faders, or NDI monitors to this saved dashboard.
          </p>
        </div>
      </div>
    );
  }

  return (
    <ResponsiveGridLayout
      className="layout"
      layouts={{ lg: layoutItems, md: layoutItems, sm: layoutItems }}
      breakpoints={{ lg: 1200, md: 768, sm: 480 }}
      cols={{ lg: 12, md: 12, sm: 6 }}
      rowHeight={46}
      margin={[12, 12]}
      containerPadding={[14, 14]}
      draggableHandle=".widget-drag-handle"
      isDraggable={!effectiveLocked}
      isResizable={!effectiveLocked}
      onDragStop={(layout) => commitLayout(layout)}
      onResizeStop={(layout) => commitLayout(layout)}
    >
      {preset.widgets.map((widget) => {
        const effectiveRoomId = widget.roomId ?? selectedRoomId;
        const room = snapshot.rooms.find((r) => r.id === effectiveRoomId);
        const timer = snapshot.timersByRoom[effectiveRoomId];
        const items = snapshot.serviceItemsByRoom[effectiveRoomId] ?? [];
        const activeCue = items.find((i) => i.id === timer?.activeItemId)?.title ?? null;

        return (
          <div key={widget.id} className="studio-grid-item">
            <WidgetShell
              widget={widget}
              room={roomScopedTypes.has(widget.widgetType) ? room : undefined}
              isLocked={effectiveLocked}
              onRemove={isAdmin ? handleRemoveWidget : undefined}
            >
              {widget.widgetType === 'show-timer' && (
                <MemoShowTimer
                  room={room}
                  timer={timer}
                  items={items}
                  stageMessage={snapshot.stageMessagesByRoom[effectiveRoomId] ?? null}
                  canOperate={canOperateShow}
                  onCommand={onTimerCommand}
                  onOpenStageMessage={onOpenStageMessage}
                  onClearStageMessage={onClearStageMessage}
                />
              )}
              {widget.widgetType === 'over-under' && <MemoOverUnder room={room} timer={timer} />}
              {widget.widgetType === 'run-of-show' && (
                <MemoRunOfShow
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
              )}
              {widget.widgetType === 'multi-room' && (
                <MemoMultiRoom
                  rooms={snapshot.rooms}
                  timersByRoom={snapshot.timersByRoom}
                  itemsByRoom={snapshot.serviceItemsByRoom}
                  selectedRoomId={selectedRoomId}
                  onSelectRoom={onSelectRoom}
                  onCommand={onTimerCommand}
                />
              )}
              {widget.widgetType === 'audio-devices' && (
                <MemoAudioDevices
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
              )}
              {widget.widgetType === 'spl-meter' && (
                <MemoSplMeter
                  meters={audioMeters}
                  routes={snapshot.audioRoutes}
                  smaart={snapshot.smaart}
                  settings={widget.settings}
                  isAdmin={isAdmin}
                  onUpdateSettings={(next) => handleUpdateWidgetSettings(widget.id, next)}
                  onSaveAudioRoute={onSaveAudioRoute}
                  onResetLeq={onResetLeq}
                  onToggleSimulation={onToggleAudioSimulation}
                />
              )}
              {widget.widgetType === 'rta-analyzer' && (
                <MemoRta
                  spectrum={rtaSpectrum}
                  onChangeSmoothing={onChangeRtaSmoothing}
                  onToggleSimulation={onToggleAudioSimulation}
                />
              )}
              {widget.widgetType === 'propresenter' && (
                <MemoProPresenter
                  state={snapshot.proPresenter}
                  onNext={() =>
                    onShowCommand({
                      target: 'propresenter',
                      action: 'next',
                      roomId: effectiveRoomId,
                    })
                  }
                  onPrev={() =>
                    onShowCommand({
                      target: 'propresenter',
                      action: 'prev',
                      roomId: effectiveRoomId,
                    })
                  }
                  onTriggerCue={(cueName) =>
                    onShowCommand({
                      target: 'propresenter',
                      action: 'trigger_cue',
                      roomId: effectiveRoomId,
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
                      roomId: effectiveRoomId,
                    })
                  }
                />
              )}
              {widget.widgetType === 'show-control' && (
                <MemoShowControl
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
              )}
              {widget.widgetType === 'rf-wireless' && (
                <MemoRfWireless channels={snapshot.rfChannels} />
              )}
              {widget.widgetType === 'stage-gear' && (
                <MemoStageGear
                  roomId={effectiveRoomId}
                  assignments={snapshot.stageGear}
                  rfChannels={snapshot.rfChannels}
                  canOperate={canOperateShow || canOperateAudio}
                />
              )}
              {widget.widgetType === 'video-monitor' && (
                <MemoVideoMonitor
                  feeds={snapshot.videoFeeds}
                  ndiSources={snapshot.ndiSources}
                  isAdmin={isAdmin}
                  canOperate={canOperateShow}
                />
              )}
              {widget.widgetType === 'broadcast-metrics' && (
                <MemoBroadcast metrics={snapshot.broadcastMetrics} />
              )}
              {widget.widgetType === 'comms-transcript' && (
                <MemoComms lines={snapshot.commsTranscript} />
              )}
              {widget.widgetType === 'service-checklist' && (
                <MemoChecklist
                  room={room}
                  items={snapshot.checklistsByRoom[effectiveRoomId] ?? []}
                  canOperate={canOperateShow || canOperateAudio}
                  isAdmin={isAdmin}
                  onToggle={onToggleChecklist}
                  onReset={onResetChecklist}
                />
              )}
              {widget.widgetType === 'production-notes' && (
                <MemoNotes
                  room={room}
                  activeCueTitle={activeCue}
                  notes={snapshot.productionNotes}
                  canOperate={canOperateShow || canOperateAudio}
                  isAdmin={isAdmin}
                  onAddNote={onAddNote}
                  onUpdateSeverity={onUpdateNoteSeverity}
                />
              )}
              {widget.widgetType === 'console-mirror' && (
                <MemoConsoleMirror
                  state={snapshot.consoleMirror}
                  canOperate={canOperateAudio}
                  onSetModel={(model) => onConsoleCommand({ action: 'set_model', model })}
                  onSetFader={(ch, faderDb) => onConsoleCommand({ action: 'set_fader', ch, faderDb })}
                  onToggleMute={(ch) => onConsoleCommand({ action: 'toggle_mute', ch })}
                  onToggleSolo={(ch) => onConsoleCommand({ action: 'toggle_solo', ch })}
                  onToggleAutomixHold={() => onConsoleCommand({ action: 'toggle_automix_hold' })}
                  onPushPcoNames={() =>
                    onConsoleCommand({ action: 'push_pco_names', roomId: effectiveRoomId })
                  }
                />
              )}
              {widget.widgetType === 'crew-paging' && (
                <MemoCrewPaging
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
              )}
              {widget.widgetType === 'taplink-signage' && (
                <MemoTapLink
                  roomId={effectiveRoomId}
                  tapLink={snapshot.tapLink}
                  childCall={snapshot.childCallByRoom[effectiveRoomId] ?? null}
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
              )}
              {widget.widgetType === 'plugin-widget' && (
                <MemoPlugin plugins={snapshot.plugins} />
              )}
              {widget.widgetType === 'system-status' && (
                <MemoSystemStatus health={snapshot.health} />
              )}
            </WidgetShell>
          </div>
        );
      })}
    </ResponsiveGridLayout>
  );
});
