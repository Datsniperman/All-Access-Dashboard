import type { PluginManifest } from '@all-access/protocol';

export interface AllAccessPluginContext {
  ts: number;
  manifestId: string;
}

export interface AllAccessPluginRenderResult {
  headline: string;
  status: string;
  detail?: string;
  updatedAt: number;
}

export interface AllAccessPluginModule {
  manifest?: PluginManifest;
  render(ctx: AllAccessPluginContext): AllAccessPluginRenderResult;
}

export function definePlugin(mod: AllAccessPluginModule): AllAccessPluginModule {
  return mod;
}
