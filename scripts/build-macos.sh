#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Installing Node dependencies..."
npm install

echo "==> Building protocol, core-server, and Liquid Glass web UI..."
npm run build

echo "==> Building macOS CoreAudio/CoreMIDI & NDI native sidecars..."
cargo build --release -p all-access-audio -p all-access-ndi

echo "==> Staging resources for standalone macOS app..."
mkdir -p apps/desktop/src-tauri/resources/core-server
cp -R apps/core-server/dist apps/desktop/src-tauri/resources/core-server/
cp apps/core-server/package.json apps/desktop/src-tauri/resources/core-server/
mkdir -p apps/desktop/src-tauri/resources/target/release
cp target/release/all-access-audio apps/desktop/src-tauri/resources/target/release/ || true
cp target/release/all-access-ndi apps/desktop/src-tauri/resources/target/release/ || true

if command -v cargo-tauri >/dev/null 2>&1 || npx --no-install tauri --version >/dev/null 2>&1; then
  echo "==> Building native macOS .app & .dmg via Tauri..."
  npx tauri build -c apps/desktop/src-tauri/tauri.macos.conf.json
else
  echo "==> Built core-server and native binaries cleanly!"
  echo "Run 'npm run dev:server' to start All Access Core on macOS (http://localhost:4740),"
  echo "or install '@tauri-apps/cli' and re-run to bundle All Access Dashboard.dmg."
fi
