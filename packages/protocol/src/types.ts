export type OrganizationScale = 'small' | 'medium' | 'mega';
export type OperatorRole = 'admin' | 'operator' | 'audio' | 'display';

export interface OperatorAccount {
  id: string;
  username: string;
  displayName: string;
  role: OperatorRole;
  campusScope: string;
  defaultPresetId?: string | null;
  createdAt: number;
  lastLoginAt: number | null;
}

export interface OrganizationSettings {
  organizationName: string;
  scaleTier: OrganizationScale;
  requireLanAuth: boolean;
}

export interface StageMessage {
  roomId: string;
  text: string;
  level: 'info' | 'warn' | 'urgent';
  flash: boolean;
  sentBy: string;
  updatedAtMs: number;
}

export interface ProductionAlert {
  id: string;
  severity: 'warn' | 'crit';
  source: string;
  message: string;
  ts: number;
}

export type ChecklistDepartment = 'audio' | 'video' | 'lighting' | 'broadcast' | 'stage';

export interface ChecklistItem {
  id: string;
  roomId: string;
  department: ChecklistDepartment;
  label: string;
  completed: boolean;
  completedBy: string | null;
  completedAt: number | null;
  sortOrder: number;
}

export interface ProductionNote {
  id: string;
  roomId: string;
  cueTitle: string | null;
  category: 'audio' | 'video' | 'rf' | 'network' | 'general';
  severity: 'info' | 'issue' | 'resolved';
  text: string;
  author: string;
  createdAt: number;
}

export interface AuditLogEntry {
  id: string;
  actorUsername: string;
  actorRole: OperatorRole | 'guest';
  action: string;
  target: string;
  details: string;
  ts: number;
}

export type ServiceItemType = 'song' | 'message' | 'element' | 'countdown' | 'video';

export interface Room {
  id: string;
  name: string;
  campus: string;
  color: string;
  sortOrder: number;
  createdAt: number;
}

export interface ServiceItem {
  id: string;
  roomId: string;
  sortOrder: number;
  title: string;
  itemType: ServiceItemType;
  plannedDurationSec: number;
  actualDurationSec: number | null;
  songKey: string | null;
  bpm: number | null;
  arrangement: string | null;
  notes: string | null;
  pcoItemId: string | null;
  propresenterCue: string | null;
}

export type TimerStatus = 'idle' | 'running' | 'paused';
export type TimerAlertLevel = 'normal' | 'warning' | 'critical' | 'overtime';

export interface RoomTimerState {
  roomId: string;
  activeItemId: string | null;
  status: TimerStatus;
  startedAtMs: number | null;
  accumulatedMs: number;
  plannedDurationMs: number;
  cumulativeDriftMs: number;
  targetEndEpochMs: number | null;
  warnThresholdSec: number;
  criticalThresholdSec: number;
  updatedAtMs: number;
}

export type TimerAction =
  | { action: 'start' }
  | { action: 'pause' }
  | { action: 'reset' }
  | { action: 'next_item' }
  | { action: 'prev_item' }
  | { action: 'jump_to_item'; itemId: string }
  | { action: 'adjust_ms'; deltaMs: number }
  | { action: 'set_duration'; durationMs: number }
  | { action: 'update_thresholds'; warnThresholdSec: number; criticalThresholdSec: number };

export type WidgetType =
  | 'show-timer'
  | 'over-under'
  | 'run-of-show'
  | 'multi-room'
  | 'audio-devices'
  | 'spl-meter'
  | 'rta-analyzer'
  | 'propresenter'
  | 'show-control'
  | 'rf-wireless'
  | 'stage-gear'
  | 'video-monitor'
  | 'broadcast-metrics'
  | 'comms-transcript'
  | 'service-checklist'
  | 'production-notes'
  | 'console-mirror'
  | 'crew-paging'
  | 'taplink-signage'
  | 'plugin-widget'
  | 'system-status';

export interface WidgetLayout {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
}

export interface WidgetInstance {
  id: string;
  widgetType: WidgetType;
  title: string;
  roomId: string | null;
  layout: WidgetLayout;
  settings: Record<string, unknown>;
}

export interface DashboardPreset {
  id: string;
  name: string;
  role: string;
  description: string;
  isLocked: boolean;
  isDefault: boolean;
  roomScope: 'single' | 'all';
  ownerId?: string | null;
  ownerName?: string | null;
  widgets: WidgetInstance[];
  createdAt: number;
  updatedAt: number;
}

// ---------------- Audio / SPL / RTA / MIDI (Phase 2 & 3) ----------------

