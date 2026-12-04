import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Maximize2,
  Megaphone,
  Minimize2,
  Monitor,
  Plus,
  Puzzle,
  Radio,
  Save,
  Settings,
  ShieldAlert,
  Unlock,
  Upload,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { OrganizationScale, WidgetInstance, WidgetType } from '@all-access/protocol';
import { useDashboardState } from './hooks/useDashboardState';
import { useSyncedClock } from './hooks/useSyncedClock';
import { DashboardGrid } from './components/DashboardGrid';
import { AnalyticsModal } from './components/AnalyticsModal';
import { PluginsModal } from './components/PluginsModal';
import { SetupWizardModal } from './components/SetupWizardModal';
import { SettingsModal } from './components/SettingsModal';
import { StageConfidenceView } from './components/StageConfidenceView';
import { OperatorAuthModal } from './components/OperatorAuthModal';
import { StageMessageModal } from './components/StageMessageModal';
import { SavePresetModal } from './components/SavePresetModal';

const WIDGET_CATALOG: Array<{
  type: WidgetType;
  label: string;
  description: string;
  defaultW: number;
  defaultH: number;
  roomScoped: boolean;
}> = [
  { type: 'show-timer', label: 'Show Timer', description: 'Countdown/count-up clock with cue controls & thresholds.', defaultW: 6, defaultH: 5, roomScoped: true },
  { type: 'over-under', label: 'Over / Under Drift', description: 'Live pacing offset (+Over / -Under) and projected end.', defaultW: 3, defaultH: 5, roomScoped: true },
  { type: 'run-of-show', label: 'PCO Run of Show', description: 'Service queue with song key, BPM, arrangement & PCO sync.', defaultW: 6, defaultH: 6, roomScoped: true },
  { type: 'multi-room', label: 'Multi-Room Overview', description: 'Simultaneous live clocks across auditoriums & campuses.', defaultW: 12, defaultH: 5, roomScoped: false },
  { type: 'spl-meter', label: 'SPL Meter (dBA / dBC / Leq)', description: 'Calibrated Fast/Slow/Leq meter fed by ASIO/WASAPI or Smaart.', defaultW: 3, defaultH: 5, roomScoped: false },
  { type: 'rta-analyzer', label: 'FFT RTA Spectrum Analyzer', description: '60fps Canvas RTA with 1/3, 1/6, 1/12 octave smoothing.', defaultW: 5, defaultH: 5, roomScoped: false },
  { type: 'audio-devices', label: 'ASIO / Dante & Routing', description: 'Windows ASIO/WASAPI/MIDI driver probe & channel routing.', defaultW: 6, defaultH: 6, roomScoped: false },
  { type: 'propresenter', label: 'ProPresenter Auto-Tracking', description: 'Current/Next slide previews + automatic PCO item cueing.', defaultW: 4, defaultH: 5, roomScoped: true },
  { type: 'show-control', label: 'OBS / vMix / Q-SYS / Companion', description: 'Switcher scenes, Q-SYS QRC faders, Companion deck & Rules.', defaultW: 6, defaultH: 6, roomScoped: false },
  { type: 'rf-wireless', label: 'Shure & Sennheiser RF Monitor', description: 'Live transmitter battery, RF dBm, frequency & audio peak.', defaultW: 4, defaultH: 6, roomScoped: false },
  { type: 'stage-gear', label: 'Mic, IEM & Stage Gear Roster', description: 'PCO team members mapped to RF packs, mics, and IEM mixes.', defaultW: 6, defaultH: 6, roomScoped: true },
  { type: 'video-monitor', label: 'NDI / RTMP / Resi Video Feeds', description: 'Low-latency video feed status, bitrate, and A/V sync.', defaultW: 6, defaultH: 5, roomScoped: false },
  { type: 'broadcast-metrics', label: 'YouTube, Facebook & Resi Metrics', description: 'Live concurrent viewers and Resi encoder buffer health.', defaultW: 6, defaultH: 5, roomScoped: false },
  { type: 'comms-transcript', label: 'ProdCom Live Comms Transcript', description: 'Scrolling headset transcription from ProdCom or ASIO STT.', defaultW: 6, defaultH: 5, roomScoped: false },
  { type: 'plugin-widget', label: 'Sandboxed Plugin Output', description: 'Displays live widgets from installed community plugins.', defaultW: 4, defaultH: 4, roomScoped: false },
  { type: 'system-status', label: 'System & LAN Displays', description: 'Server uptime, connected LAN screens, and display URLs.', defaultW: 4, defaultH: 5, roomScoped: false },
];

