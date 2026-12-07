# All Access Dashboard

**Live Production, Show-Control, Audio Telemetry & Stage Companion Platform** built for churches and live venues of any size (from 50-seat portable setups to 50,000+ multi-campus broadcasts).

All Access pairs a **Node.js + SQLite Core Server** (`:4740`) with a frosted **Liquid Glass** web console, native **Rust audio/NDI sidecars**, a **Tauri v2 desktop shell** (Windows & macOS), and a native **Android companion app** optimized for standard phones, **Galaxy Z Fold** dual-pane mode, and **Galaxy Z Flip** Cover/Flex postures.

---

## Highlights

- **Forced Launch Authentication & Saved User Dashboards:**
  - Locks the console on launch until signed in (`Sign In` or self-service `Create Account`).
  - Strict **Admin RBAC**: only Admin accounts can modify backend integrations, audio routes/calibration, rooms, automation rules, and shared layouts.
  - Each account remembers its own **Default Saved Dashboard** (`defaultPresetId`) and can create, star, and customize personal dashboards without disrupting booth/wall screens.
- **Liquid Glass Multi-Theme UI & Adaptive Hardware Performance:**
  - Switch live between **Obsidian Prism**, **Glacier Silk**, **Sunset Velvet**, and **Emerald Aurora**.
  - Built-in **Auto / High / Low-Power** performance toggle adapts canvas DPI, blur effects, ambient orb animations, and polling cadences cleanly for older laptops or mobile devices with zero feature loss.
- **Show Timing, PCO & ProPresenter 7 Sync:**
  - Sub-second synchronized **Show Timer**, **Over/Under Drift**, wall-clock **Run-of-Show**, Planning Center Services live sync (`prev`/`next`/`toggle_control`), and ProPresenter auto-tracking + Clear All/Text/Media/Props layer controls + countdown timers.
  - Full-screen **Stage Confidence Monitor** (`?mode=stage&readonly=1`) and dedicated **Show Caller / Director** focus workspace.
- **Native Audio, Console Mirror & NDI Telemetry:**
  - Isolated Rust DSP engine (`apps/audio-engine`): Windows **ASIO** (Dante Virtual Soundcard) + **WASAPI**, macOS **CoreAudio / CoreMIDI**, calibrated **SPL (dBA/dBC/dBZ, Fast/Slow/Impulse, Leq)**, and adaptive **FFT RTA** (`1/3`, `1/6`, `1/12` octave).
  - Live **Console Mirror** (Behringer X32, Midas M32, Allen & Heath SQ / Avantis / dLive) with channel strips, Automix Hold, and 1-click **Push PCO Mic Names**.
  - Live **NDI mDNS auto-detection** + native JPEG/MJPEG preview bridge (`apps/ndi-bridge`).
- **Crew Paging, TapLink Dynamic NFC & Lobby Child Call:**
  - Page individual crew members or All Crew with urgent vibration alerts and live **Confirmed** read receipts + On-Site check-in presence.
  - **TapLink Dynamic Redirect (`GET /go`):** Automatically routes QR/NFC scans based on the live Run-of-Show cue or ProPresenter slide, plus **Child Call** nursery codes on stage/lobby screens.
- **Android Companion App (`apps/android`):**
  - Auto-scans connected Wi-Fi/LAN via **UDP `4741` beacon** (`ALL_ACCESS_DISCOVER_V1`) and parallel `/24` HTTP `/api/discovery` fallback.
  - Features a floating Liquid Glass capsule dock, 48px+ tactile touch controls, and live Jetpack WindowManager hinge detection for Z Flip & Z Fold.

---

## Quick Start (Windows, macOS & Linux)

### Prerequisites
- **Node.js 20+** and **npm 10+**
- **Optional (Native Audio/NDI Sidecars & Desktop App):** Rust (`rustup`), and C/C++ build tools (Visual Studio Build Tools on Windows, Xcode CLT on macOS)

### 1. Install & Build
```bash
git clone https://github.com/Datsniperman/All-Access-Dashboard.git
cd All-Access-Dashboard
npm install
npm run build
```

### 2. Start the Production Core Server
```bash
npm run start -w @all-access/core-server
```
Or run backend + Vite hot-reload web UI during development:
```bash
# Terminal 1
npm run dev:server

# Terminal 2
npm run dev:web
```

