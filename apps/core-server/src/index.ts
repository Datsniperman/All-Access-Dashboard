import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCoreServer } from './server.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(__dirname, '..', '..', '..');

const port = Number(process.env.PORT ?? 4740);
const host = process.env.HOST ?? '0.0.0.0';
const dbPath =
  process.env.ALL_ACCESS_DB_PATH ?? path.join(workspaceRoot, 'data', 'all-access.db');
const webDistDir = path.join(workspaceRoot, 'apps', 'web', 'dist');

const server = await createCoreServer({
  port,
  host,
  dbPath,
  workspaceRoot,
  webDistDir,
});

const addr = await server.start();
console.log(`[all-access-core] Listening on ${addr} (WS at ws://localhost:${port}/ws)`);

const shutdown = async () => {
  await server.stop();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