export type AudioDriverType = 'asio' | 'wasapi' | 'coreaudio' | 'alsa';
export type AudioRouteTarget = 'spl_rta' | 'broadcast_meter' | 'comms_stt' | 'unassigned';
export type RtaSmoothing = '1/3' | '1/6' | '1/12';

export interface AudioDeviceInfo {
  id: string;
  name: string;
  driverType: AudioDriverType;
  isDante: boolean;
  inputChannels: number;
  outputChannels: number;
  supportedSampleRates: number[];
  defaultSampleRate: number;
  available: boolean;
  clsid?: string | null;
}

export interface AudioRouteConfig {
  id: string;
  deviceId: string;
  driverType: AudioDriverType;
  channelIndex: number;
  channelLabel: string;
  targetRole: AudioRouteTarget;
  calibrationOffsetDb: number;
  enabled: boolean;
}

export interface AudioChannelMeter {
  routeId: string;
  channelIndex: number;
  rmsDbfs: number;
  peakDbfs: number;
  splDba: number;
  splDbc: number;
  splDbz: number;
  splFastDba: number;
  splSlowDba: number;
  splImpulseDba: number;
  leqDba: number;
  clipping: boolean;
}

export interface AudioMetersFrame {
  ts: number;
  engineState: 'stopped' | 'probing' | 'streaming' | 'simulated' | 'error';
  activeDeviceName: string | null;
  sampleRate: number;
  bufferSize: number;
  channels: AudioChannelMeter[];
}

export interface RtaBand {
  freqHz: number;
  magnitudeDb: number;
}

export interface RtaSpectrumFrame {
  ts: number;
  sampleRate: number;
  smoothing: RtaSmoothing;
  sourceLabel: string;
  bands: RtaBand[];
}

export interface MidiPortInfo {
  id: string;
  name: string;
  direction: 'in' | 'out';
}

export interface MidiMessageEvent {
  ts: number;
  portName: string;
  direction: 'in' | 'out';
  status: number;
  data1: number;
  data2: number;
  summary: string;
}

// ---------------- Show Control & Integrations (Phase 3) ----------------

export interface ProPresenterSlide {
  uuid: string;
  index: number;
  label: string;
  text: string;
  groupName?: string;
}

export interface ProPresenterCountdown {
  name: string;
  remainingSec: number;
  overrun: boolean;
}

export interface ProPresenterState {
  connected: boolean;
  mode: 'live' | 'simulator';
  host: string;
  port: number;
  activePresentationName: string;
  activeCueName: string;
  autoTrackEnabled: boolean;
  currentSlide: ProPresenterSlide | null;
  nextSlide: ProPresenterSlide | null;
  countdowns?: ProPresenterCountdown[];
  playlistItems: Array<{ uuid: string; name: string; cueMatch: string }>;
}

export interface ObsState {
  connected: boolean;
  streaming: boolean;
  recording: boolean;
  programScene: string;
  previewScene: string;
  scenes: string[];
  fps: number;
  droppedFrames: number;
  kbps: number;
}

export interface VmixState {
  connected: boolean;
  streaming: boolean;
  recording: boolean;
  activeInput: number;
  previewInput: number;
  inputs: Array<{ number: number; title: string; type: string }>;
}

export interface QsysControlValue {
  name: string;
  value: number;
  stringValue: string;
  type: 'gain' | 'mute' | 'snapshot' | 'diy';
}

export interface QsysState {
  connected: boolean;
  mode: 'qsys-qrc' | 'diy-adapter' | 'simulator';
  host: string;
  designName: string;
  controls: QsysControlValue[];
}

export interface CompanionState {
  connected: boolean;
  host: string;
  port: number;
  lastPressedButton: string | null;
  buttons: Array<{
    id: string;
    page: number;
    row: number;
    col: number;
    label: string;
    color: string;
  }>;
}

export type AutomationTriggerType =
  | 'item.transition'
  | 'timer.threshold'
  | 'propresenter.slide_change'
  | 'midi.note'
  | 'osc.address';

export type AutomationActionType =
  | 'osc.send'
  | 'midi.send'
  | 'companion.press'
  | 'obs.scene'
  | 'vmix.cut'
  | 'qsys.set_control'
  | 'timer.command';

export interface AutomationRule {
  id: string;
  name: string;
  enabled: boolean;
  triggerType: AutomationTriggerType;
  triggerMatch: string;
  actionType: AutomationActionType;
  actionConfig: Record<string, unknown>;
  lastFiredAt: number | null;
}

