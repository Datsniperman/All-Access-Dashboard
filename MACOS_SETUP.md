# All Access Dashboard — macOS Setup & Build Guide

Everything in All Access Dashboard (`core-server`, Liquid Glass web console, CoreAudio/CoreMIDI engine, NDI receiver bridge, and Tauri desktop shell) is ready for Apple Silicon (`M1/M2/M3/M4`) and Intel Macs.

## Prerequisites on Your Mac
1. **Node.js 20+** (`brew install node`)
2. **Rust Toolchain** (`curl --proto '=https' --verify=1 -sSf https://sh.rustup.rs | sh`)
3. **Xcode Command Line Tools** (`xcode-select --install`)
4. **Optional:** [NDI Tools / Runtime for Mac](https://ndi.video) (`libndi.dylib`) if using local NDI discovery & previews, and ProPresenter 7 Network API enabled (`Preferences -> Network`).

## Option A — Run Production Core Server Directly (Fastest Test Tomorrow)
```bash
git clone <your-repo-url>
cd "All Access Dashboard"
npm install
npm run build
cargo build --release -p all-access-audio -p all-access-ndi
npm run start -w @all-access/core-server
```
Then open `http://localhost:4740` in Safari/Chrome — and your Android/Z Fold companion app on the same Wi-Fi will automatically discover your Mac via UDP port `4741` or `/api/discovery`.

## Option B — Build Native macOS `.app` & `.dmg`
```bash
chmod +x scripts/build-macos.sh
./scripts/build-macos.sh
```
Or via Tauri CLI manually:
```bash
npm install -D @tauri-apps/cli
npx tauri build -c apps/desktop/src-tauri/tauri.macos.conf.json
```

## Notes for macOS
- **Audio Engine (`all-access-audio`):** Automatically uses Apple **CoreAudio** (`coreaudio`) & **CoreMIDI** (works natively with Dante Virtual Soundcard, Behringer/Midas/Allen & Heath USB interfaces, BlackHole, and Loopback).
- **NDI Bridge (`all-access-ndi`):** Automatically locates `libndi.dylib` across `/Library/NDI SDK for Apple/lib/macOS/`, `/Applications/NDI Video Monitor.app/`, `/opt/homebrew/lib/`, and `/usr/local/lib/`.
- **Background Tauri Server:** `all-access-desktop` automatically resolves `/opt/homebrew/bin/node` or `/usr/local/bin/node` when launched from Finder.
