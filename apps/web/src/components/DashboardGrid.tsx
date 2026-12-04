import { useMemo } from 'react';
import { Responsive, WidthProvider, type Layout } from 'react-grid-layout';
import type {
  AudioRouteConfig,
  DashboardPreset,
  RtaSmoothing,
  SystemSnapshot,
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
import { PluginWidget } from './widgets/PluginWidget';
import { SystemStatusWidget } from './widgets/SystemStatusWidget';

const ResponsiveGridLayout = WidthProvider(Responsive);

interface DashboardGridProps {
  preset: DashboardPreset;
  snapshot: SystemSnapshot;
  selectedRoomId: string;
  nowMs: number;
  onSelectRoom: (roomId: string) => void;
  onTimerCommand: (roomId: string, action: TimerAction) => void;
  onSaveWidgets: (widgets: WidgetInstance[]) => void;
  onRefreshAudio: () => void;
  onToggleAudioSimulation: (enabled: boolean) => void;
  onStartAudioCapture: (deviceId: string, sampleRate: number, bufferSize: number) => void;
  onStopAudioCapture: () => void;
  onResetLeq: () => void;
  onSaveAudioRoute: (route: AudioRouteConfig) => void;
  onChangeRtaSmoothing: (smoothing: RtaSmoothing) => void;
  onShowCommand: (payload: Extract<WsClientMessage, { type: 'show.command' }>['payload']) => void;
  onOpenStageMessage?: (roomId: string) => void;
  onClearStageMessage?: (roomId: string) => void;
}

export function DashboardGrid({
  preset,
  snapshot,
  selectedRoomId,
  nowMs,
  onSelectRoom,
  onTimerCommand,
  onSaveWidgets,
  onRefreshAudio,
  onToggleAudioSimulation,
  onStartAudioCapture,
  onStopAudioCapture,
  onResetLeq,
  onSaveAudioRoute,
  onChangeRtaSmoothing,
  onShowCommand,
  onOpenStageMessage,
  onClearStageMessage,
}: DashboardGridProps) {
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
    if (preset.isLocked) return;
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
    if (preset.isLocked) return;
    onSaveWidgets(preset.widgets.filter((w) => w.id !== widgetId));
  };

  const handleUpdateWidgetSettings = (widgetId: string, nextSettings: Record<string, unknown>) => {
    onSaveWidgets(
      preset.widgets.map((w) => (w.id === widgetId ? { ...w, settings: nextSettings } : w)),
    );
  };

  const roomScopedTypes = new Set(['show-timer', 'over-under', 'run-of-show', 'stage-gear']);

  return (
    <ResponsiveGridLayout
      className="layout"
      layouts={{ lg: layoutItems, md: layoutItems, sm: layoutItems }}
      breakpoints={{ lg: 1200, md: 768, sm: 480 }}
      cols={{ lg: 12, md: 12, sm: 6 }}
      rowHeight={44}
      margin={[10, 10]}
      containerPadding={[12, 12]}
      draggableHandle=".widget-drag-handle"
      isDraggable={!preset.isLocked}
      isResizable={!preset.isLocked}
      onDragStop={(layout) => commitLayout(layout)}
      onResizeStop={(layout) => commitLayout(layout)}
    >
      {preset.widgets.map((widget) => {
        const effectiveRoomId = widget.roomId ?? selectedRoomId;
        const room = snapshot.rooms.find((r) => r.id === effectiveRoomId);
        const timer = snapshot.timersByRoom[effectiveRoomId];
        const items = snapshot.serviceItemsByRoom[effectiveRoomId] ?? [];

        return (
          <div key={widget.id}>
            <WidgetShell
              widget={widget}
              room={roomScopedTypes.has(widget.widgetType) ? room : undefined}
              isLocked={preset.isLocked}
              onRemove={handleRemoveWidget}
            >
              {widget.widgetType === 'show-timer' && (
                <ShowTimerWidget
                  room={room}
                  timer={timer}
                  items={items}
                  nowMs={nowMs}
                  stageMessage={snapshot.stageMessagesByRoom[effectiveRoomId] ?? null}
                  onCommand={onTimerCommand}
                  onOpenStageMessage={
                    onOpenStageMessage ? () => onOpenStageMessage(effectiveRoomId) : undefined
                  }
                  onClearStageMessage={onClearStageMessage}
                />
              )}
              {widget.widgetType === 'over-under' && (
                <OverUnderDriftWidget room={room} timer={timer} nowMs={nowMs} />
              )}
              {widget.widgetType === 'run-of-show' && (
                <RunOfShowWidget
                  room={room}
                  timer={timer}
                  items={items}
                  pcoLive={snapshot.pcoLive}
                  onCommand={onTimerCommand}
                  onSyncPcoDemo={(rid) =>
                    onShowCommand({ target: 'pco', action: 'sync_demo', roomId: rid })
                  }
                />
              )}
              {widget.widgetType === 'multi-room' && (
                <MultiRoomOverviewWidget
                  rooms={snapshot.rooms}
                  timersByRoom={snapshot.timersByRoom}
                  itemsByRoom={snapshot.serviceItemsByRoom}
                  nowMs={nowMs}
                  selectedRoomId={selectedRoomId}
                  onSelectRoom={onSelectRoom}
                  onCommand={onTimerCommand}
                />
              )}
              {widget.widgetType === 'audio-devices' && (
                <AudioDeviceMonitorWidget
                  devices={snapshot.audioDevices}
                  routes={snapshot.audioRoutes}
                  midiPorts={snapshot.midiPorts}
                  meters={snapshot.audioMeters}
                  engineStatus={snapshot.health.audioEngineStatus}
                  onRefresh={onRefreshAudio}
                  onToggleSimulation={onToggleAudioSimulation}
                  onStartCapture={onStartAudioCapture}
                  onStopCapture={onStopAudioCapture}
                  onSaveRoute={onSaveAudioRoute}
                />
              )}
              {widget.widgetType === 'spl-meter' && (
                <SplMeterWidget
                  meters={snapshot.audioMeters}
                  routes={snapshot.audioRoutes}
                  smaart={snapshot.smaart}
                  settings={widget.settings}
                  onUpdateSettings={(next) => handleUpdateWidgetSettings(widget.id, next)}
                  onSaveAudioRoute={onSaveAudioRoute}
                  onResetLeq={onResetLeq}
                  onToggleSimulation={onToggleAudioSimulation}
                />
              )}
              {widget.widgetType === 'rta-analyzer' && (
                <RtaAnalyzerWidget
                  spectrum={snapshot.rtaSpectrum}
                  onChangeSmoothing={onChangeRtaSmoothing}
                  onToggleSimulation={onToggleAudioSimulation}
                />
              )}
              {widget.widgetType === 'propresenter' && (
                <ProPresenterWidget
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
                />
              )}
              {widget.widgetType === 'show-control' && (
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
              )}
              {widget.widgetType === 'rf-wireless' && (
                <RfWirelessWidget channels={snapshot.rfChannels} />
              )}
              {widget.widgetType === 'stage-gear' && (
                <StageGearWidget
                  roomId={effectiveRoomId}
                  assignments={snapshot.stageGear}
                  rfChannels={snapshot.rfChannels}
                />
              )}
              {widget.widgetType === 'video-monitor' && (
                <VideoMonitorWidget
                  feeds={snapshot.videoFeeds}
                  ndiSources={snapshot.ndiSources}
                />
              )}
              {widget.widgetType === 'broadcast-metrics' && (
                <BroadcastMetricsWidget metrics={snapshot.broadcastMetrics} />
              )}
              {widget.widgetType === 'comms-transcript' && (
                <CommsTranscriptWidget lines={snapshot.commsTranscript} />
              )}
              {widget.widgetType === 'plugin-widget' && (
                <PluginWidget plugins={snapshot.plugins} />
              )}
              {widget.widgetType === 'system-status' && (
                <SystemStatusWidget health={snapshot.health} />
              )}
            </WidgetShell>
          </div>
        );
      })}
    </ResponsiveGridLayout>
  );
}
