import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CheckCircle2,
  Clapperboard,
  Crown,
  Download,
  Gauge,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Maximize2,
  Megaphone,
  Minimize2,
  Monitor,
  Nfc,
  Palette,
  Plus,
  Puzzle,
  Radio,
  Save,
  Server,
  Settings,
  ShieldAlert,
  Sliders,
  Unlock,
  Upload,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { OrganizationScale, WidgetInstance, WidgetType } from '@all-access/protocol';
import { useDashboardState } from './hooks/useDashboardState';
import { ClockOffsetProvider, useSyncedClock } from './hooks/useSyncedClock';
import { useViewportProfile } from './hooks/useViewportProfile';
import {
  applyPerfDocumentAttr,
  getSavedPerfSetting,
  resolvePerfTier,
  savePerfSetting,
  type PerfSetting,
} from './lib/performance';
import {
  applyTheme,
  getSavedTheme,
  LIQUID_THEMES,
  saveTheme,
  type LiquidThemeId,
} from './lib/themes';
import { getHostUrl } from './lib/api';
import { LiquidBackdrop } from './components/LiquidBackdrop';
import { DashboardGrid } from './components/DashboardGrid';

// Lazy-loaded heavy views & modals to keep initial mobile/low-end bundle parse ultra-fast
const ShowCallerView = lazy(() =>
  import('./components/ShowCallerView').then((m) => ({ default: m.ShowCallerView })),
);
const StageConfidenceView = lazy(() =>
  import('./components/StageConfidenceView').then((m) => ({ default: m.StageConfidenceView })),
);
const MobileAdaptiveShell = lazy(() =>
  import('./components/MobileAdaptiveShell').then((m) => ({ default: m.MobileAdaptiveShell })),
);
const HostConnectModal = lazy(() =>
  import('./components/HostConnectModal').then((m) => ({ default: m.HostConnectModal })),
);
const AnalyticsModal = lazy(() =>
  import('./components/AnalyticsModal').then((m) => ({ default: m.AnalyticsModal })),
);
const PluginsModal = lazy(() =>
  import('./components/PluginsModal').then((m) => ({ default: m.PluginsModal })),
);
const SetupWizardModal = lazy(() =>
  import('./components/SetupWizardModal').then((m) => ({ default: m.SetupWizardModal })),
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const OperatorAuthModal = lazy(() =>
  import('./components/OperatorAuthModal').then((m) => ({ default: m.OperatorAuthModal })),
);
const StageMessageModal = lazy(() =>
  import('./components/StageMessageModal').then((m) => ({ default: m.StageMessageModal })),
);
const SavePresetModal = lazy(() =>
  import('./components/SavePresetModal').then((m) => ({ default: m.SavePresetModal })),
);
const LaunchLoginView = lazy(() =>
  import('./components/LaunchLoginView').then((m) => ({ default: m.LaunchLoginView })),
);
const ConsoleMirrorWidget = lazy(() =>
  import('./components/widgets/ConsoleMirrorWidget').then((m) => ({
    default: m.ConsoleMirrorWidget,
  })),
);
const CrewPagingWidget = lazy(() =>
  import('./components/widgets/CrewPagingWidget').then((m) => ({
    default: m.CrewPagingWidget,
  })),
);
const TapLinkSignageWidget = lazy(() =>
  import('./components/widgets/TapLinkSignageWidget').then((m) => ({
    default: m.TapLinkSignageWidget,
  })),
);
const SplMeterWidget = lazy(() =>
  import('./components/widgets/SplMeterWidget').then((m) => ({ default: m.SplMeterWidget })),
);
const RtaAnalyzerWidget = lazy(() =>
  import('./components/widgets/RtaAnalyzerWidget').then((m) => ({ default: m.RtaAnalyzerWidget })),
);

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
  { category: 'Audio & Acoustics', type: 'rta-analyzer', label: 'FFT RTA Spectrum Analyzer', description: 'Adaptive Canvas RTA with 1/3, 1/6, 1/12 octave smoothing.', defaultW: 5, defaultH: 5, roomScoped: false },
  { category: 'Audio & Acoustics', type: 'audio-devices', label: 'ASIO / Dante & Routing', description: 'Windows ASIO/WASAPI/MIDI driver probe & channel routing matrix.', defaultW: 6, defaultH: 6, roomScoped: false },
  { category: 'Show Control', type: 'propresenter', label: 'ProPresenter Auto-Tracking', description: 'Current/Next slide previews + automatic PCO item cueing.', defaultW: 4, defaultH: 5, roomScoped: true },
  { category: 'Show Control', type: 'show-control', label: 'OBS / vMix / Q-SYS / Companion', description: 'Switcher scenes, Q-SYS QRC faders, Companion deck & Automation Rules.', defaultW: 6, defaultH: 6, roomScoped: false },
  { category: 'Stage & Video', type: 'rf-wireless', label: 'Shure & Sennheiser RF Monitor', description: 'Live transmitter battery, RF dBm, frequency & audio peak.', defaultW: 4, defaultH: 6, roomScoped: false },
  { category: 'Stage & Video', type: 'stage-gear', label: 'Mic, IEM & Stage Gear Roster', description: 'Team members mapped to RF packs, mics, and IEM mixes.', defaultW: 6, defaultH: 6, roomScoped: true },
  { category: 'Stage & Video', type: 'video-monitor', label: 'NDI / RTMP / Resi Video Feeds', description: 'Low-latency video feed status, bitrate, and NDI discovery.', defaultW: 6, defaultH: 5, roomScoped: false },
  { category: 'Broadcast & System', type: 'broadcast-metrics', label: 'YouTube, Facebook & Resi Metrics', description: 'Live concurrent viewers and Resi encoder buffer health.', defaultW: 6, defaultH: 5, roomScoped: false },
  { category: 'Broadcast & System', type: 'comms-transcript', label: 'ProdCom Live Comms Transcript', description: 'Scrolling headset transcription from ProdCom or ASIO STT.', defaultW: 6, defaultH: 5, roomScoped: false },
  { category: 'Audio & Acoustics', type: 'console-mirror', label: 'Console Mirror (X32 / M32 / SQ / dLive)', description: 'Live desk faders, Automix Hold & PCO mic name push.', defaultW: 12, defaultH: 6, roomScoped: true },
  { category: 'Operations', type: 'crew-paging', label: 'Crew Paging & On-Site Check-In', description: 'Page individual crew phones with read receipts & presence.', defaultW: 6, defaultH: 5, roomScoped: false },
  { category: 'Stage & Video', type: 'taplink-signage', label: 'TapLink NFC, Child Call & Timing', description: 'Dynamic cue-following /go redirect, Child Call & planned vs actual logs.', defaultW: 6, defaultH: 5, roomScoped: true },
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

/**
 * Isolated wall clock so ticking 1x/sec never triggers re-renders of the parent shell.
 */
function HeaderWallClock({ offsetMs }: { offsetMs: number }) {
  const nowMs = useSyncedClock(offsetMs, 1000, true);
  return (
    <span className="tabular-nums text-slate-400">
      {new Date(nowMs).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })}
    </span>
  );
}