const SCALE_BADGES: Record<OrganizationScale, { label: string; style: string }> = {
  small: {
    label: '50–300',
    style: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  },
  medium: {
    label: '300–2.5K',
    style: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  },
  mega: {
    label: '2.5K–50K+',
    style: 'border-purple-500/30 bg-purple-500/10 text-purple-300',
  },
};

export function App() {
  const {
    snapshot,
    connectionState,
    clockOffsetMs,
    selectedRoomId,
    setSelectedRoomId,
    currentOperator,
    authChecked,
    loginOperator,
    logoutOperator,
    lastError,
    clearError,
    sendTimerCommand,
    sendStageMessage,
    clearStageMessage,
    activatePreset,
    saveLayout,
    togglePresetLock,
    createPreset,
    refreshAudioDevices,
    setAudioRoute,
    toggleAudioSimulation,
    startAudioCapture,
    stopAudioCapture,
    resetAudioLeq,
    setRtaSmoothing,
    sendShowCommand,
  } = useDashboardState();

  const initialQuery = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      mode: params.get('mode') === 'stage' ? ('stage' as const) : ('console' as const),
      readonly: params.get('readonly') === '1',
      room: params.get('room'),
      preset: params.get('preset'),
    };
  }, []);

  const nowMs = useSyncedClock(clockOffsetMs, 100);
  const [viewMode, setViewMode] = useState<'console' | 'stage'>(initialQuery.mode);
  const [urlParamsApplied, setUrlParamsApplied] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [showPlugins, setShowPlugins] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showWizard, setShowWizard] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showStageMessageModal, setShowStageMessageModal] = useState(false);
  const [showSavePresetModal, setShowSavePresetModal] = useState(false);
  const [wizardAutoChecked, setWizardAutoChecked] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [toast, setToast] = useState<{ kind: 'info' | 'error'; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (snapshot && !wizardAutoChecked) {
      setWizardAutoChecked(true);
      if (!snapshot.setupCompleted && initialQuery.mode !== 'stage') {
        setShowWizard(true);
      }
    }
  }, [snapshot, wizardAutoChecked, initialQuery.mode]);

  useEffect(() => {
    if (!snapshot || urlParamsApplied) return;
    setUrlParamsApplied(true);
    if (initialQuery.room && snapshot.rooms.some((r) => r.id === initialQuery.room)) {
      setSelectedRoomId(initialQuery.room);
    }
    if (initialQuery.preset && snapshot.presets.some((p) => p.id === initialQuery.preset)) {
      activatePreset(initialQuery.preset);
    }
  }, [snapshot, urlParamsApplied, initialQuery, setSelectedRoomId, activatePreset]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const activePreset =
    snapshot?.presets.find((p) => p.id === snapshot.activePresetId) ?? snapshot?.presets[0];

  const authGateRequired = Boolean(
    authChecked &&
      snapshot?.orgSettings.requireLanAuth &&
      !currentOperator &&
      !(viewMode === 'stage' && initialQuery.readonly),
  );

  const anyModalOpen =
    showAddModal ||
    showAnalytics ||
    showPlugins ||
    showSettings ||
    showWizard ||
    showAuthModal ||
    showStageMessageModal ||
    showSavePresetModal ||
    authGateRequired;

  // Live production keyboard transport shortcuts (Space = Start/Pause, ArrowLeft/Right = Prev/Next cue)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (anyModalOpen || viewMode === 'stage' || !snapshot) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        const timer = snapshot.timersByRoom[selectedRoomId];
        sendTimerCommand(selectedRoomId, {
          action: timer?.status === 'running' ? 'pause' : 'start',
        });
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        sendTimerCommand(selectedRoomId, { action: 'next_item' });
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        sendTimerCommand(selectedRoomId, { action: 'prev_item' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [anyModalOpen, viewMode, snapshot, selectedRoomId, sendTimerCommand]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen rejection in restricted embeds
    }
  };

  const handleAddWidget = (item: (typeof WIDGET_CATALOG)[number]) => {
    if (!activePreset || activePreset.isLocked) return;
    const id = `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextWidget: WidgetInstance = {
      id,
      widgetType: item.type,
      title: item.label,
      roomId: item.roomScoped ? selectedRoomId : null,
      layout: {
        i: id,
        x: 0,
        y: Infinity,
        w: item.defaultW,
        h: item.defaultH,
        minW: 3,
        minH: 3,
      },
      settings: {},
    };
    saveLayout(activePreset.id, [...activePreset.widgets, nextWidget]);
    setShowAddModal(false);
  };

  const handleExportPreset = () => {
    if (!activePreset) return;
    const blob = new Blob([JSON.stringify(activePreset, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activePreset.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setToast({ kind: 'info', message: `Exported preset "${activePreset.name}".` });
  };

  const handleImportPreset = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as {
        name?: string;
        role?: string;
        description?: string;
        roomScope?: 'single' | 'all';
        widgets?: WidgetInstance[];
      };
      if (!parsed.name || !Array.isArray(parsed.widgets)) {
        throw new Error('Invalid preset JSON format');
      }
      await createPreset({
        name: `${parsed.name} (Imported)`,
        role: parsed.role ?? 'Custom Operator',
        description: parsed.description ?? 'Imported dashboard preset',
        roomScope: parsed.roomScope ?? 'single',
        widgets: parsed.widgets,
      });
      setToast({ kind: 'info', message: `Imported preset "${parsed.name}".` });
    } catch (err) {
      setToast({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to import preset',
      });
    }
  };

  if (!snapshot || !activePreset) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-[#050608] text-slate-300">
        <Radio className="h-8 w-8 animate-pulse text-sky-400" />
        <div className="font-mono text-sm">
          Connecting to All Access Core Server ({connectionState})...
        </div>
      </div>
    );
  }

  const activeRoom = snapshot.rooms.find((r) => r.id === selectedRoomId) ?? snapshot.rooms[0];
  const activeTimer = snapshot.timersByRoom[selectedRoomId];
  const activeItems = snapshot.serviceItemsByRoom[selectedRoomId] ?? [];
  const activeStageMessage = snapshot.stageMessagesByRoom[selectedRoomId] ?? null;
  const scaleBadge = SCALE_BADGES[snapshot.orgSettings.scaleTier];
  const criticalAlerts = snapshot.alerts.filter((a) => a.severity === 'crit');
  const firstAlert = criticalAlerts[0] ?? snapshot.alerts[0] ?? null;

  if (viewMode === 'stage' && !authGateRequired) {
    return (
      <>
        <StageConfidenceView
          room={activeRoom}
          timer={activeTimer}
          items={activeItems}
          stageMessage={activeStageMessage}
          nowMs={nowMs}
          readOnly={initialQuery.readonly}
          onExitStageView={initialQuery.readonly ? undefined : () => setViewMode('console')}
        />
      </>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#050608] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-[#18202c] bg-[#080b10]/95 backdrop-blur">
        {/* Command Row 1: Identity, Scale, Room, View Switcher & Operator Session */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#121822] px-3 py-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded border border-sky-500/40 bg-sky-500/15 font-mono text-xs font-bold text-sky-300">
                AA
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold tracking-wider text-slate-100">
                    {snapshot.orgSettings.organizationName}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${scaleBadge.style}`}
                    title="Organization Production Scale Tier"
                  >
                    {scaleBadge.label}
                  </span>
                </div>
                <div className="font-mono text-[10px] text-slate-500">
                  ALL ACCESS SHOW CONTROL · v{snapshot.health.serverVersion}
                </div>
              </div>
            </div>

            <div
              className={`flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                connectionState === 'connected'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              {connectionState === 'connected' ? (
                <Wifi className="h-3 w-3" />
              ) : (
                <WifiOff className="h-3 w-3" />
              )}
              {connectionState === 'connected' ? 'LIVE BUS' : 'RECONNECTING'}
            </div>

            <select
              value={selectedRoomId}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              className="rounded border border-[#1e2633] bg-[#0e131b] px-2 py-1 text-xs font-medium text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              {snapshot.rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name} ({room.campus})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Console / Stage View Mode Switcher */}
            <div className="flex rounded border border-[#1e2633] bg-[#0b0e14] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setViewMode('console')}
                className={`flex items-center gap-1 rounded px-2 py-0.5 font-medium ${
                  viewMode === 'console'
                    ? 'bg-sky-500/20 text-sky-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LayoutDashboard className="h-3 w-3" /> Console
              </button>
              <button
                type="button"
                onClick={() => setViewMode('stage')}
                className="flex items-center gap-1 rounded px-2 py-0.5 font-medium text-slate-400 hover:text-slate-200"
                title="Switch to full-screen Stage Confidence Clock view"
              >
                <Monitor className="h-3 w-3" /> Stage View
              </button>
            </div>

            {/* Stage Message Trigger */}
            <button
              type="button"
              onClick={() => setShowStageMessageModal(true)}
              className={`flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium ${
                activeStageMessage?.text
                  ? 'border-amber-500/50 bg-amber-500/20 text-amber-200'
                  : 'border-[#1e2633] bg-[#111620] text-sky-300 hover:bg-[#1a2230]'
              }`}
              title="Send flash or info alert to stage confidence screens"
            >
              <Megaphone className="h-3.5 w-3.5" />
              Stage Msg
            </button>

            {/* Operator Session Pill */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="flex items-center gap-1.5 rounded border border-[#1e2633] bg-[#111620] px-2.5 py-1 text-xs text-slate-200 hover:border-sky-500/40"
                title="Switch operator or unlock with PIN"
              >
                <KeyRound className="h-3.5 w-3.5 text-sky-400" />
                {currentOperator ? (
                  <>
                    <span className="font-semibold">{currentOperator.displayName}</span>
                    <span className="rounded bg-sky-500/15 px-1 font-mono text-[9px] uppercase text-sky-300">
                      {currentOperator.role}
                    </span>
                  </>
                ) : (
                  <span className="text-slate-400">Station Sign In</span>
                )}
              </button>
              {currentOperator && (
                <button
                  type="button"
                  onClick={() => void logoutOperator()}
                  className="rounded border border-[#1e2633] bg-[#111620] p-1.5 text-slate-400 hover:text-red-300"
                  title="Sign out operator"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="rounded border border-[#1e2633] bg-[#111620] p-1.5 text-slate-300 hover:bg-[#1a2230]"
              title="Toggle fullscreen"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Command Row 2: Station Presets, Live Alerts Strip & Tools */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={activePreset.id}
              onChange={(e) => activatePreset(e.target.value)}
              className="rounded border border-[#1e2633] bg-[#0e131b] px-2.5 py-1 text-xs font-semibold text-sky-200 focus:border-sky-500 focus:outline-none"
            >
              {snapshot.presets.map((p) => (
                <option key={p.id} value={p.id}>
                  Preset: {p.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => togglePresetLock(activePreset.id, !activePreset.isLocked)}
              className={`flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium ${
                activePreset.isLocked
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                  : 'border-[#1e2633] bg-[#111620] text-slate-300 hover:bg-[#1a2230]'
              }`}
            >
              {activePreset.isLocked ? (
                <>
                  <Lock className="h-3.5 w-3.5" /> Locked
                </>
              ) : (
                <>
                  <Unlock className="h-3.5 w-3.5" /> Unlocked
                </>
              )}
            </button>

            <button
              type="button"
              disabled={activePreset.isLocked}
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-1 rounded border border-sky-500/30 bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" /> Add Widget
            </button>

            <button
              type="button"
              onClick={() => setShowSavePresetModal(true)}
              className="rounded border border-[#1e2633] bg-[#111620] p-1.5 text-slate-300 hover:bg-[#1a2230]"
              title="Save layout as new preset"
            >
              <Save className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleExportPreset}
              className="rounded border border-[#1e2633] bg-[#111620] p-1.5 text-slate-300 hover:bg-[#1a2230]"
              title="Export preset JSON"
            >
              <Download className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded border border-[#1e2633] bg-[#111620] p-1.5 text-slate-300 hover:bg-[#1a2230]"
              title="Import preset JSON"
            >
              <Upload className="h-3.5 w-3.5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportPreset(file);
                e.target.value = '';
              }}
            />
          </div>

          {/* Live Alerts Telemetry Strip */}
          <div className="flex min-w-0 flex-1 items-center justify-center px-2">
            {firstAlert ? (
              <div
                className={`flex max-w-full items-center gap-2 rounded border px-2.5 py-0.5 font-mono text-[10px] ${
                  firstAlert.severity === 'crit'
                    ? 'border-red-500/50 bg-red-950/50 text-red-200'
                    : 'border-amber-500/40 bg-amber-950/40 text-amber-200'
                }`}
                title={snapshot.alerts.map((a) => `${a.source}: ${a.message}`).join(' | ')}
              >
                {firstAlert.severity === 'crit' ? (
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-red-400" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                )}
                <span className="truncate">
                  [{firstAlert.source}] {firstAlert.message}
                </span>
                {snapshot.alerts.length > 1 && (
                  <span className="shrink-0 rounded bg-black/40 px-1 font-bold">
                    +{snapshot.alerts.length - 1}
                  </span>
                )}
              </div>
            ) : (
              <div className="hidden items-center gap-1.5 rounded border border-emerald-500/20 bg-emerald-950/20 px-2.5 py-0.5 font-mono text-[10px] text-emerald-300/90 md:flex">
                <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                ALL TELEMETRY NOMINAL · SPACE PLAY/PAUSE · ←/→ CUE
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowAnalytics(true)}
              className="flex items-center gap-1 rounded border border-[#1e2633] bg-[#111620] px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-[#1a2230]"
            >
              <BarChart3 className="h-3.5 w-3.5" /> Reports
            </button>

            <button
              type="button"
              onClick={() => setShowPlugins(true)}
              className="flex items-center gap-1 rounded border border-[#1e2633] bg-[#111620] px-2.5 py-1 text-xs font-medium text-purple-300 hover:bg-[#1a2230]"
            >
              <Puzzle className="h-3.5 w-3.5" /> Plugins ({snapshot.plugins.length})
            </button>

            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="flex items-center gap-1 rounded border border-[#1e2633] bg-[#111620] px-2.5 py-1 text-xs font-medium text-sky-300 hover:bg-[#1a2230]"
              title="Open Settings, Scale Tier, Operators & Integration Links"
            >
              <Settings className="h-3.5 w-3.5" /> Settings
            </button>
          </div>
        </div>
      </header>

      {lastError && (
        <div className="flex items-center justify-between border-b border-red-500/40 bg-red-500/15 px-4 py-1.5 text-xs text-red-200">
          <span>{lastError}</span>
          <button type="button" onClick={clearError} className="font-mono underline">
            Dismiss
          </button>
        </div>
      )}

      {toast && (
        <div
          className={`fixed bottom-4 right-4 z-50 flex items-center gap-2.5 rounded-lg border px-3.5 py-2 text-xs shadow-xl ${
            toast.kind === 'error'
              ? 'border-red-500/50 bg-red-950/90 text-red-100'
              : 'border-emerald-500/40 bg-[#0b1512]/95 text-emerald-100'
          }`}
        >
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="text-slate-400 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <main className="flex-1 overflow-x-hidden">
        <DashboardGrid
          preset={activePreset}
          snapshot={snapshot}
          selectedRoomId={selectedRoomId}
          nowMs={nowMs}
          onSelectRoom={setSelectedRoomId}
          onTimerCommand={sendTimerCommand}
          onSaveWidgets={(widgets) => saveLayout(activePreset.id, widgets)}
          onRefreshAudio={refreshAudioDevices}
          onToggleAudioSimulation={toggleAudioSimulation}
          onStartAudioCapture={startAudioCapture}
          onStopAudioCapture={stopAudioCapture}
          onResetLeq={resetAudioLeq}
          onSaveAudioRoute={setAudioRoute}
          onChangeRtaSmoothing={setRtaSmoothing}
          onShowCommand={sendShowCommand}
          onOpenStageMessage={() => setShowStageMessageModal(true)}
          onClearStageMessage={clearStageMessage}
        />
      </main>

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-lg border border-[#1e2633] bg-[#0b0e14] p-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#18202c] pb-2.5">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                  Add Widget to {activePreset.name}
                </h2>
                <p className="text-xs text-slate-400">
                  All 16 production modules snap to the 12-column grid.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded border border-[#1e2633] px-2 py-1 text-xs text-slate-400 hover:text-slate-100"
              >
                Close
              </button>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 overflow-auto sm:grid-cols-2">
              {WIDGET_CATALOG.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => handleAddWidget(item)}
                  className="flex flex-col items-start gap-1 rounded-md border border-[#1e2633] bg-[#080b10] p-3 text-left hover:border-sky-500/50 hover:bg-[#0e1522]"
                >
                  <span className="text-xs font-semibold text-sky-300">{item.label}</span>
                  <span className="text-[11px] text-slate-400">{item.description}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showAnalytics && (
        <AnalyticsModal roomId={selectedRoomId} onClose={() => setShowAnalytics(false)} />
      )}

      {showPlugins && <PluginsModal onClose={() => setShowPlugins(false)} />}

      {showSettings && (
        <SettingsModal
          snapshot={snapshot}
          onSaveAudioRoute={setAudioRoute}
          onRefreshAudio={refreshAudioDevices}
          onOpenWizard={() => setShowWizard(true)}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showWizard && (
        <SetupWizardModal
          snapshot={snapshot}
          onActivatePreset={activatePreset}
          onSaveAudioRoute={setAudioRoute}
          onClose={() => setShowWizard(false)}
        />
      )}

      {showStageMessageModal && (
        <StageMessageModal
          rooms={snapshot.rooms}
          selectedRoomId={selectedRoomId}
          currentMessages={snapshot.stageMessagesByRoom}
          senderName={currentOperator?.displayName ?? 'FOH'}
          onSend={sendStageMessage}
          onClear={clearStageMessage}
          onClose={() => setShowStageMessageModal(false)}
        />
      )}

      {showSavePresetModal && (
        <SavePresetModal
          defaultName={`${activePreset.name} Copy`}
          onConfirm={async (name) => {
            await createPreset({
              name,
              role: activePreset.role,
              description: activePreset.description,
              roomScope: activePreset.roomScope,
              widgets: activePreset.widgets,
            });
            setToast({ kind: 'info', message: `Saved new preset "${name}".` });
          }}
          onClose={() => setShowSavePresetModal(false)}
        />
      )}

      {(authGateRequired || showAuthModal) && (
        <OperatorAuthModal
          operators={snapshot.operators}
          required={authGateRequired}
          onLogin={loginOperator}
          onClose={authGateRequired ? undefined : () => setShowAuthModal(false)}
        />
      )}
    </div>
  );
}
