import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webDist = path.join(rootDir, 'apps', 'web', 'dist');
const androidWebAssets = path.join(rootDir, 'apps', 'android', 'app', 'src', 'main', 'assets');

if (!fs.existsSync(path.join(webDist, 'index.html'))) {
  console.error('apps/web/dist/index.html missing. Run `npm run build` first.');
  process.exit(1);
}

fs.rmSync(androidWebAssets, { recursive: true, force: true });
fs.mkdirSync(androidWebAssets, { recursive: true });
fs.cpSync(webDist, androidWebAssets, { recursive: true });

console.log(`Synced web bundle (${webDist}) -> ${androidWebAssets}`);