### 3. Open the Dashboard
- **Local Machine:** [http://localhost:4740](http://localhost:4740) (or `http://localhost:5173` in Vite dev mode)
- **Other Booth PCs / iPads / Phones on LAN:** `http://<YOUR_HOST_LAN_IP>:4740`

### 4. Default Station Accounts & PINs
| Username | Role | Default PIN | Capabilities |
| :--- | :--- | :--- | :--- |
| `admin` | `admin` | `1234` | Full access: integrations, rooms, shared presets, crew roles, calibration, show control |
| `foh` | `audio` | `2222` | Console Mirror, Audio capture/smoothing, crew paging, personal dashboards |
| `td` | `operator` | `3333` | Timers, Run-of-Show, PCO/ProPresenter/OBS, stage messages, Child Call, crew paging |
| `stage` | `display` | `0000` | Read-only monitoring & personal saved dashboards |

> Self-registered accounts created from the launch screen start as `display` (safe read-only permissions + personal saved dashboards) until promoted by an Admin in **Settings**. Change any seeded PIN in production!

---

## Native Audio & NDI Sidecars (Optional)

Core Server runs out of the box using simulated telemetry if native binaries aren't compiled yet. To enable hardware ASIO/WASAPI/CoreAudio capture, hardware MIDI out, and live NDI frame previews:

```bash
cargo build --release -p all-access-audio -p all-access-ndi
```
*(Note: On Windows with tighter pagefile limits, pass `-j 1` to `cargo`.)*

Sidecar binaries are picked up automatically from `target/release/` on startup (`apps/core-server`).

---

## macOS Setup & Native `.app` / `.dmg`

See **[MACOS_SETUP.md](./MACOS_SETUP.md)** for full instructions, or run on your Mac:

```bash
chmod +x scripts/build-macos.sh
./scripts/build-macos.sh
```

CoreAudio, CoreMIDI, `libndi.dylib` discovery, and Tauri macOS configuration (`apps/desktop/src-tauri/tauri.macos.conf.json`) are preconfigured.

---

## Android App (Phones, Z Fold & Z Flip)

See **[apps/android/README.md](./apps/android/README.md)** for full Android Studio and Gradle details.

### Sync Web Bundle & Build Debug APK
```bash
npm run build
npm run sync:android
cd apps/android
gradle :app:assembleDebug
```

### Install via ADB
```bash
adb install -r apps/android/app/build/outputs/apk/debug/app-debug.apk
```

When launching on your phone over the same Wi-Fi network as the Core Server:
1. Ensure Windows/macOS firewall allows incoming **TCP `4740`** and **UDP `4741`** on your private network.
2. Tap **Scan Network** in Host Connect (auto-detects via UDP beacon `4741` or `/24` HTTP `/api/discovery`), or enter `http://<HOST_IP>:4740`.
3. Sign in with your station account or create a personal profile.

---

## Network Ports & Endpoints

| Protocol / Port | Purpose |
| :--- | :--- |
| **TCP `4740`** | Fastify HTTP API, static React UI, `/go` TapLink redirects, `/ws` WebSocket Event Bus, `/ws/esp32` |
| **UDP `4741`** | Zero-config LAN discovery responder (`ALL_ACCESS_DISCOVER_V1`) |
| **UDP `5353`** | Passive mDNS NDI source discovery listener (`_ndi._tcp.local`) |
| **UDP `9001`** | Incoming OSC trigger listener (`RuleEngine`) |

Key endpoints:
- `GET /api/health` — Server status, uptime, and LAN URLs
- `GET /api/discovery` — JSON discovery payload used by Android/LAN scanners
- `GET /api/snapshot` — Full initial state snapshot
- `GET /go` / `GET /go/:slug` — TapLink dynamic HTTP redirect following the active cue
- `POST /api/auth/login` · `POST /api/auth/register` · `PUT /api/auth/me/preferences`
- `WS /ws` · `WS /ws/esp32`

---

## Project Architecture & Workspace Layout

See **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)** for deep architectural guarantees.

- `packages/protocol` — Shared TypeScript protocol contracts, WS message types, and deterministic timer math
- `apps/core-server` — Fastify + `ws` + SQLite (`better-sqlite3`) state server, PCO/ProPresenter/OBS/vMix/Q-SYS/Companion/NDI/Audio/TapLink engines
- `apps/web` — React 18 + Vite + Tailwind Liquid Glass frontend + responsive Foldable/Mobile shell
- `apps/android` — Kotlin + AndroidX WebView + Jetpack WindowManager (`FoldingFeature`) Android companion app
- `apps/audio-engine` — Rust audio DSP & MIDI sidecar (`cpal`, `rustfft`, `rtrb`, `midir`, Windows STA COM host / macOS CoreAudio)
- `apps/ndi-bridge` — Rust NDI-to-JPEG video bridge (`libloading`, dynamic Windows/macOS/Linux NDI runtime lookup)
- `apps/desktop` — Tauri v2 desktop wrapper managing the Core Server lifecycle

---

## Running Tests

```bash
# Protocol & Core Server tests (TypeScript + Node test runner)
npm test

# Rust sidecars & desktop check
cargo test -p all-access-audio
cargo test -p all-access-ndi
cargo check -p all-access-desktop
```