export interface IntegrationConfigRecord {
  id: string;
  provider:
    | 'pco'
    | 'propresenter'
    | 'obs'
    | 'vmix'
    | 'qsys'
    | 'diy_dsp'
    | 'companion'
    | 'osc'
    | 'smaart'
    | 'shure'
    | 'sennheiser'
    | 'resi'
    | 'youtube'
    | 'facebook'
    | 'prodcom'
    | 'ndi';
  roomId: string | null;
  enabled: boolean;
  config: Record<string, unknown>;
  updatedAt: number;
}

// ---------------- RF, Smaart, Video, Comms, Analytics (Phase 4) ----------------

export interface RfChannelTelemetry {
  id: string;
  vendor: 'shure' | 'sennheiser';
  model: string;
  channelName: string;
  frequencyMhz: string;
  batteryBars: number;
  batteryMinutes: number;
  rfSignalDbm: number;
  audioLevelDbfs: number;
  muted: boolean;
  online: boolean;
}

export interface SmaartTelemetry {
  connected: boolean;
  host: string;
  splDba: number;
  splDbc: number;
  leq15mDba: number;
  peakHz: number;
}

export interface StageGearAssignment {
  id: string;
  roomId: string;
  memberName: string;
  role: string;
  micChannel: string;
  rfChannelId: string | null;
  bodypackId: string | null;
  iemMix: string;
  stageInput: string;
}

export interface PcoServiceType {
  id: string;
  name: string;
}

export interface PcoPlanSummary {
  id: string;
  serviceTypeId: string;
  title: string;
  dates: string;
  sortDate: string;
  seriesTitle: string | null;
}

export interface PcoLiveStatus {
  connected: boolean;
  liveId: string | null;
  hasControl: boolean;
  controllerName: string | null;
  currentPcoItemId: string | null;
  lastError: string | null;
  lastSyncedAtMs: number | null;
}

export interface NdiDiscoveredSource {
  id: string;
  name: string;
  host: string;
  ip: string;
  port: number;
  groups: string;
  lastSeenMs: number;
}

export interface VideoFeedState {
  id: string;
  label: string;
  sourceType: 'ndi' | 'rtmp' | 'hls' | 'resi';
  url: string;
  status: 'online' | 'buffering' | 'offline';
  bitrateKbps: number;
  avSyncMs: number;
  encoderName?: string;
}

export interface BroadcastMetricsState {
  youtube: {
    connected: boolean;
    status: 'live' | 'ready' | 'offline';
    concurrentViewers: number;
    health: 'good' | 'ok' | 'bad';
    title: string;
  };
  facebook: {
    connected: boolean;
    status: 'live' | 'offline';
    concurrentViewers: number;
    title: string;
  };
  resi: {
    connected: boolean;
    encoderStatus: 'streaming' | 'idle' | 'offline';
    bitrateKbps: number;
    avSyncMs: number;
    bufferHealthPct: number;
  };
}

export interface CommsTranscriptLine {
  id: string;
  ts: number;
  speaker: string;
  channel: string;
  text: string;
  source: 'prodcom' | 'asio_stt' | 'simulator';
}

export interface TelemetryLogEntry {
  id: number;
  roomId: string;
  serviceItemId: string | null;
  tsMs: number;
  metricType: string;
  valueNum: number;
  metaJson: string | null;
}

export interface PostServiceReport {
  generatedAtMs: number;
  roomId: string;
  roomName: string;
  totalPlannedSec: number;
  totalActualSec: number;
  netDriftSec: number;
  itemBreakdown: Array<{
    id: string;
    title: string;
    itemType: ServiceItemType;
    plannedSec: number;
    actualSec: number;
    deltaSec: number;
    avgSplDba: number | null;
    peakSplDba: number | null;
  }>;
  splSeries: Array<{ tsMs: number; value: number; serviceItemId: string | null }>;
  viewerSeries: Array<{ tsMs: number; youtube: number; facebook: number }>;
}

// ---------------- Plugins & Future Targets (Phase 5) ----------------

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  entry: string;
  permissions: string[];
  widgetTitle?: string;
}

export interface InstalledPlugin {
  manifest: PluginManifest;
  enabled: boolean;
  sourcePath: string;
  lastOutput: Record<string, unknown> | null;
  error: string | null;
}

export interface CommunityPluginEntry {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  repoUrl: string;
  installed: boolean;
}

export interface SystemHealth {
  serverVersion: string;
  platform: string;
  uptimeSec: number;
  port: number;
  lanUrls: string[];
  connectedClients: number;
  audioEngineStatus: 'connected' | 'starting' | 'disconnected' | 'error';
  serverTimeMs: number;
  telemetryLoggingActive: boolean;
}