export function App() {
  const {
    snapshot,
    audioMeters,
    rtaSpectrum,
    connectionState,
    needsHostSelection,
    reconnectToHost,
    clockOffsetMs,
    selectedRoomId,
    setSelectedRoomId,
    currentOperator,
    authChecked,
    isAdmin,
    canOperateShow,
    canOperateAudio,
    localPresetId,
    loginOperator,
    registerAccount,
    updateAccountPreferences,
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
    deletePreset,
    refreshAudioDevices,
    setAudioRoute,
    deleteAudioRoute,
    toggleAudioSimulation,
    startAudioCapture,
    stopAudioCapture,
    resetAudioLeq,
    setRtaSmoothing,
    sendShowCommand,
    sendConsoleCommand,
    sendCrewCommand,
    sendTapLinkCommand,
    saveTapLinkConfig,
    toggleChecklistItem,
    resetChecklist,
    addProductionNote,
    updateNoteSeverity,
  } = useDashboardState();

  const viewport = useViewportProfile();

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

  const [viewMode, setViewMode] = useState<'console' | 'caller' | 'desk' | 'crew' | 'stage'>(
    initialQuery.mode,
  );
  const [urlParamsApplied, setUrlParamsApplied] = useState(false);

  const [perfSetting, setPerfSetting] = useState<PerfSetting>(() => {
    const initial = getSavedPerfSetting();
    applyPerfDocumentAttr(resolvePerfTier(initial));
    return initial;
  });

  const [themeId, setThemeId] = useState<LiquidThemeId>(() => {
    const initial = getSavedTheme();
    applyTheme(initial);
    return initial;
  });

  const handleSelectTheme = (nextTheme: LiquidThemeId) => {
    setThemeId(nextTheme);
    saveTheme(nextTheme);
  };

  const cycleTheme = () => {
    const idx = LIQUID_THEMES.findIndex((t) => t.id === themeId);
    const next = LIQUID_THEMES[(idx + 1) % LIQUID_THEMES.length];
    handleSelectTheme(next.id);
    setToast({ kind: 'info', message: `Theme: ${next.name} (${next.tagline})` });
  };

  const [showAddModal, setShowAddModal] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [showPlugins, setShowPlugins] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showWizard, setShowWizard] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register' | 'dashboards' | 'change_pin'>('login');
  const [showHostModal, setShowHostModal] = useState(false);
  const [authPreferAdmin, setAuthPreferAdmin] = useState(false);
  const [showStageMessageModal, setShowStageMessageModal] = useState(false);
  const [showSavePresetModal, setShowSavePresetModal] = useState(false);
  const [showAlertsDrawer, setShowAlertsDrawer] = useState(false);
  const [wizardAutoChecked, setWizardAutoChecked] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [toast, setToast] = useState<{ kind: 'info' | 'error'; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    window.AllAccessAndroid?.keepScreenAwake?.(
      viewMode === 'stage' || viewMode === 'caller' || viewport.isFlipFlex,
    );
  }, [viewMode, viewport.isFlipFlex]);

  useEffect(() => {
    if (snapshot && !wizardAutoChecked) {
      setWizardAutoChecked(true);
      if (!snapshot.setupCompleted && initialQuery.mode !== 'stage' && !viewport.isCompact) {
        setShowWizard(true);
      }
    }
  }, [snapshot, wizardAutoChecked, initialQuery.mode, viewport.isCompact]);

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

  const preferredPresetId =
    (localPresetId && snapshot?.presets.some((p) => p.id === localPresetId) ? localPresetId : null) ??
    (currentOperator?.defaultPresetId &&
    snapshot?.presets.some((p) => p.id === currentOperator.defaultPresetId)
      ? currentOperator.defaultPresetId
      : null) ??
    snapshot?.activePresetId;

  const activePreset =
    snapshot?.presets.find((p) => p.id === preferredPresetId) ?? snapshot?.presets[0];

  const canEditCurrentPreset = Boolean(
    isAdmin || (currentOperator && activePreset?.ownerId && activePreset.ownerId === currentOperator.id),
  );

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
    showHostModal ||
    showStageMessageModal ||
    showSavePresetModal ||
    authGateRequired ||
    needsHostSelection;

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

  const openAuthPrompt = (
    preferAdmin = false,
    tab: 'login' | 'register' | 'dashboards' | 'change_pin' = 'login',
  ) => {
    setAuthPreferAdmin(preferAdmin);
    setAuthModalTab(tab);
    setShowAuthModal(true);
  };

  const cyclePerfSetting = () => {
    const order: PerfSetting[] = ['auto', 'high', 'low'];
    const next = order[(order.indexOf(perfSetting) + 1) % order.length];
    setPerfSetting(next);
    const tier = savePerfSetting(next);
    setToast({
      kind: 'info',
      message: `Graphics/CPU mode: ${next.toUpperCase()} (${tier === 'low' ? 'Low-Power / Max FPS stability' : 'Full Visuals'})`,
    });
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
    if (!canEditCurrentPreset) {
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

  // Bundled Android / remote shell host selector before first connection
  if (needsHostSelection || (!snapshot && showHostModal)) {
    return (
      <Suspense fallback={<div className="h-screen w-screen bg-[#05070c]" />}>
        <HostConnectModal
          required={needsHostSelection}
          onConnected={() => {
            setShowHostModal(false);
            reconnectToHost();
          }}
          onClose={needsHostSelection ? undefined : () => setShowHostModal(false)}
        />
      </Suspense>
    );
  }

  if (!authChecked) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-[#06070a] font-mono text-xs text-cyan-300">
        <Radio className="h-8 w-8 animate-pulse" />
        <span>Verifying Station Credentials...</span>
      </div>
    );
  }

  // Force Login Gate on Launch of Website & Android Companion App
  if (!currentOperator) {
    return (
      <Suspense fallback={<div className="h-screen w-screen bg-[#04060d]" />}>
        <LaunchLoginView
          snapshot={snapshot}
          connectionState={connectionState}
          themeId={themeId}
          onChangeTheme={handleSelectTheme}
          onLogin={loginOperator}
          onRegister={registerAccount}
          onOpenHostModal={() => setShowHostModal(true)}
        />
        {showHostModal && (
          <HostConnectModal
            onConnected={() => {
              setShowHostModal(false);
              reconnectToHost();
            }}
            onClose={() => setShowHostModal(false)}
          />
        )}
      </Suspense>
    );
  }

  if (!snapshot || !activePreset) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-4 bg-[#06070a] p-4 text-center text-slate-300">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-500/30 bg-cyan-500/10">
          <Radio className="h-7 w-7 animate-pulse text-cyan-400" />
        </div>
        <div className="font-mono text-sm tracking-wide">
          Connecting to All Access Core Server ({connectionState})...
        </div>
        <div className="font-mono text-xs text-slate-500">
          {getHostUrl() || window.location.origin}
        </div>
        <button
          type="button"
          onClick={() => setShowHostModal(true)}
          className="mt-1 flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
        >
          <Server className="h-3.5 w-3.5" /> Search LAN / Change Host IP
        </button>
      </div>
    );
  }

  const activeRoom = snapshot.rooms.find((r) => r.id === selectedRoomId) ?? snapshot.rooms[0];
  const activeTimer = snapshot.timersByRoom[selectedRoomId];
  const activeItems = snapshot.serviceItemsByRoom[selectedRoomId] ?? [];
  const activeChecklist = snapshot.checklistsByRoom[selectedRoomId] ?? [];
  const activeStageMessage = snapshot.stageMessagesByRoom[selectedRoomId] ?? null;
  const activeChildCall = snapshot.childCallByRoom[selectedRoomId] ?? null;
  const scaleBadge = SCALE_BADGES[snapshot.orgSettings.scaleTier];
  const criticalAlerts = snapshot.alerts.filter((a) => a.severity === 'crit');
  const firstAlert = criticalAlerts[0] ?? snapshot.alerts[0] ?? null;
  const useAdaptiveMobile =
    viewport.isCompact || viewport.isFoldBook || viewport.isFlipFlex;

  const myPendingPage =
    snapshot.crewPages.find(
      (pg) =>
        (!pg.targetOperatorId || pg.targetOperatorId === currentOperator.id) &&
        !pg.confirmedBy.includes(currentOperator.displayName) &&
        pg.confirmedBy.length === 0,
    ) ?? null;

  if (viewMode === 'stage' && !authGateRequired) {
    return (
      <ClockOffsetProvider value={clockOffsetMs}>
        <Suspense fallback={<div className="h-screen w-screen bg-[#020305]" />}>
          <StageConfidenceView
            room={activeRoom}
            timer={activeTimer}
            items={activeItems}
            stageMessage={activeStageMessage}
            childCall={activeChildCall}
            readOnly={initialQuery.readonly}
            onExitStageView={initialQuery.readonly ? undefined : () => setViewMode('console')}
          />
        </Suspense>
      </ClockOffsetProvider>
    );
  }

  return (
    <ClockOffsetProvider value={clockOffsetMs}>
      <div className="relative flex min-h-screen flex-col text-slate-100">
        <LiquidBackdrop />
        {/* Frosted Liquid Glass Header */}
        <header className="studio-header-bar sticky top-0 z-30">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-2 sm:px-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-400/40 bg-gradient-to-br from-sky-500/25 to-indigo-500/25 font-mono text-xs font-extrabold text-cyan-200">
                  AA
                </div>
                {!viewport.isCoverScreen && (
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="max-w-[140px] truncate text-xs font-bold tracking-wide text-slate-100 sm:max-w-none">
                        {snapshot.orgSettings.organizationName}
                      </span>
                      <span
                        className={`hidden rounded-full border px-2 py-0.5 font-mono text-[9px] font-bold uppercase sm:inline-block ${scaleBadge.style}`}
                      >
                        {scaleBadge.label}
                      </span>
                    </div>
                    <div className="hidden items-center gap-2 font-mono text-[10px] text-slate-500 sm:flex">
                      <span>v{snapshot.health.serverVersion}</span>
                      <span>·</span>
                      <HeaderWallClock offsetMs={clockOffsetMs} />
                      {viewport.formFactor !== 'desktop' && (
                        <>
                          <span>·</span>
                          <span className="uppercase text-sky-400">{viewport.formFactor}</span>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div
                className={`flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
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
                <span className="hidden sm:inline">
                  {connectionState === 'connected' ? 'LIVE BUS' : 'RECONNECTING'}
                </span>
              </div>

              {!useAdaptiveMobile && snapshot.rooms.length <= 4 ? (
                <div className="hidden items-center gap-1 rounded-xl border border-white/[0.06] bg-black/30 p-0.5 md:flex">
                  {snapshot.rooms.map((room) => (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => setSelectedRoomId(room.id)}
                      className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                        room.id === selectedRoomId
                          ? 'bg-white/[0.1] text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: room.color }}
                      />
                      {room.name}
                    </button>
                  ))}
                </div>
              ) : !viewport.isCoverScreen && !useAdaptiveMobile ? (
                <select
                  value={selectedRoomId}
                  onChange={(e) => setSelectedRoomId(e.target.value)}
                  className="studio-input px-2.5 py-1 text-xs font-medium"
                >
                  {snapshot.rooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.name} ({room.campus})
                    </option>
                  ))}
                </select>
              ) : null}
            </div>

            {!viewport.isCoverScreen && !useAdaptiveMobile && (
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex rounded-xl border border-white/[0.08] bg-black/40 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setViewMode('console')}
                    className={`flex items-center gap-1 rounded-lg px-2 py-1 font-medium ${
                      viewMode === 'console'
                        ? 'bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <LayoutDashboard className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Console</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('caller')}
                    className={`flex items-center gap-1 rounded-lg px-2 py-1 font-medium ${
                      viewMode === 'caller'
                        ? 'bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                    title="Show Caller focus console"
                  >
                    <Clapperboard className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Show Caller</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('stage')}
                    className="flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-slate-400 hover:text-slate-200"
                    title="Full-screen Stage Confidence screen"
                  >
                    <Monitor className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Stage</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!canOperateShow}
                  onClick={() => setShowStageMessageModal(true)}
                  className={`flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium disabled:opacity-40 ${
                    activeStageMessage?.text
                      ? 'border-amber-400/50 bg-amber-500/20 text-amber-100'
                      : 'border-white/10 bg-white/[0.04] text-sky-200 hover:bg-white/[0.08]'
                  }`}
                >
                  <Megaphone className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Stage Msg</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowHostModal(true)}
                  className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/[0.08]"
                  title="Scan LAN & switch connected All Access Host Server"
                >
                  <Server className="h-3.5 w-3.5 text-cyan-300" />
                  <span className="hidden lg:inline">Host</span>
                </button>

                <button
                  type="button"
                  onClick={cycleTheme}
                  className="liquid-btn hidden items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] px-3 py-1.5 text-xs text-white/90 sm:flex"
                  title="Switch Liquid Glass Theme"
                >
                  <Palette className="h-3.5 w-3.5 text-sky-300" />
                  <span className="hidden xl:inline">
                    {LIQUID_THEMES.find((t) => t.id === themeId)?.name ?? 'Theme'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={cyclePerfSetting}
                  className="liquid-btn hidden items-center gap-1 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1.5 text-xs text-slate-200 sm:flex"
                  title="Cycle hardware optimization profile (Auto / High / Low-Power)"
                >
                  <Gauge className="h-3.5 w-3.5 text-emerald-300" />
                  <span className="hidden xl:inline font-mono text-[10px] uppercase">
                    {perfSetting}
                  </span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openAuthPrompt(false)}
                    className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition-colors ${
                      isAdmin
                        ? 'border-amber-400/40 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25'
                        : 'border-white/10 bg-white/[0.04] text-slate-200 hover:border-sky-400/40'
                    }`}
                  >
                    {isAdmin ? (
                      <Crown className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <KeyRound className="h-3.5 w-3.5 text-sky-400" />
                    )}
                    {currentOperator ? (
                      <>
                        <span className="hidden font-semibold sm:inline">
                          {currentOperator.displayName}
                        </span>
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
                        <Lock className="h-3 w-3 text-amber-400" />
                        <span className="hidden sm:inline">Sign In</span>
                      </span>
                    )}
                  </button>
                  {currentOperator && (
                    <button
                      type="button"
                      onClick={() => void logoutOperator()}
                      className="rounded-xl border border-white/10 bg-white/[0.04] p-1.5 text-slate-400 hover:text-red-300"
                      title="Sign out"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {!viewport.isCompact && (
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
                )}
              </div>
            )}
          {!viewport.isCoverScreen && useAdaptiveMobile && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openAuthPrompt(false, currentOperator ? 'dashboards' : 'login')}
                className={`touch-chip flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold ${
                  isAdmin
                    ? 'border-amber-400/45 bg-amber-500/15 text-amber-100'
                    : currentOperator
                      ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-100'
                      : 'border-white/15 bg-white/[0.06] text-slate-200'
                }`}
              >
                {isAdmin ? (
                  <Crown className="h-3.5 w-3.5 text-amber-300" />
                ) : (
                  <KeyRound className="h-3.5 w-3.5 text-sky-300" />
                )}
                <span>{currentOperator ? currentOperator.username : 'Login'}</span>
              </button>
              <button
                type="button"
                onClick={cycleTheme}
                className="touch-chip flex min-h-[38px] items-center justify-center rounded-full border border-white/15 bg-white/[0.07] px-2.5 text-sky-200"
                title="Switch Liquid Glass Theme"
              >
                <Palette className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={cyclePerfSetting}
                className="touch-chip flex min-h-[38px] items-center justify-center rounded-full border border-white/10 bg-white/[0.05] px-2.5 text-emerald-300"
                title="Cycle hardware optimization profile (Auto / High / Low-Power)"
              >
                <Gauge className="h-4 w-4" />
              </button>
            </div>
          )}
          </div>

          {/* Desktop/Tablet Command Sub-Bar (hidden on phone/cover screens for max canvas space) */}
          {!useAdaptiveMobile && (
            <div className="relative flex flex-wrap items-center justify-between gap-2 px-4 py-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={activePreset.id}
                  onChange={(e) => activatePreset(e.target.value, isAdmin)}
                  className="studio-input px-2.5 py-1 text-xs font-semibold text-sky-200"
                >
                  {snapshot.presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.ownerId ? '★ Personal: ' : 'Team: '}
                      {p.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => openAuthPrompt(false, 'dashboards')}
                  className="flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-200 hover:bg-sky-500/20"
                >
                  <LayoutDashboard className="h-3.5 w-3.5" /> Saved Views
                </button>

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

                {currentOperator && (
                  <button
                    type="button"
                    onClick={() => setShowSavePresetModal(true)}
                    className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-slate-200 hover:bg-white/[0.08]"
                    title="Save current layout as a Saved Dashboard"
                  >
                    <Save className="h-3.5 w-3.5 text-sky-300" /> Save Dashboard
                  </button>
                )}

                {canEditCurrentPreset && (
                  <button
                    type="button"
                    disabled={activePreset.isLocked}
                    onClick={() => setShowAddModal(true)}
                    className="flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Widget
                  </button>
                )}

                {isAdmin && (
                  <>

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

              <div className="flex min-w-0 flex-1 items-center justify-center px-2">
                {firstAlert ? (
                  <button
                    type="button"
                    onClick={() => setShowAlertsDrawer((v) => !v)}
                    className={`flex max-w-full items-center gap-2 rounded-full border px-3 py-0.5 font-mono text-[10px] ${
                      firstAlert.severity === 'crit'
                        ? 'border-red-500/50 bg-red-950/60 text-red-200'
                        : 'border-amber-500/40 bg-amber-950/40 text-amber-200'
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
          )}
        </header>

        {lastError && (
          <div className="flex items-center justify-between border-b border-red-500/40 bg-red-950/50 px-4 py-1.5 text-xs text-red-200">
            <span>{lastError}</span>
            <button type="button" onClick={clearError} className="font-mono underline">
              Dismiss
            </button>
          </div>
        )}

        {!useAdaptiveMobile && myPendingPage && (
          <div className="flex items-center justify-between border-b border-cyan-400/50 bg-cyan-950/60 px-4 py-2 text-xs text-cyan-100">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-cyan-300" />
              <span className="font-mono text-[10px] font-bold uppercase text-cyan-300">
                PAGE FROM {myPendingPage.senderName}:
              </span>
              <span className="font-semibold">{myPendingPage.message}</span>
            </div>
            <button
              type="button"
              onClick={() =>
                sendCrewCommand({ action: 'confirm_page', pageId: myPendingPage.id })
              }
              className="rounded-lg bg-emerald-500/25 px-3 py-1 font-bold text-emerald-100 ring-1 ring-emerald-400/50 hover:bg-emerald-500/35"
            >
              Confirm Page
            </button>
          </div>
        )}

        {toast && (
          <div
            className={`fixed bottom-4 right-4 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-2.5 text-xs shadow-2xl ${
              toast.kind === 'error'
                ? 'border-red-500/50 bg-red-950/95 text-red-100'
                : 'border-emerald-500/40 bg-[#0b1512] text-emerald-100'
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

        <div className="flex min-h-0 flex-1">
          {!useAdaptiveMobile && (
            <aside className="studio-rail glass-enter hidden w-16 shrink-0 flex-col items-center gap-2 p-2.5 md:my-3 md:ml-3 md:flex md:rounded-[26px] xl:w-48 xl:items-stretch">
              {(
                [
                  ['console', 'Console Grid', LayoutDashboard],
                  ['caller', 'Director / Show', Clapperboard],
                  ['desk', 'Console Mirror', Sliders],
                  ['crew', 'Crew & TapLink', Users],
                  ['stage', 'Stage Monitor', Monitor],
                ] as const
              ).map(([id, label, Icon]) => {
                const active = viewMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setViewMode(id)}
                    className={`liquid-btn flex min-h-[44px] items-center justify-center gap-2.5 rounded-2xl border px-3 py-2 text-xs font-semibold transition-all xl:justify-start ${
                      active
                        ? 'border-white/35 bg-white/15 text-white shadow-[0_0_24px_var(--lg-accent-glow)]'
                        : 'border-transparent bg-transparent text-white/60 shadow-none hover:border-white/15 hover:bg-white/[0.07] hover:text-white'
                    }`}
                    title={label}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="hidden truncate xl:inline">{label}</span>
                  </button>
                );
              })}

              <div className="mt-auto hidden space-y-2 border-t border-white/[0.07] pt-3 xl:block">
                <div className="font-mono text-[10px] uppercase text-slate-500">TapLink Active</div>
                <div className="studio-inset rounded-xl p-2 text-[11px]">
                  <div className="flex items-center gap-1 font-semibold text-cyan-200">
                    <Nfc className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{snapshot.tapLink.activeLabel}</span>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                    /go · {snapshot.tapLink.tapCount} taps
                  </div>
                </div>
              </div>
            </aside>
          )}

          <Suspense
            fallback={
              <div className="flex flex-1 items-center justify-center font-mono text-xs text-slate-500">
                Loading studio surface...
              </div>
            }
          >
            {viewMode === 'caller' ? (
              <ShowCallerView
                room={activeRoom}
                timer={activeTimer}
                items={activeItems}
                checklist={activeChecklist}
                proPresenter={snapshot.proPresenter}
                stageMessage={activeStageMessage}
                alerts={snapshot.alerts}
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
            ) : viewMode === 'desk' && !useAdaptiveMobile ? (
              <main className="flex-1 space-y-4 overflow-auto p-4">
                <div className="studio-card rounded-2xl p-4">
                  <ConsoleMirrorWidget
                    state={snapshot.consoleMirror}
                    canOperate={canOperateAudio}
                    onSetModel={(model) => sendConsoleCommand({ action: 'set_model', model })}
                    onSetFader={(ch, faderDb) =>
                      sendConsoleCommand({ action: 'set_fader', ch, faderDb })
                    }
                    onToggleMute={(ch) => sendConsoleCommand({ action: 'toggle_mute', ch })}
                    onToggleSolo={(ch) => sendConsoleCommand({ action: 'toggle_solo', ch })}
                    onToggleAutomixHold={() =>
                      sendConsoleCommand({ action: 'toggle_automix_hold' })
                    }
                    onPushPcoNames={() =>
                      sendConsoleCommand({ action: 'push_pco_names', roomId: selectedRoomId })
                    }
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <div className="studio-card rounded-2xl p-4">
                    <SplMeterWidget
                      meters={audioMeters}
                      routes={snapshot.audioRoutes}
                      smaart={snapshot.smaart}
                      settings={{}}
                      isAdmin={isAdmin}
                      onUpdateSettings={() => {}}
                      onSaveAudioRoute={setAudioRoute}
                      onResetLeq={resetAudioLeq}
                      onToggleSimulation={toggleAudioSimulation}
                    />
                  </div>
                  <div className="studio-card rounded-2xl p-4 lg:col-span-2">
                    <RtaAnalyzerWidget
                      spectrum={rtaSpectrum}
                      onChangeSmoothing={setRtaSmoothing}
                      onToggleSimulation={toggleAudioSimulation}
                    />
                  </div>
                </div>
              </main>
            ) : viewMode === 'crew' && !useAdaptiveMobile ? (
              <main className="grid flex-1 grid-cols-1 gap-4 overflow-auto p-4 lg:grid-cols-2">
                <div className="studio-card rounded-2xl p-4">
                  <CrewPagingWidget
                    operators={snapshot.operators}
                    pages={snapshot.crewPages}
                    presence={snapshot.crewPresence}
                    currentOperator={currentOperator}
                    canOperate={canOperateShow || canOperateAudio}
                    onSendPage={(targetOperatorId, message, urgent) =>
                      sendCrewCommand({ action: 'send_page', targetOperatorId, message, urgent })
                    }
                    onConfirmPage={(pageId) =>
                      sendCrewCommand({ action: 'confirm_page', pageId })
                    }
                    onSetCheckIn={(checkedIn) =>
                      sendCrewCommand({ action: 'check_in', checkedIn })
                    }
                  />
                </div>
                <div className="studio-card rounded-2xl p-4">
                  <TapLinkSignageWidget
                    roomId={selectedRoomId}
                    tapLink={snapshot.tapLink}
                    childCall={activeChildCall}
                    timingHistory={snapshot.serviceTimingHistory}
                    isAdmin={isAdmin}
                    canOperateShow={canOperateShow}
                    onSetChildCall={(rid, code, note) =>
                      sendTapLinkCommand({ action: 'child_call_set', roomId: rid, code, note })
                    }
                    onClearChildCall={(rid) =>
                      sendTapLinkCommand({ action: 'child_call_clear', roomId: rid })
                    }
                    onSaveTapLink={saveTapLinkConfig}
                  />
                </div>
              </main>
            ) : useAdaptiveMobile ? (
              <MobileAdaptiveShell
                viewport={viewport}
                snapshot={snapshot}
                audioMeters={audioMeters}
                rtaSpectrum={rtaSpectrum}
                selectedRoomId={selectedRoomId}
                activePreset={activePreset}
                currentOperator={currentOperator}
                isAdmin={isAdmin}
                canOperateShow={canOperateShow}
                canOperateAudio={canOperateAudio}
                onSelectRoom={setSelectedRoomId}
                onSelectDashboard={(pid) => activatePreset(pid, false)}
                onSetDefaultDashboard={async (pid) => {
                  await updateAccountPreferences({ defaultPresetId: pid });
                  setToast({ kind: 'info', message: 'Updated default login dashboard.' });
                }}
                onOpenSaveDashboard={() => setShowSavePresetModal(true)}
                onOpenAuthModal={(tab) => openAuthPrompt(false, tab ?? 'login')}
                onOpenHostModal={() => setShowHostModal(true)}
                onOpenStageMode={() => setViewMode('stage')}
                onTimerCommand={sendTimerCommand}
                onClearStageMessage={clearStageMessage}
                onOpenStageMessage={() => setShowStageMessageModal(true)}
                onRefreshAudio={refreshAudioDevices}
                onToggleAudioSimulation={toggleAudioSimulation}
                onStartAudioCapture={startAudioCapture}
                onStopAudioCapture={stopAudioCapture}
                onResetLeq={resetAudioLeq}
                onSaveAudioRoute={setAudioRoute}
                onDeleteAudioRoute={deleteAudioRoute}
                onChangeRtaSmoothing={setRtaSmoothing}
                onShowCommand={sendShowCommand}
                onConsoleCommand={sendConsoleCommand}
                onCrewCommand={sendCrewCommand}
                onTapLinkCommand={sendTapLinkCommand}
                onSaveTapLink={saveTapLinkConfig}
                onToggleChecklist={toggleChecklistItem}
                onResetChecklist={resetChecklist}
                onAddNote={addProductionNote}
                onUpdateNoteSeverity={updateNoteSeverity}
              />
            ) : (
              <main className="flex-1 overflow-x-hidden">
                <DashboardGrid
                  preset={activePreset}
                  snapshot={snapshot}
                  audioMeters={audioMeters}
                  rtaSpectrum={rtaSpectrum}
                  selectedRoomId={selectedRoomId}
                  currentOperator={currentOperator}
                  isAdmin={canEditCurrentPreset}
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
                  onConsoleCommand={sendConsoleCommand}
                  onCrewCommand={sendCrewCommand}
                  onTapLinkCommand={sendTapLinkCommand}
                  onSaveTapLink={saveTapLinkConfig}
                  onOpenStageMessage={() => setShowStageMessageModal(true)}
                  onClearStageMessage={clearStageMessage}
                  onToggleChecklist={toggleChecklistItem}
                  onResetChecklist={resetChecklist}
                  onAddNote={addProductionNote}
                  onUpdateNoteSeverity={updateNoteSeverity}
                />
              </main>
            )}
          </Suspense>
        </div>

        {showAddModal && canEditCurrentPreset && (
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

        <Suspense fallback={null}>
          {showHostModal && (
            <HostConnectModal
              onConnected={() => {
                setShowHostModal(false);
                reconnectToHost();
              }}
              onClose={() => setShowHostModal(false)}
            />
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

          {showSavePresetModal && currentOperator && (
            <SavePresetModal
              defaultName={`${activePreset.name} Copy`}
              isAdmin={isAdmin}
              onConfirm={async ({ name, personal, setAsDefault }) => {
                const res = await createPreset({
                  name,
                  role: personal ? 'personal' : activePreset.role,
                  description: personal
                    ? `Saved by ${currentOperator.displayName}`
                    : activePreset.description,
                  roomScope: activePreset.roomScope,
                  personal,
                  widgets: activePreset.widgets,
                });
                if (res) {
                  if (setAsDefault) {
                    await updateAccountPreferences({ defaultPresetId: res.id });
                  }
                  setToast({
                    kind: 'info',
                    message: `Saved ${personal ? 'personal' : 'shared'} dashboard "${name}".`,
                  });
                }
              }}
              onClose={() => setShowSavePresetModal(false)}
            />
          )}

          {(authGateRequired || showAuthModal) && (
            <OperatorAuthModal
              operators={snapshot.operators}
              presets={snapshot.presets}
              activePresetId={activePreset.id}
              required={authGateRequired}
              currentOperator={currentOperator}
              preferAdmin={authPreferAdmin}
              initialTab={authModalTab}
              onLogin={loginOperator}
              onRegister={registerAccount}
              onLogout={logoutOperator}
              onChangePin={changeOwnPin}
              onSelectDashboard={(pid, syncGlobally) => activatePreset(pid, Boolean(syncGlobally))}
              onSetDefaultDashboard={async (pid) => {
                await updateAccountPreferences({ defaultPresetId: pid });
                setToast({ kind: 'info', message: 'Set default dashboard for your next sign-in.' });
              }}
              onSaveCurrentAsPersonal={async (name) => {
                const res = await createPreset({
                  name,
                  role: 'personal',
                  description: `Saved by ${currentOperator?.displayName ?? 'Operator'}`,
                  roomScope: activePreset.roomScope,
                  personal: true,
                  widgets: activePreset.widgets,
                });
                if (res) {
                  await updateAccountPreferences({ defaultPresetId: res.id });
                }
              }}
              onDeleteDashboard={deletePreset}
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
        </Suspense>
      </div>
    </ClockOffsetProvider>
  );
}
