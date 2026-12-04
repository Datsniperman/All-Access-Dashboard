import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clapperboard,
  Crown,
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
import { ShowCallerView } from './components/ShowCallerView';
import { AnalyticsModal } from './components/AnalyticsModal';
import { PluginsModal } from './components/PluginsModal';
import { SetupWizardModal } from './components/SetupWizardModal';
import { SettingsModal } from './components/SettingsModal';
import { StageConfidenceView } from './components/StageConfidenceView';
import { OperatorAuthModal } from './components/OperatorAuthModal';
import { StageMessageModal } from './components/StageMessageModal';
import { SavePresetModal } from './components/SavePresetModal';

const WIDGET_CATALOG: Array<{
  category: string;
  type: WidgetType;
  label: string;
  description: string;
  defaultW: number;
  defaultH: number;
  roomScoped: boolean;
}> = [
  { category: 'Timing & Cues', type: 'show-timer', label: 'Show Timer', description: 'Countdown/count-up clock with cue controls, quick timers & thresholds.', defaultW: 6, defaultH: 5, roomScoped: true },
  { category: 'Timing & Cues', type: 'over-under', label: 'Over / Under Drift', description: 'Live pacing offset (+Over / -Under) and projected end time.', defaultW: 3, defaultH: 5, roomScoped: true },
  { category: 'Timing & Cues', type: 'run-of-show', label: 'PCO & Manual Run of Show', description: 'Full service cue sheet with song key, BPM, inline editing & PCO sync.', defaultW: 6, defaultH: 6, roomScoped: true },
  { category: 'Timing & Cues', type: 'multi-room', label: 'Multi-Room Overview', description: 'Simultaneous live clocks across auditoriums & campuses.', defaultW: 12, defaultH: 5, roomScoped: false },
  { category: 'Operations', type: 'service-checklist', label: 'Pre-Service Readiness Checklist', description: 'Department sign-offs (Audio, Video, Broadcast, Lighting, Stage).', defaultW: 6, defaultH: 5, roomScoped: true },
  { category: 'Operations', type: 'production-notes', label: 'Shift Handover & Production Notes', description: 'Timestamped service notes & incident tracker linked to active cues.', defaultW: 6, defaultH: 5, roomScoped: true },
  { category: 'Audio & Acoustics', type: 'spl-meter', label: 'SPL Meter (dBA / dBC / Leq)', description: 'Calibrated Fast/Slow/Leq meter fed by ASIO/WASAPI or Smaart.', defaultW: 3, defaultH: 5, roomScoped: false },
  { category: 'Audio & Acoustics', type: 'rta-analyzer', label: 'FFT RTA Spectrum Analyzer', description: '60fps Canvas RTA with 1/3, 1/6, 1/12 octave smoothing.', defaultW: 5, defaultH: 5, roomScoped: false },
  { category: 'Audio & Acoustics', type: 'audio-devices', label: 'ASIO / Dante & Routing', description: 'Windows ASIO/WASAPI/MIDI driver probe & channel routing matrix.', defaultW: 6, defaultH: 6, roomScoped: false },
  { category: 'Show Control', type: 'propresenter', label: 'ProPresenter Auto-Tracking', description: 'Current/Next slide previews + automatic PCO item cueing.', defaultW: 4, defaultH: 5, roomScoped: true },
  { category: 'Show Control', type: 'show-control', label: 'OBS / vMix / Q-SYS / Companion', description: 'Switcher scenes, Q-SYS QRC faders, Companion deck & Automation Rules.', defaultW: 6, defaultH: 6, roomScoped: false },
  { category: 'Stage & Video', type: 'rf-wireless', label: 'Shure & Sennheiser RF Monitor', description: 'Live transmitter battery, RF dBm, frequency & audio peak.', defaultW: 4, defaultH: 6, roomScoped: false },
  { category: 'Stage & Video', type: 'stage-gear', label: 'Mic, IEM & Stage Gear Roster', description: 'Team members mapped to RF packs, mics, and IEM mixes.', defaultW: 6, defaultH: 6, roomScoped: true },
  { category: 'Stage & Video', type: 'video-monitor', label: 'NDI / RTMP / Resi Video Feeds', description: 'Low-latency video feed status, bitrate, and NDI discovery.', defaultW: 6, defaultH: 5, roomScoped: false },
  { category: 'Broadcast & System', type: 'broadcast-metrics', label: 'YouTube, Facebook & Resi Metrics', description: 'Live concurrent viewers and Resi encoder buffer health.', defaultW: 6, defaultH: 5, roomScoped: false },
  { category: 'Broadcast & System', type: 'comms-transcript', label: 'ProdCom Live Comms Transcript', description: 'Scrolling headset transcription from ProdCom or ASIO STT.', defaultW: 6, defaultH: 5, roomScoped: false },
  { category: 'Broadcast & System', type: 'plugin-widget', label: 'Sandboxed Plugin Output', description: 'Displays live widgets from installed community plugins.', defaultW: 4, defaultH: 4, roomScoped: false },
  { category: 'Broadcast & System', type: 'system-status', label: 'System & LAN Displays', description: 'Server uptime, connected LAN screens, and display URLs.', defaultW: 4, defaultH: 5, roomScoped: false },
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
    isAdmin,
    canOperateShow,
    canOperateAudio,
    loginOperator,
    logoutOperator,
    changeOwnPin,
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
    deleteAudioRoute,
    toggleAudioSimulation,
    startAudioCapture,
    stopAudioCapture,
    resetAudioLeq,
    setRtaSmoothing,
    sendShowCommand,
    toggleChecklistItem,
    resetChecklist,
    addProductionNote,
    updateNoteSeverity,
  } = useDashboardState();

  const initialQuery = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const modeParam = params.get('mode');
    return {
      mode:
        modeParam === 'stage'
          ? ('stage' as const)
          : modeParam === 'caller'
            ? ('caller' as const)
            : ('console' as const),
      readonly: params.get('readonly') === '1',
      room: params.get('room'),
      preset: params.get('preset'),
    };
  }, []);

  const nowMs = useSyncedClock(clockOffsetMs, 100);
  const [viewMode, setViewMode] = useState<'console' | 'caller' | 'stage'>(initialQuery.mode);
  const [urlParamsApplied, setUrlParamsApplied] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [showPlugins, setShowPlugins] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showWizard, setShowWizard] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authPreferAdmin, setAuthPreferAdmin] = useState(false);
  const [showStageMessageModal, setShowStageMessageModal] = useState(false);
  const [showSavePresetModal, setShowSavePresetModal] = useState(false);
  const [showAlertsDrawer, setShowAlertsDrawer] = useState(false);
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
      if (anyModalOpen || viewMode === 'stage' || !snapshot || !canOperateShow) return;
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
  }, [anyModalOpen, viewMode, snapshot, canOperateShow, selectedRoomId, sendTimerCommand]);

  const openAuthPrompt = (preferAdmin = false) => {
    setAuthPreferAdmin(preferAdmin);
    setShowAuthModal(true);
  };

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
    if (!isAdmin) {
      openAuthPrompt(true);
      return;
    }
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
    if (!isAdmin) {
      openAuthPrompt(true);
      return;
    }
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
      const res = await createPreset({
        name: `${parsed.name} (Imported)`,
        role: parsed.role ?? 'Custom Operator',
        description: parsed.description ?? 'Imported dashboard preset',
        roomScope: parsed.roomScope ?? 'single',
        widgets: parsed.widgets,
      });
      if (res) {
        setToast({ kind: 'info', message: `Imported preset "${parsed.name}".` });
      }
    } catch (err) {
      setToast({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to import preset',
      });
    }
  };

  if (!snapshot || !activePreset) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-4 bg-[#05070c] text-slate-300">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-500/30 bg-sky-500/10 shadow-[0_0_40px_rgba(56,189,248,0.2)]">
          <Radio className="h-7 w-7 animate-pulse text-sky-400" />
        </div>
        <div className="font-mono text-sm tracking-wide">
          Connecting to All Access Core Server ({connectionState})...
        </div>
      </div>
    );
  }

  const activeRoom = snapshot.rooms.find((r) => r.id === selectedRoomId) ?? snapshot.rooms[0];
  const activeTimer = snapshot.timersByRoom[selectedRoomId];
  const activeItems = snapshot.serviceItemsByRoom[selectedRoomId] ?? [];
  const activeChecklist = snapshot.checklistsByRoom[selectedRoomId] ?? [];
  const activeStageMessage = snapshot.stageMessagesByRoom[selectedRoomId] ?? null;
  const scaleBadge = SCALE_BADGES[snapshot.orgSettings.scaleTier];
  const criticalAlerts = snapshot.alerts.filter((a) => a.severity === 'crit');
  const firstAlert = criticalAlerts[0] ?? snapshot.alerts[0] ?? null;
  const wallTimeStr = new Date(nowMs).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  if (viewMode === 'stage' && !authGateRequired) {
    return (
      <StageConfidenceView
        room={activeRoom}
        timer={activeTimer}
        items={activeItems}
        stageMessage={activeStageMessage}
        nowMs={nowMs}
        readOnly={initialQuery.readonly}
        onExitStageView={initialQuery.readonly ? undefined : () => setViewMode('console')}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col text-slate-100">
      <header className="studio-header-bar sticky top-0 z-30">
        {/* Top Row: Brand, Org Scale, Live Rooms, View Mode & Operator Session */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-2">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-400/40 bg-gradient-to-br from-sky-500/25 to-indigo-500/25 font-mono text-xs font-extrabold text-cyan-200 shadow-[0_0_20px_rgba(56,189,248,0.18)]">
                AA
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold tracking-wide text-slate-100">
                    {snapshot.orgSettings.organizationName}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${scaleBadge.style}`}
                    title="Organization Production Scale Tier"
                  >
                    {scaleBadge.label}
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono text-[10px] text-slate-500">
                  <span>SHOW CONTROL · v{snapshot.health.serverVersion}</span>
                  <span>·</span>
                  <span className="tabular-nums text-slate-400">{wallTimeStr}</span>
                </div>
              </div>
            </div>

            <div
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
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

            {/* Room Quick Switcher Pills */}
            {snapshot.rooms.length <= 4 ? (
              <div className="hidden items-center gap-1 rounded-xl border border-white/[0.06] bg-black/30 p-0.5 md:flex">
                {snapshot.rooms.map((room) => {
                  const selected = room.id === selectedRoomId;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => setSelectedRoomId(room.id)}
                      className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${
                        selected
                          ? 'bg-white/[0.1] text-white shadow-sm'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: room.color }}
                      />
                      {room.name}
                    </button>
                  );
                })}
              </div>
            ) : null}

            <select
              value={selectedRoomId}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              className={`studio-input px-2.5 py-1 text-xs font-medium ${
                snapshot.rooms.length <= 4 ? 'md:hidden' : ''
              }`}
            >
              {snapshot.rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name} ({room.campus})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented View Mode Switcher */}
            <div className="flex rounded-xl border border-white/[0.08] bg-black/40 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setViewMode('console')}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition-colors ${
                  viewMode === 'console'
                    ? 'bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" /> Console
              </button>
              <button
                type="button"
                onClick={() => setViewMode('caller')}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition-colors ${
                  viewMode === 'caller'
                    ? 'bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Focused Show Caller / Director transport console"
              >
                <Clapperboard className="h-3.5 w-3.5" /> Show Caller
              </button>
              <button
                type="button"
                onClick={() => setViewMode('stage')}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium text-slate-400 transition-colors hover:text-slate-200"
                title="Switch to full-screen Stage Confidence screen"
              >
                <Monitor className="h-3.5 w-3.5" /> Stage Screen
              </button>
            </div>

            <button
              type="button"
              disabled={!canOperateShow}
              onClick={() => setShowStageMessageModal(true)}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 ${
                activeStageMessage?.text
                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-100'
                  : 'border-white/10 bg-white/[0.04] text-sky-200 hover:bg-white/[0.08]'
              }`}
              title="Send flash or info alert to stage confidence screens"
            >
              <Megaphone className="h-3.5 w-3.5" />
              Stage Msg
            </button>

            {/* Operator Role & Admin Session Chip */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => openAuthPrompt(false)}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition-colors ${
                  isAdmin
                    ? 'border-amber-400/40 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25'
                    : 'border-white/10 bg-white/[0.04] text-slate-200 hover:border-sky-400/40'
                }`}
                title="Switch operator or unlock Admin backend controls"
              >
                {isAdmin ? (
                  <Crown className="h-3.5 w-3.5 text-amber-400" />
                ) : (
                  <KeyRound className="h-3.5 w-3.5 text-sky-400" />
                )}
                {currentOperator ? (
                  <>
                    <span className="font-semibold">{currentOperator.displayName}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                        isAdmin
                          ? 'bg-amber-400/25 text-amber-200'
                          : 'bg-sky-500/20 text-sky-200'
                      }`}
                    >
                      {currentOperator.role}
                    </span>
                  </>
                ) : (
                  <span className="flex items-center gap-1 text-slate-300">
                    <Lock className="h-3 w-3 text-amber-400" /> Sign In (Backend Locked)
                  </span>
                )}
              </button>
              {currentOperator && (
                <button
                  type="button"
                  onClick={() => void logoutOperator()}
                  className="rounded-xl border border-white/10 bg-white/[0.04] p-1.5 text-slate-400 hover:text-red-300"
                  title="Sign out operator"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="rounded-xl border border-white/10 bg-white/[0.04] p-1.5 text-slate-300 hover:bg-white/[0.08]"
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

        {/* Bottom Command Sub-Bar: Presets, Admin Layout Tools, Live Alerts & System Modals */}
        <div className="relative flex flex-wrap items-center justify-between gap-2 px-4 py-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={activePreset.id}
              onChange={(e) => activatePreset(e.target.value)}
              className="studio-input px-2.5 py-1 text-xs font-semibold text-sky-200"
            >
              {snapshot.presets.map((p) => (
                <option key={p.id} value={p.id}>
                  Preset: {p.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                isAdmin
                  ? togglePresetLock(activePreset.id, !activePreset.isLocked)
                  : openAuthPrompt(true)
              }
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                !isAdmin
                  ? 'border-white/[0.06] bg-white/[0.02] text-slate-500 hover:text-amber-300'
                  : activePreset.isLocked
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                    : 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/[0.08]'
              }`}
              title={
                isAdmin
                  ? 'Lock or unlock widget drag & resize'
                  : 'Admin login required to unlock or edit preset layouts'
              }
            >
              {activePreset.isLocked || !isAdmin ? (
                <>
                  <Lock className="h-3.5 w-3.5" /> {isAdmin ? 'Locked' : 'Admin Layout Lock'}
                </>
              ) : (
                <>
                  <Unlock className="h-3.5 w-3.5" /> Unlocked
                </>
              )}
            </button>

            {isAdmin && (
              <>
                <button
                  type="button"
                  disabled={activePreset.isLocked}
                  onClick={() => setShowAddModal(true)}
                  className="flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Widget
                </button>

                <button
                  type="button"
                  onClick={() => setShowSavePresetModal(true)}
                  className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-slate-300 hover:bg-white/[0.08]"
                  title="Save layout as new preset (Admin)"
                >
                  <Save className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={handleExportPreset}
                  className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-slate-300 hover:bg-white/[0.08]"
                  title="Export preset JSON"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-slate-300 hover:bg-white/[0.08]"
                  title="Import preset JSON (Admin)"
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
              </>
            )}
          </div>

          {/* Live Alerts Telemetry Pill */}
          <div className="flex min-w-0 flex-1 items-center justify-center px-2">
            {firstAlert ? (
              <button
                type="button"
                onClick={() => setShowAlertsDrawer((v) => !v)}
                className={`flex max-w-full items-center gap-2 rounded-full border px-3 py-0.5 font-mono text-[10px] transition-colors ${
                  firstAlert.severity === 'crit'
                    ? 'border-red-500/50 bg-red-950/60 text-red-200 hover:bg-red-950/80'
                    : 'border-amber-500/40 bg-amber-950/40 text-amber-200 hover:bg-amber-950/60'
                }`}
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
                  <span className="shrink-0 rounded-full bg-black/40 px-1.5 font-bold">
                    +{snapshot.alerts.length - 1}
                  </span>
                )}
              </button>
            ) : (
              <div className="hidden items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-950/20 px-3 py-0.5 font-mono text-[10px] text-emerald-300/90 lg:flex">
                <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                ALL TELEMETRY NOMINAL · SPACE PLAY/PAUSE · ←/→ CUE
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowAnalytics(true)}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-white/[0.08]"
            >
              <BarChart3 className="h-3.5 w-3.5" /> Reports & Audit
            </button>

            <button
              type="button"
              onClick={() => setShowPlugins(true)}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-purple-300 hover:bg-white/[0.08]"
            >
              <Puzzle className="h-3.5 w-3.5" /> Plugins ({snapshot.plugins.length})
            </button>

            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-sky-200 hover:bg-white/[0.08]"
              title={isAdmin ? 'Open Backend Settings' : 'View Settings (Admin required to edit)'}
            >
              {!isAdmin && <Lock className="h-3 w-3 text-amber-400" />}
              <Settings className="h-3.5 w-3.5" /> Settings
            </button>
          </div>

          {showAlertsDrawer && snapshot.alerts.length > 0 && (
            <div className="studio-card absolute left-1/2 top-full z-40 mt-1 w-full max-w-md -translate-x-1/2 rounded-xl p-3 shadow-2xl">
              <div className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-200">
                <span>Active Telemetry Alerts ({snapshot.alerts.length})</span>
                <button
                  type="button"
                  onClick={() => setShowAlertsDrawer(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-1.5 text-xs">
                {snapshot.alerts.map((a) => (
                  <div
                    key={a.id}
                    className={`rounded-lg border px-2.5 py-1.5 ${
                      a.severity === 'crit'
                        ? 'border-red-500/40 bg-red-950/35 text-red-200'
                        : 'border-amber-500/35 bg-amber-950/25 text-amber-200'
                    }`}
                  >
                    <span className="mr-1.5 font-mono text-[10px] font-bold uppercase">
                      [{a.source}]
                    </span>
                    {a.message}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </header>

      {lastError && (
        <div className="flex items-center justify-between border-b border-red-500/40 bg-red-950/50 px-4 py-1.5 text-xs text-red-200">
          <span>{lastError}</span>
          <button type="button" onClick={clearError} className="font-mono underline">
            Dismiss
          </button>
        </div>
      )}

      {toast && (
        <div
          className={`fixed bottom-4 right-4 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-xs shadow-2xl backdrop-blur-md ${
            toast.kind === 'error'
              ? 'border-red-500/50 bg-red-950/90 text-red-100'
              : 'border-emerald-500/40 bg-[#0b1512]/95 text-emerald-100'
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {viewMode === 'caller' ? (
        <ShowCallerView
          room={activeRoom}
          timer={activeTimer}
          items={activeItems}
          checklist={activeChecklist}
          proPresenter={snapshot.proPresenter}
          stageMessage={activeStageMessage}
          alerts={snapshot.alerts}
          nowMs={nowMs}
          canOperateShow={canOperateShow}
          onTimerCommand={sendTimerCommand}
          onProPresenterCommand={(action) =>
            sendShowCommand({ target: 'propresenter', action, roomId: selectedRoomId })
          }
          onOpenStageMessage={() => setShowStageMessageModal(true)}
          onQuickStageFlash={(rid, text, level) =>
            sendStageMessage(rid, text, level, true, currentOperator?.displayName ?? 'TD')
          }
          onClearStageMessage={clearStageMessage}
        />
      ) : (
        <main className="flex-1 overflow-x-hidden">
          <DashboardGrid
            preset={activePreset}
            snapshot={snapshot}
            selectedRoomId={selectedRoomId}
            nowMs={nowMs}
            isAdmin={isAdmin}
            canOperateShow={canOperateShow}
            canOperateAudio={canOperateAudio}
            onSelectRoom={setSelectedRoomId}
            onTimerCommand={sendTimerCommand}
            onSaveWidgets={(widgets) => saveLayout(activePreset.id, widgets)}
            onRefreshAudio={refreshAudioDevices}
            onToggleAudioSimulation={toggleAudioSimulation}
            onStartAudioCapture={startAudioCapture}
            onStopAudioCapture={stopAudioCapture}
            onResetLeq={resetAudioLeq}
            onSaveAudioRoute={setAudioRoute}
            onDeleteAudioRoute={deleteAudioRoute}
            onChangeRtaSmoothing={setRtaSmoothing}
            onShowCommand={sendShowCommand}
            onOpenStageMessage={() => setShowStageMessageModal(true)}
            onClearStageMessage={clearStageMessage}
            onToggleChecklist={toggleChecklistItem}
            onResetChecklist={resetChecklist}
            onAddNote={addProductionNote}
            onUpdateNoteSeverity={updateNoteSeverity}
          />
        </main>
      )}

      {showAddModal && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <div className="studio-card flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl p-5">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                  Add Widget to {activePreset.name}
                </h2>
                <p className="text-xs text-slate-400">
                  18 modular production cards snap cleanly to the 12-column grid.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-slate-300 hover:text-white"
              >
                Close
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 overflow-auto sm:grid-cols-2">
              {WIDGET_CATALOG.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => handleAddWidget(item)}
                  className="studio-inset flex flex-col items-start gap-1 rounded-xl p-3 text-left transition-colors hover:border-sky-400/50 hover:bg-sky-500/10"
                >
                  <span className="font-mono text-[9px] uppercase tracking-wider text-slate-500">
                    {item.category}
                  </span>
                  <span className="text-xs font-semibold text-sky-200">{item.label}</span>
                  <span className="text-[11px] text-slate-400">{item.description}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showAnalytics && (
        <AnalyticsModal
          roomId={selectedRoomId}
          notes={snapshot.productionNotes}
          auditLog={snapshot.auditLog}
          isAdmin={isAdmin}
          onClose={() => setShowAnalytics(false)}
        />
      )}

      {showPlugins && (
        <PluginsModal
          isAdmin={isAdmin}
          onOpenAuth={() => {
            setShowPlugins(false);
            openAuthPrompt(true);
          }}
          onClose={() => setShowPlugins(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          snapshot={snapshot}
          isAdmin={isAdmin}
          currentOperator={currentOperator}
          onSaveAudioRoute={setAudioRoute}
          onRefreshAudio={refreshAudioDevices}
          onOpenWizard={() => setShowWizard(true)}
          onOpenAuth={() => openAuthPrompt(true)}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showWizard && (
        <SetupWizardModal
          snapshot={snapshot}
          isAdmin={isAdmin}
          onOpenAuth={() => openAuthPrompt(true)}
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

      {showSavePresetModal && isAdmin && (
        <SavePresetModal
          defaultName={`${activePreset.name} Copy`}
          onConfirm={async (name) => {
            const res = await createPreset({
              name,
              role: activePreset.role,
              description: activePreset.description,
              roomScope: activePreset.roomScope,
              widgets: activePreset.widgets,
            });
            if (res) {
              setToast({ kind: 'info', message: `Saved new preset "${name}".` });
            }
          }}
          onClose={() => setShowSavePresetModal(false)}
        />
      )}

      {(authGateRequired || showAuthModal) && (
        <OperatorAuthModal
          operators={snapshot.operators}
          required={authGateRequired}
          currentOperator={currentOperator}
          preferAdmin={authPreferAdmin}
          onLogin={loginOperator}
          onChangePin={changeOwnPin}
          onClose={
            authGateRequired
              ? undefined
              : () => {
                  setAuthPreferAdmin(false);
                  setShowAuthModal(false);
                }
          }
        />
      )}
    </div>
  );
}