export interface Esp32TelemetryFrame {
  roomId: string;
  remainingSec: number;
  driftSec: number;
  alert: TimerAlertLevel;
  activeTitle: string;
  songKey: string | null;
  bpm: number | null;
  tally: 'idle' | 'preview' | 'program';
}

export type ConsoleModel = 'x32' | 'm32' | 'sq' | 'avantis' | 'dlive' | 'simulator';

export interface ConsoleChannelStrip {
  ch: number;
  label: string;
  color: string;
  faderDb: number;
  muted: boolean;
  solo: boolean;
  phantom48v: boolean;
  meterLevel: number;
  automixGroup: boolean;
}

export interface ConsoleMirrorState {
  model: ConsoleModel;
  connected: boolean;
  host: string;
  automixHold: boolean;
  lastPcoPushAt: number | null;
  channels: ConsoleChannelStrip[];
}

export interface CrewPage {
  id: string;
  targetOperatorId: string | null;
  targetDisplayName: string;
  senderName: string;
  message: string;
  urgent: boolean;
  createdAt: number;
  confirmedBy: string[];
  confirmedAt: number | null;
}

export interface CrewPresenceMember {
  operatorId: string | null;
  username: string;
  displayName: string;
  role: OperatorRole | 'guest';
  deviceLabel: string;
  checkedIn: boolean;
  connectedAt: number;
  lastSeenAt: number;
}

export interface TapLinkRule {
  id: string;
  cueMatch: string;
  label: string;
  targetUrl: string;
}

export interface TapLinkState {
  defaultUrl: string;
  activeLabel: string;
  activeUrl: string;
  matchedCue: string | null;
  tapCount: number;
  rules: TapLinkRule[];
}

export interface ChildCallAlert {
  roomId: string;
  code: string;
  note: string;
  sentBy: string;
  updatedAtMs: number;
}

export interface ServiceTimingEntry {
  id: string;
  roomId: string;
  title: string;
  plannedSec: number;
  actualSec: number;
  varianceSec: number;
  completedAt: number;
}

export interface SystemSnapshot {
  serverTimeMs: number;
  setupCompleted: boolean;
  orgSettings: OrganizationSettings;
  operators: OperatorAccount[];
  rooms: Room[];
  serviceItemsByRoom: Record<string, ServiceItem[]>;
  timersByRoom: Record<string, RoomTimerState>;
  stageMessagesByRoom: Record<string, StageMessage | null>;
  checklistsByRoom: Record<string, ChecklistItem[]>;
  productionNotes: ProductionNote[];
  auditLog: AuditLogEntry[];
  presets: DashboardPreset[];
  activePresetId: string;
  audioDevices: AudioDeviceInfo[];
  audioRoutes: AudioRouteConfig[];
  audioMeters: AudioMetersFrame;
  rtaSpectrum: RtaSpectrumFrame;
  midiPorts: MidiPortInfo[];
  recentMidiEvents: MidiMessageEvent[];
  proPresenter: ProPresenterState;
  pcoLive: PcoLiveStatus;
  obs: ObsState;
  vmix: VmixState;
  qsys: QsysState;
  companion: CompanionState;
  automationRules: AutomationRule[];
  integrationConfigs: IntegrationConfigRecord[];
  rfChannels: RfChannelTelemetry[];
  smaart: SmaartTelemetry;
  stageGear: StageGearAssignment[];
  ndiSources: NdiDiscoveredSource[];
  videoFeeds: VideoFeedState[];
  broadcastMetrics: BroadcastMetricsState;
  commsTranscript: CommsTranscriptLine[];
  consoleMirror: ConsoleMirrorState;
  crewPages: CrewPage[];
  crewPresence: CrewPresenceMember[];
  tapLink: TapLinkState;
  childCallByRoom: Record<string, ChildCallAlert | null>;
  serviceTimingHistory: ServiceTimingEntry[];
  plugins: InstalledPlugin[];
  alerts: ProductionAlert[];
  health: SystemHealth;
}

