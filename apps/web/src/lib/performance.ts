export type PerfSetting = 'auto' | 'high' | 'low';
export type ResolvedPerfTier = 'high' | 'low';

const PERF_STORAGE_KEY = 'all_access_perf_mode';

export function getSavedPerfSetting(): PerfSetting {
  try {
    const val = window.localStorage.getItem(PERF_STORAGE_KEY);
    if (val === 'high' || val === 'low' || val === 'auto') return val;
  } catch {
    // Ignore storage error
  }
  return 'auto';
}

export function savePerfSetting(setting: PerfSetting): ResolvedPerfTier {
  try {
    window.localStorage.setItem(PERF_STORAGE_KEY, setting);
  } catch {
    // Ignore
  }
  const resolved = resolvePerfTier(setting);
  applyPerfDocumentAttr(resolved);
  return resolved;
}

export function resolvePerfTier(setting: PerfSetting): ResolvedPerfTier {
  if (setting === 'high' || setting === 'low') return setting;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 'low';
    const cores = navigator.hardwareConcurrency ?? 4;
    const mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
    if (cores <= 4 || mem <= 4) return 'low';
  } catch {
    // Ignore
  }
  return 'high';
}

export function applyPerfDocumentAttr(tier: ResolvedPerfTier): void {
  try {
    document.documentElement.dataset.perf = tier;
  } catch {
    // Ignore
  }
}
