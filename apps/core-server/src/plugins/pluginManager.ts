import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import type {
  CommunityPluginEntry,
  InstalledPlugin,
  PluginManifest,
} from '@all-access/protocol';

const COMMUNITY_CATALOG: Omit<CommunityPluginEntry, 'installed'>[] = [
  {
    id: 'example-tally-banner',
    name: 'Tally & Confidence Banner',
    version: '1.0.0',
    author: 'All Access Community',
    description: 'Broadcast-ready stage tally banner widget driven by active room state.',
    repoUrl: 'https://github.com/all-access-plugins/tally-banner',
  },
  {
    id: 'x32-osc-scenes',
    name: 'Behringer X32 / M32 OSC Bridge',
    version: '1.1.0',
    author: 'FOH Community',
    description: 'Recalls X32/M32 console snippets & mutes on PCO song transitions.',
    repoUrl: 'https://github.com/all-access-plugins/x32-osc-scenes',
  },
  {
    id: 'grandma3-timecode-cue',
    name: 'MA3 / Chamsys Lighting Cue Trigger',
    version: '0.9.2',
    author: 'Lighting Guild',
    description: 'Sends OSC & MIDI Show Control cues for lighting desks.',
    repoUrl: 'https://github.com/all-access-plugins/ma3-cue-trigger',
  },
];

export class PluginManager {
  private plugins: InstalledPlugin[] = [];

  constructor(private readonly pluginsDir: string) {
    fs.mkdirSync(pluginsDir, { recursive: true });
    this.reload();
  }

  reload(): InstalledPlugin[] {
    const loaded: InstalledPlugin[] = [];
    if (!fs.existsSync(this.pluginsDir)) return loaded;

    for (const entry of fs.readdirSync(this.pluginsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const dirPath = path.join(this.pluginsDir, entry.name);
      const manifestPath = path.join(dirPath, 'plugin.json');
      if (!fs.existsSync(manifestPath)) continue;

      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as PluginManifest;
        const entryFile = path.join(dirPath, manifest.entry || 'index.js');
        let lastOutput: Record<string, unknown> | null = null;
        let error: string | null = null;

        if (fs.existsSync(entryFile)) {
          try {
            const code = fs.readFileSync(entryFile, 'utf8');
            const sandbox = {
              module: { exports: {} as Record<string, unknown> },
              exports: {} as Record<string, unknown>,
              allAccess: {
                manifestId: manifest.id,
                now: () => Date.now(),
              },
            };
            vm.runInNewContext(code, sandbox, { timeout: 250 });
            const exported = sandbox.module.exports as {
              render?: (ctx: { ts: number }) => Record<string, unknown>;
            };
            if (typeof exported.render === 'function') {
              lastOutput = exported.render({ ts: Date.now() });
            }
          } catch (err) {
            error = err instanceof Error ? err.message : 'Plugin sandbox error';
          }
        }

        loaded.push({
          manifest,
          enabled: true,
          sourcePath: dirPath,
          lastOutput,
          error,
        });
      } catch {
        // Skip invalid manifest
      }
    }

    this.plugins = loaded;
    return this.plugins;
  }

  listInstalled(): InstalledPlugin[] {
    return this.plugins;
  }

  listCommunityCatalog(): CommunityPluginEntry[] {
    const installedIds = new Set(this.plugins.map((p) => p.manifest.id));
    return COMMUNITY_CATALOG.map((item) => ({
      ...item,
      installed: installedIds.has(item.id),
    }));
  }

  installFromCatalog(pluginId: string): InstalledPlugin[] {
    const entry = COMMUNITY_CATALOG.find((c) => c.id === pluginId);
    if (!entry) throw new Error(`Plugin not found in catalog: ${pluginId}`);

    const targetDir = path.join(this.pluginsDir, entry.id);
    fs.mkdirSync(targetDir, { recursive: true });

    const manifest: PluginManifest = {
      id: entry.id,
      name: entry.name,
      version: entry.version,
      author: entry.author,
      description: entry.description,
      entry: 'index.js',
      permissions: ['telemetry.read'],
      widgetTitle: entry.name,
    };

    fs.writeFileSync(
      path.join(targetDir, 'plugin.json'),
      JSON.stringify(manifest, null, 2),
    );
    fs.writeFileSync(
      path.join(targetDir, 'index.js'),
      `module.exports.render = function(ctx) {
  return {
    headline: "${entry.name}",
    status: "ACTIVE",
    detail: "Loaded from Community Catalog v${entry.version}",
    updatedAt: ctx.ts
  };
};
`,
    );

    return this.reload();
  }
}