export type WsClientMessage =
  | {
      type: 'client.hello';
      payload: { clientName: string; role: string; token?: string | null };
    }
  | {
      type: 'client.auth';
      payload: { token: string | null };
    }
  | {
      type: 'timer.command';
      roomId: string;
      payload: TimerAction;
    }
  | {
      type: 'preset.activate';
      payload: { presetId: string };
    }
  | {
      type: 'preset.save_layout';
      payload: { presetId: string; widgets: WidgetInstance[] };
    }
  | {
      type: 'preset.toggle_lock';
      payload: { presetId: string; isLocked: boolean };
    }
  | {
      type: 'audio.command';
      payload:
        | { action: 'refresh_devices' }
        | { action: 'set_route'; route: AudioRouteConfig }
        | { action: 'toggle_simulation'; enabled: boolean }
        | { action: 'start_capture'; deviceId: string; sampleRate: number; bufferSize: number }
        | { action: 'stop_capture' }
        | { action: 'reset_leq' }
        | { action: 'set_rta_smoothing'; smoothing: RtaSmoothing };
    }
  | {
      type: 'stage.command';
      roomId: string;
      payload:
        | { action: 'send'; text: string; level: 'info' | 'warn' | 'urgent'; flash: boolean; sentBy: string }
        | { action: 'clear' };
    }
  | {
      type: 'show.command';
      payload:
        | {
            target: 'propresenter';
            action:
              | 'next'
              | 'prev'
              | 'trigger_cue'
              | 'toggle_autotrack'
              | 'clear_all'
              | 'clear_text'
              | 'clear_media'
              | 'clear_props';
            roomId?: string;
            cueName?: string;
            enabled?: boolean;
          }
        | { target: 'obs'; action: 'set_scene' | 'toggle_stream' | 'toggle_record' | 'sync'; sceneName?: string }
        | { target: 'vmix'; action: 'cut' | 'preview'; input?: number }
        | { target: 'qsys'; action: 'set_control'; name: string; value: number }
        | { target: 'companion'; action: 'press'; page: number; row: number; col: number }
        | { target: 'pco'; action: 'sync_demo' | 'sync_live'; roomId: string };
    }
  | {
      type: 'console.command';
      payload:
        | { action: 'set_model'; model: ConsoleModel; host?: string }
        | { action: 'set_fader'; ch: number; faderDb: number }
        | { action: 'toggle_mute'; ch: number; muted?: boolean }
        | { action: 'toggle_solo'; ch: number }
        | { action: 'toggle_automix_hold'; enabled?: boolean }
        | { action: 'push_pco_names'; roomId: string };
    }
  | {
      type: 'crew.command';
      payload:
        | {
            action: 'send_page';
            targetOperatorId: string | null;
            message: string;
            urgent: boolean;
          }
        | { action: 'confirm_page'; pageId: string }
        | { action: 'check_in'; checkedIn: boolean };
    }
  | {
      type: 'taplink.command';
      payload:
        | { action: 'child_call_set'; roomId: string; code: string; note?: string }
        | { action: 'child_call_clear'; roomId: string };
    };

export type WsServerMessage =
  | { type: 'system.snapshot'; ts: number; payload: SystemSnapshot }
  | { type: 'timer.state'; ts: number; roomId: string; payload: RoomTimerState }
  | { type: 'ros.updated'; ts: number; roomId: string; payload: ServiceItem[] }
  | { type: 'preset.updated'; ts: number; payload: { presets: DashboardPreset[]; activePresetId: string } }
  | { type: 'audio.devices'; ts: number; payload: AudioDeviceInfo[] }
  | { type: 'audio.routes'; ts: number; payload: AudioRouteConfig[] }
  | { type: 'audio.meters'; ts: number; payload: AudioMetersFrame }
  | { type: 'audio.rta'; ts: number; payload: RtaSpectrumFrame }
  | { type: 'midi.event'; ts: number; payload: MidiMessageEvent }
  | { type: 'show.state'; ts: number; payload: Partial<Pick<SystemSnapshot, 'proPresenter' | 'pcoLive' | 'obs' | 'vmix' | 'qsys' | 'companion' | 'automationRules'>> }
  | { type: 'telemetry.state'; ts: number; payload: Partial<Pick<SystemSnapshot, 'rfChannels' | 'smaart' | 'stageGear' | 'ndiSources' | 'videoFeeds' | 'broadcastMetrics' | 'commsTranscript' | 'consoleMirror' | 'crewPages' | 'crewPresence' | 'tapLink' | 'childCallByRoom' | 'serviceTimingHistory' | 'plugins' | 'alerts'>> }
  | { type: 'stage.message'; ts: number; roomId: string; payload: StageMessage | null }
  | { type: 'checklist.updated'; ts: number; roomId: string; payload: ChecklistItem[] }
  | { type: 'notes.updated'; ts: number; payload: ProductionNote[] }
  | { type: 'audit.updated'; ts: number; payload: AuditLogEntry[] }
  | { type: 'settings.updated'; ts: number; payload: { setupCompleted: boolean; orgSettings?: OrganizationSettings; operators?: OperatorAccount[]; integrationConfigs: IntegrationConfigRecord[]; rooms?: Room[] } }
  | { type: 'system.health'; ts: number; payload: SystemHealth }
  | { type: 'server.error'; ts: number; payload: { message: string } };
