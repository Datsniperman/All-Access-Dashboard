export const TOKEN_STORAGE_KEY = 'all_access_op_token';
export const HOST_STORAGE_KEY = 'all_access_host_url';
export const RECENT_HOSTS_KEY = 'all_access_recent_hosts';

export interface DiscoveredHostInfo {
  url: string;
  service?: string;
  version?: string;
  hostname?: string;
  organizationName: string;
  scaleTier: string;
  httpPort?: number;
  roomCount?: number;
  latencyMs?: number;
}

declare global {
  interface Window {
    AllAccessAndroid?: {
      getHostUrl?: () => string;
      setHostUrl?: (url: string) => void;
      scanNetwork?: () => void;
      openHostConnect?: () => void;
      getFoldPosture?: () => string;
      keepScreenAwake?: (enabled: boolean) => void;
    };
    __ALL_ACCESS_ON_HOST_DISCOVERED__?: (hostsJson: string) => void;
    __ALL_ACCESS_ON_FOLD_CHANGE__?: (postureJson: string) => void;
  }
}

export function normalizeHostUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

export function getHostUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const paramHost = params.get('host');
    if (paramHost) {
      const normalized = normalizeHostUrl(paramHost);
      if (normalized) {
        window.localStorage.setItem(HOST_STORAGE_KEY, normalized);
        return normalized;
      }
    }
    const androidHost = window.AllAccessAndroid?.getHostUrl?.();
    if (androidHost) return normalizeHostUrl(androidHost);
    const saved = window.localStorage.getItem(HOST_STORAGE_KEY);
    if (saved) return normalizeHostUrl(saved);
  } catch {
    // Ignore storage restriction
  }
  return '';
}

export function setHostUrl(raw: string): string {
  const normalized = normalizeHostUrl(raw);
  try {
    if (normalized) {
      window.localStorage.setItem(HOST_STORAGE_KEY, normalized);
      window.AllAccessAndroid?.setHostUrl?.(normalized);
      const prev = getRecentHosts();
      const next = [normalized, ...prev.filter((u) => u !== normalized)].slice(0, 6);
      window.localStorage.setItem(RECENT_HOSTS_KEY, JSON.stringify(next));
    } else {
      window.localStorage.removeItem(HOST_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
  return normalized;
}

export function getRecentHosts(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_HOSTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function isBundledLocalShell(): boolean {
  const proto = window.location.protocol;
  return (
    proto === 'file:' ||
    window.location.hostname === 'appassets.androidplatform.net' ||
    Boolean(window.AllAccessAndroid)
  );
}

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const base = getHostUrl();
  if (!base) return path;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export function wsUrl(path = '/ws'): string {
  const base = getHostUrl();
  if (base) {
    const wsBase = base.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
    return `${wsBase}${path}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${path}`;
}

export function getAuthToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string): void {
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage restriction
  }
}

export function clearAuthToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage restriction
  }
}

export async function probeHostDiscovery(
  rawBaseUrl: string,
  timeoutMs = 1500,
): Promise<DiscoveredHostInfo | null> {
  const url = normalizeHostUrl(rawBaseUrl);
  if (!url) return null;
  const started = performance.now();
  try {
    const res = await fetch(`${url}/api/discovery`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      service?: string;
      version?: string;
      hostname?: string;
      organizationName?: string;
      scaleTier?: string;
      httpPort?: number;
      rooms?: unknown[];
    };
    if (data.service !== 'all-access-core') return null;
    return {
      url,
      service: data.service,
      version: data.version,
      hostname: data.hostname,
      organizationName: data.organizationName ?? 'All Access Host',
      scaleTier: data.scaleTier ?? 'medium',
      httpPort: data.httpPort,
      roomCount: Array.isArray(data.rooms) ? data.rooms.length : undefined,
      latencyMs: Math.round(performance.now() - started),
    };
  } catch {
    return null;
  }
}

/**
 * Authenticated fetch wrapper that automatically resolves host URL and injects `x-operator-token`.
 */
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const target = typeof input === 'string' ? apiUrl(input) : input;
  const headers = new Headers(init?.headers ?? {});
  const token = getAuthToken();
  if (token && !headers.has('x-operator-token')) {
    headers.set('x-operator-token', token);
  }
  return fetch(target, { ...init, headers });
}

export async function apiJson<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const res = await apiFetch(input, init);
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}
