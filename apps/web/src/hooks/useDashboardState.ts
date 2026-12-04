import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AudioRouteConfig,
  DashboardPreset,
  OperatorAccount,
  RtaSmoothing,
  SystemSnapshot,
  TimerAction,
  WidgetInstance,
  WsClientMessage,
  WsServerMessage,
} from '@all-access/protocol';

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting';
const TOKEN_STORAGE_KEY = 'all_access_op_token';

export function useDashboardState() {
  const [snapshot, setSnapshot] = useState<SystemSnapshot | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);
  const [selectedRoomId, setSelectedRoomId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('room') || 'main-auditorium';
  });
  const [currentOperator, setCurrentOperator] = useState<OperatorAccount | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);

  const refreshMe = useCallback(async () => {
    const token = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    try {
      const res = await fetch('/api/auth/me', {
        headers: token ? { 'x-operator-token': token } : {},
      });
      if (res.ok) {
        const data = (await res.json()) as { operator: OperatorAccount | null };
        setCurrentOperator(data.operator);
      }
    } catch {
      // Ignore network glitch
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) return;
        setConnectionState('connected');
        setLastError(null);
        const hello: WsClientMessage = {
          type: 'client.hello',
          payload: {
            clientName: `Display (${navigator.platform || 'Web'})`,
            role: 'operator',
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
              setSnapshot((prev) => (prev ? { ...prev, audioMeters: msg.payload } : prev));
              break;
            }
            case 'audio.rta': {
              setSnapshot((prev) => (prev ? { ...prev, rtaSpectrum: msg.payload } : prev));
              break;
            }
            case 'midi.event': {
              setSnapshot((prev) =>
                prev
                  ? {
                      ...prev,
                      recentMidiEvents: [msg.payload, ...prev.recentMidiEvents].slice(0, 25),
                    }
                  : prev,
              );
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
  }, []);

  const sendWs = useCallback((msg: WsClientMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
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
    (presetId: string) => sendWs({ type: 'preset.activate', payload: { presetId } }),
    [sendWs],
  );

  const saveLayout = useCallback(
    (presetId: string, widgets: WidgetInstance[]) => {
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
    [sendWs],
  );

  const togglePresetLock = useCallback(
    (presetId: string, isLocked: boolean) =>
      sendWs({ type: 'preset.toggle_lock', payload: { presetId, isLocked } }),
    [sendWs],
  );

  const refreshAudioDevices = useCallback(
    () => sendWs({ type: 'audio.command', payload: { action: 'refresh_devices' } }),
    [sendWs],
  );

  const setAudioRoute = useCallback(
    (route: AudioRouteConfig) =>
      sendWs({ type: 'audio.command', payload: { action: 'set_route', route } }),
    [sendWs],
  );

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

  const createPreset = useCallback(
    async (input: {
      name: string;
      role: string;
      description: string;
      roomScope?: 'single' | 'all';
      widgets: WidgetInstance[];
    }): Promise<DashboardPreset | null> => {
      const res = await fetch('/api/presets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) return null;
      return (await res.json()) as DashboardPreset;
    },
    [],
  );

  const loginOperator = useCallback(async (username: string, pin: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, pin }),
    });
    if (!res.ok) {
      const err = (await res.json()) as { error?: string };
      throw new Error(err.error || 'Sign-in failed');
    }
    const data = (await res.json()) as { token: string; operator: OperatorAccount };
    window.localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
    setCurrentOperator(data.operator);
    return data.operator;
  }, []);

  const logoutOperator = useCallback(async () => {
    const token = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'x-operator-token': token },
      }).catch(() => {});
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
    setCurrentOperator(null);
  }, []);

  return {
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
    clearError: () => setLastError(null),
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
  };
}
