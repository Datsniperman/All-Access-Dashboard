import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AudioMetersFrame,
  AudioRouteConfig,
  DashboardPreset,
  MidiMessageEvent,
  OperatorAccount,
  ProductionNote,
  RtaSmoothing,
  RtaSpectrumFrame,
  SystemSnapshot,
  TapLinkRule,
  TimerAction,
  WidgetInstance,
  WsClientMessage,
  WsServerMessage,
} from '@all-access/protocol';
import {
  apiFetch,
  apiJson,
  clearAuthToken,
  getAuthToken,
  getHostUrl,
  isBundledLocalShell,
  setAuthToken,
  wsUrl,
} from '../lib/api';

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting';

const EMPTY_METERS: AudioMetersFrame = {
  ts: 0,
  engineState: 'stopped',
  activeDeviceName: null,
  sampleRate: 48000,
  bufferSize: 256,
  channels: [],
};

const EMPTY_RTA: RtaSpectrumFrame = {
  ts: 0,
  sampleRate: 48000,
  smoothing: '1/3',
  sourceLabel: 'Idle',
  bands: [],
};

export function useDashboardState() {
  const [snapshot, setSnapshot] = useState<SystemSnapshot | null>(null);
  // High-frequency telemetry slices isolated so 20fps audio/RTA updates never re-render the full dashboard
  const [audioMeters, setAudioMeters] = useState<AudioMetersFrame>(EMPTY_METERS);
  const [rtaSpectrum, setRtaSpectrum] = useState<RtaSpectrumFrame>(EMPTY_RTA);
  const [recentMidiEvents, setRecentMidiEvents] = useState<MidiMessageEvent[]>([]);

  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);
  const [selectedRoomId, setSelectedRoomId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('room') || 'main-auditorium';
  });
  const [currentOperator, setCurrentOperator] = useState<OperatorAccount | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [localPresetId, setLocalPresetId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem('all_access_local_preset');
    } catch {
      return null;
    }
  });
  const [lastError, setLastError] = useState<string | null>(null);
  const [hostEpoch, setHostEpoch] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const currentOperatorRef = useRef<OperatorAccount | null>(null);
  currentOperatorRef.current = currentOperator;

  const needsHostSelection = isBundledLocalShell() && !getHostUrl();

  const refreshMe = useCallback(async () => {
    if (isBundledLocalShell() && !getHostUrl()) {
      setAuthChecked(true);
      return;
    }
    try {
      const res = await apiFetch('/api/auth/me');
      if (res.ok) {
        const data = (await res.json()) as { operator: OperatorAccount | null };
        setCurrentOperator(data.operator);
        if (data.operator?.defaultPresetId) {
          setLocalPresetId((prev) => prev ?? data.operator?.defaultPresetId ?? null);
        }
      }
    } catch {
      // Ignore network glitch
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe, hostEpoch]);

  useEffect(() => {
    if (isBundledLocalShell() && !getHostUrl()) {
      setConnectionState('reconnecting');
      return undefined;
    }

    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const token = getAuthToken();
      const targetUrl = token
        ? wsUrl(`/ws?token=${encodeURIComponent(token)}`)
        : wsUrl('/ws');
      const ws = new WebSocket(targetUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) return;
        setConnectionState('connected');
        setLastError(null);
        const hello: WsClientMessage = {
          type: 'client.hello',
          payload: {
            clientName: window.AllAccessAndroid ? 'Android Mobile' : `Display (${navigator.platform || 'Web'})`,
            role: 'operator',
            token: getAuthToken(),
          },
        };
        ws.send(JSON.stringify(hello));
      };

      ws.onmessage = (event) => {
        if (unmounted) return;
        try {
          const msg = JSON.parse(event.data as string) as WsServerMessage;
          switch (msg.type) {
            case 'system.snapshot': {
              setClockOffsetMs(msg.payload.serverTimeMs - Date.now());
              setAudioMeters(msg.payload.audioMeters);
              setRtaSpectrum(msg.payload.rtaSpectrum);
              setRecentMidiEvents(msg.payload.recentMidiEvents);
              setSnapshot(msg.payload);
              setSelectedRoomId((prev) =>
                msg.payload.rooms.some((r) => r.id === prev)
                  ? prev
                  : (msg.payload.rooms[0]?.id ?? 'main-auditorium'),
              );
              break;
            }
            case 'timer.state': {
              setSnapshot((prev) =>
                prev
                  ? { ...prev, timersByRoom: { ...prev.timersByRoom, [msg.roomId]: msg.payload } }
                  : prev,
              );
              break;
            }
            case 'ros.updated': {
              setSnapshot((prev) =>
                prev
                  ? {
                      ...prev,
                      serviceItemsByRoom: {
                        ...prev.serviceItemsByRoom,
                        [msg.roomId]: msg.payload,
                      },
                    }
                  : prev,
              );
              break;
            }
            case 'stage.message': {
              setSnapshot((prev) =>
                prev
                  ? {
                      ...prev,
                      stageMessagesByRoom: {
                        ...prev.stageMessagesByRoom,
                        [msg.roomId]: msg.payload,
                      },
                    }
                  : prev,
              );
              break;
            }
            case 'checklist.updated': {
              setSnapshot((prev) =>
                prev
                  ? {
                      ...prev,
                      checklistsByRoom: {
                        ...prev.checklistsByRoom,
                        [msg.roomId]: msg.payload,
                      },
                    }
                  : prev,
              );
              break;
            }
            case 'notes.updated': {
              setSnapshot((prev) => (prev ? { ...prev, productionNotes: msg.payload } : prev));
              break;
            }
            case 'audit.updated': {
              setSnapshot((prev) => (prev ? { ...prev, auditLog: msg.payload } : prev));
              break;
            }
            case 'preset.updated': {
              setSnapshot((prev) =>
                prev
                  ? {
                      ...prev,
                      presets: msg.payload.presets,
                      activePresetId: msg.payload.activePresetId,
                    }
                  : prev,
              );
              break;
            }
            case 'audio.devices': {
              setSnapshot((prev) => (prev ? { ...prev, audioDevices: msg.payload } : prev));
              break;
            }
            case 'audio.routes': {
              setSnapshot((prev) => (prev ? { ...prev, audioRoutes: msg.payload } : prev));
              break;
            }
            case 'audio.meters': {
              setAudioMeters(msg.payload);
              break;
            }
            case 'audio.rta': {
              setRtaSpectrum(msg.payload);
              break;
            }
            case 'midi.event': {
              setRecentMidiEvents((prev) => [msg.payload, ...prev].slice(0, 25));
              break;
            }
            case 'show.state': {
              setSnapshot((prev) => (prev ? { ...prev, ...msg.payload } : prev));
              break;
            }
            case 'telemetry.state': {
              setSnapshot((prev) => (prev ? { ...prev, ...msg.payload } : prev));
              break;
            }
            case 'settings.updated': {
              setSnapshot((prev) =>
                prev
                  ? {
                      ...prev,
                      setupCompleted: msg.payload.setupCompleted,
                      orgSettings: msg.payload.orgSettings ?? prev.orgSettings,
                      operators: msg.payload.operators ?? prev.operators,
                      integrationConfigs: msg.payload.integrationConfigs,
                      rooms: msg.payload.rooms ?? prev.rooms,
                    }
                  : prev,
              );
              break;
            }
            case 'system.health': {
              setSnapshot((prev) => (prev ? { ...prev, health: msg.payload } : prev));
              break;
            }
            case 'server.error': {
              setLastError(msg.payload.message);
              break;
            }
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setConnectionState('reconnecting');
        reconnectTimerRef.current = window.setTimeout(connect, 1500);
      };

      ws.onerror = () => ws.close();
    };

    connect();
    return () => {
      unmounted = true;
      if (reconnectTimerRef.current !== null) clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
  }, [hostEpoch]);

  const sendWs = useCallback((msg: WsClientMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  const reconnectToHost = useCallback(() => {
    setSnapshot(null);
    setConnectionState('connecting');
    setHostEpoch((n) => n + 1);
  }, []);

  const sendTimerCommand = useCallback(
    (roomId: string, payload: TimerAction) => {
      sendWs({ type: 'timer.command', roomId, payload });
    },
    [sendWs],
  );

  const sendStageMessage = useCallback(
    (
      roomId: string,
      text: string,
      level: 'info' | 'warn' | 'urgent',
      flash: boolean,
      sentBy: string,
    ) => {
      sendWs({
        type: 'stage.command',
        roomId,
        payload: { action: 'send', text, level, flash, sentBy },
      });
    },
    [sendWs],
  );

  const clearStageMessage = useCallback(
    (roomId: string) => {
      sendWs({ type: 'stage.command', roomId, payload: { action: 'clear' } });
    },
    [sendWs],
  );

  const activatePreset = useCallback(
    (presetId: string, syncGlobally = false) => {
      setLocalPresetId(presetId);
      try {
        window.localStorage.setItem('all_access_local_preset', presetId);
      } catch {
        // Ignore
      }
      if (syncGlobally) {
        sendWs({ type: 'preset.activate', payload: { presetId } });
      }
    },
    [sendWs],
  );

  const saveLayout = useCallback(
    (presetId: string, widgets: WidgetInstance[]) => {
      const targetPreset = snapshot?.presets.find((p) => p.id === presetId);
      const isPersonalOwner = Boolean(
        currentOperatorRef.current &&
          targetPreset?.ownerId &&
          targetPreset.ownerId === currentOperatorRef.current.id,
      );
      if (currentOperatorRef.current?.role !== 'admin' && !isPersonalOwner) {
        setLastError('Admin sign-in or personal dashboard ownership required to modify layout.');
        return;
      }
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              presets: prev.presets.map((p) => (p.id === presetId ? { ...p, widgets } : p)),
            }
          : prev,
      );
      sendWs({ type: 'preset.save_layout', payload: { presetId, widgets } });
    },
    [sendWs, snapshot],
  );

  const togglePresetLock = useCallback(
    (presetId: string, isLocked: boolean) => {
      if (currentOperatorRef.current?.role !== 'admin') {
        setLastError('Admin sign-in required to lock or unlock preset layouts.');
        return;
      }
      sendWs({ type: 'preset.toggle_lock', payload: { presetId, isLocked } });
    },
    [sendWs],
  );

  const refreshAudioDevices = useCallback(
    () => sendWs({ type: 'audio.command', payload: { action: 'refresh_devices' } }),
    [sendWs],
  );

  const setAudioRoute = useCallback(
    (route: AudioRouteConfig) => {
      if (currentOperatorRef.current?.role !== 'admin') {
        setLastError('Admin sign-in required to modify audio routing & calibration.');
        return;
      }
      sendWs({ type: 'audio.command', payload: { action: 'set_route', route } });
    },
    [sendWs],
  );

  const deleteAudioRoute = useCallback(async (routeId: string) => {
    try {
      await apiJson(`/api/audio/routes/${encodeURIComponent(routeId)}`, { method: 'DELETE' });
    } catch (err) {
      setLastError(err instanceof Error ? err.message : 'Failed to delete route');
    }
  }, []);

  const toggleAudioSimulation = useCallback(
    (enabled: boolean) =>
      sendWs({ type: 'audio.command', payload: { action: 'toggle_simulation', enabled } }),
    [sendWs],
  );

  const startAudioCapture = useCallback(
    (deviceId: string, sampleRate = 48000, bufferSize = 256) =>
      sendWs({
        type: 'audio.command',
        payload: { action: 'start_capture', deviceId, sampleRate, bufferSize },
      }),
    [sendWs],
  );

  const stopAudioCapture = useCallback(
    () => sendWs({ type: 'audio.command', payload: { action: 'stop_capture' } }),
    [sendWs],
  );

  const resetAudioLeq = useCallback(
    () => sendWs({ type: 'audio.command', payload: { action: 'reset_leq' } }),
    [sendWs],
  );

  const setRtaSmoothing = useCallback(
    (smoothing: RtaSmoothing) =>
      sendWs({ type: 'audio.command', payload: { action: 'set_rta_smoothing', smoothing } }),
    [sendWs],
  );

  const sendShowCommand = useCallback(
    (payload: Extract<WsClientMessage, { type: 'show.command' }>['payload']) => {
      sendWs({ type: 'show.command', payload });
    },
    [sendWs],
  );

  const sendConsoleCommand = useCallback(
    (payload: Extract<WsClientMessage, { type: 'console.command' }>['payload']) => {
      sendWs({ type: 'console.command', payload });
    },
    [sendWs],
  );

  const sendCrewCommand = useCallback(
    (payload: Extract<WsClientMessage, { type: 'crew.command' }>['payload']) => {
      sendWs({ type: 'crew.command', payload });
    },
    [sendWs],
  );

  const sendTapLinkCommand = useCallback(
    (payload: Extract<WsClientMessage, { type: 'taplink.command' }>['payload']) => {
      sendWs({ type: 'taplink.command', payload });
    },
    [sendWs],
  );

  const saveTapLinkConfig = useCallback(async (defaultUrl: string, rules: TapLinkRule[]) => {
    await apiJson('/api/taplink', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ defaultUrl, rules }),
    });
  }, []);

  const createPreset = useCallback(
    async (input: {
      name: string;
      role: string;
      description: string;
      roomScope?: 'single' | 'all';
      personal?: boolean;
      widgets: WidgetInstance[];
    }): Promise<DashboardPreset | null> => {
      try {
        const created = await apiJson<DashboardPreset>('/api/presets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        setLocalPresetId(created.id);
        try {
          window.localStorage.setItem('all_access_local_preset', created.id);
        } catch {
          // Ignore
        }
        return created;
      } catch (err) {
        setLastError(err instanceof Error ? err.message : 'Failed to create preset');
        return null;
      }
    },
    [],
  );

  const updatePreset = useCallback(
    async (
      id: string,
      patch: { name?: string; description?: string; widgets?: WidgetInstance[] },
    ) => {
      await apiJson(`/api/presets/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
    },
    [],
  );

  const deletePreset = useCallback(async (id: string) => {
    await apiJson(`/api/presets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    setLocalPresetId((prev) => (prev === id ? null : prev));
  }, []);

  const loginOperator = useCallback(
    async (username: string, pin: string) => {
      const data = await apiJson<{ token: string; operator: OperatorAccount }>('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, pin }),
      });
      setAuthToken(data.token);
      setCurrentOperator(data.operator);
      if (data.operator.defaultPresetId) {
        setLocalPresetId(data.operator.defaultPresetId);
        try {
          window.localStorage.setItem('all_access_local_preset', data.operator.defaultPresetId);
        } catch {
          // Ignore
        }
      }
      sendWs({ type: 'client.auth', payload: { token: data.token } });
      return data.operator;
    },
    [sendWs],
  );

  const registerAccount = useCallback(
    async (input: {
      username: string;
      displayName: string;
      pin: string;
      defaultPresetId?: string | null;
    }) => {
      const data = await apiJson<{ token: string; operator: OperatorAccount }>(
        '/api/auth/register',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
      );
      setAuthToken(data.token);
      setCurrentOperator(data.operator);
      if (data.operator.defaultPresetId) {
        setLocalPresetId(data.operator.defaultPresetId);
        try {
          window.localStorage.setItem('all_access_local_preset', data.operator.defaultPresetId);
        } catch {
          // Ignore
        }
      }
      sendWs({ type: 'client.auth', payload: { token: data.token } });
      return data.operator;
    },
    [sendWs],
  );

  const updateAccountPreferences = useCallback(
    async (patch: { defaultPresetId?: string | null; displayName?: string }) => {
      const data = await apiJson<{ operator: OperatorAccount }>('/api/auth/me/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      setCurrentOperator(data.operator);
      return data.operator;
    },
    [],
  );

  const logoutOperator = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    clearAuthToken();
    setCurrentOperator(null);
    setLocalPresetId(null);
    try {
      window.localStorage.removeItem('all_access_local_preset');
    } catch {
      // Ignore
    }
    sendWs({ type: 'client.auth', payload: { token: null } });
  }, [sendWs]);

  const changeOwnPin = useCallback(async (currentPin: string, newPin: string) => {
    await apiJson('/api/auth/change-pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPin, newPin }),
    });
  }, []);

  const toggleChecklistItem = useCallback(
    async (roomId: string, itemId: string, completed: boolean) => {
      try {
        await apiJson(`/api/rooms/${encodeURIComponent(roomId)}/checklist/toggle`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemId, completed }),
        });
      } catch (err) {
        setLastError(err instanceof Error ? err.message : 'Failed to toggle checklist item');
      }
    },
    [],
  );

  const resetChecklist = useCallback(async (roomId: string) => {
    try {
      await apiJson(`/api/rooms/${encodeURIComponent(roomId)}/checklist/reset`, { method: 'POST' });
    } catch (err) {
      setLastError(err instanceof Error ? err.message : 'Failed to reset checklist');
    }
  }, []);

  const addProductionNote = useCallback(
    async (input: {
      roomId: string;
      cueTitle?: string | null;
      category: ProductionNote['category'];
      severity: ProductionNote['severity'];
      text: string;
    }) => {
      await apiJson('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
    },
    [],
  );

  const updateNoteSeverity = useCallback(
    async (id: string, severity: ProductionNote['severity']) => {
      await apiJson(`/api/notes/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ severity }),
      });
    },
    [],
  );

  const clearError = useCallback(() => setLastError(null), []);

  const isAdmin = currentOperator?.role === 'admin';
  const requireLanAuth = Boolean(snapshot?.orgSettings.requireLanAuth);
  const canOperateShow = currentOperator
    ? currentOperator.role === 'admin' || currentOperator.role === 'operator'
    : !requireLanAuth;
  const canOperateAudio = currentOperator
    ? currentOperator.role === 'admin' || currentOperator.role === 'audio'
    : !requireLanAuth;

  return {
    snapshot,
    audioMeters,
    rtaSpectrum,
    recentMidiEvents,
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
    updatePreset,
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
  };
}
