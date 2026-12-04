# All Access Dashboard — Windows-First Architecture Specification

> **Scope:** Phase 1 targets **Windows 10/11 (x64)** exclusively while isolating OS/hardware adapters behind a decoupled Core State Server and WebSocket/HTTP Event Bus so macOS, Linux, iOS/Android, Raspberry Pi, and ESP32 endpoints can connect in future phases without rewriting the engine.

---

## 1. Tech Stack Decision & Justification

### Selected Stack: **Tauri v2 (Windows Desktop Shell) + Node.js/TypeScript Core Server + Native Rust Audio/Hardware Sidecar**

| Layer | Technology | Why Chosen Over Alternatives |
| :--- | :--- | :--- |
| **Desktop Shell** | **Tauri v2** (Edge WebView2 on Windows 10/11) | ~15 MB memory overhead vs. Electron's bundled Chromium (~150+ MB), leaving critical CPU/RAM headroom on FOH machines running Dante Virtual Soundcard, ProPresenter, NDI, and OBS simultaneously. |
| **Core State Server** | **Node.js 20+ / TypeScript** (Fastify + `ws` + SQLite) | Runs as an independent local LAN server (`:4740`). Any FOH monitor, Stage/Green Room display, or Broadcast iPad on the LAN opens the same live UI via browser. Decoupling the server from the desktop UI means closing or restarting the desktop window never drops show timers, MIDI rules, or telemetry logging. |
| **Native Audio & Hardware Sidecar** | **Rust** (`all-access-audio.exe` via `cpal` + Win32 COM STA + `rtrb` + `midir` + `windows-rs`) | Real-time audio DSP (ASIO, Dante Virtual Soundcard, WASAPI) must never share a process or thread with a garbage-collected JS runtime or WebView UI. Rust provides deterministic zero-allocation callbacks, strict COM apartment pinning, and sub-10ms metering. |
| **Frontend UI** | **React 18 + TypeScript + Vite + Tailwind CSS + `react-grid-layout`** | Hardware-accelerated Canvas/WebGL readiness for Phase 2 RTA, true-dark FOH color palette, strict tabular numerals (`tabular-nums`), and snap-to-grid presets. |
| **Persistence** | **SQLite** (WAL mode, zero external DB setup) | Single-file local database (`all-access.db`) with transactional crash safety, instant backup/export, and 1 Hz time-series telemetry logging. |

---

## 2. Solving Windows ASIO & Dante Virtual Soundcard (DVS) Lockups

Windows ASIO drivers (especially **Dante Virtual Soundcard**, Behringer/Midas X32/Wing, Focusrite, RME, and Yamaha) are notorious for deadlocking host applications when hosted naively. Our architecture prevents driver lockups through five structural guarantees:

### 2.1 Process Isolation (Crash & Hang Containment)
`apps/audio-engine` runs as a dedicated child OS process managed by a supervisor in `apps/core-server`.
- If a third-party ASIO driver hangs inside `ASIOInit()` or `ASIOCreateBuffers()`, **the Show Timer, WebSocket Event Bus, PCO/ProPresenter sync, and React UI remain 100% responsive**.
- A watchdog monitors heartbeats from the audio thread; if callbacks stall for `> 1500 ms`, the supervisor cleanly recycles the sidecar process with exponential backoff.

### 2.2 Strict COM Apartment Pinning (`COINIT_APARTMENTTHREADED`)
Steinberg ASIO drivers are in-process COM DLLs registered under `HKLM\SOFTWARE\ASIO\<DriverName>`. Many require **Single-Threaded Apartment (`STA`)** initialization and a Win32 message pump (`GetMessage` / `DispatchMessage`), whereas Tokio async worker threads and WebView2/Electron threads often initialize **Multi-Threaded Apartment (`MTA`)**.
- **Rule:** All ASIO COM discovery, `CoCreateInstance`, `ASIOInit`, buffer creation, and `ASIOStart`/`ASIOStop`/`ASIOExit` execute exclusively on a **single dedicated OS thread** (`asio-sta-host`) that calls `CoInitializeEx(None, COINIT_APARTMENTTHREADED)` at birth and runs a non-blocking Win32 message pump.

### 2.3 Lock-Free Audio Callback (`bufferSwitch`)
Inside the real-time ASIO/WASAPI callback thread:
- **Zero heap allocations**, **zero mutex locks**, **zero logging/syscalls**, **zero IPC writes**.
- Samples for routed channels are copied directly into a pre-allocated **lock-free SPSC ring buffer (`rtrb`)**.
- A separate `dsp-worker` thread drains the ring buffer every ~16–20 ms (50–60 Hz), computes RMS, Peak, dBA/dBC/Leq, and FFT spectra, and emits compact frames over stdout/named-pipe/loopback WebSocket to `core-server`.

### 2.4 `kAsioResetRequest` & Sample-Rate Change State Machine
Dante Virtual Soundcard emits `asioMessage(kAsioResetRequest)` whenever Dante Controller changes sample rate (48 kHz <-> 96 kHz), switches PTP clock master, or toggles DVS latency mode. Blocking or tearing down inside the callback causes a driver deadlock.

```mermaid
stateDiagram-v2
    [*] --> Disconnected
    Disconnected --> Probing : Enumerate HKLM\SOFTWARE\ASIO + WASAPI
    Probing --> Initializing : Select Device / SampleRate / BufferSize
    Initializing --> Streaming : ASIOStart / WASAPI Start OK
    Initializing --> Backoff : Init Timeout or Driver Busy
    Streaming --> Resetting : kAsioResetRequest / Device Lost / Watchdog Stall
    Resetting --> Backoff : ASIOStop + DisposeBuffers + ASIOExit
    Backoff --> Probing : Wait 1s..8s (auto-reconnect)
```

### 2.5 Clean Teardown on Exit
On `SIGINT`, `SIGTERM`, or parent pipe EOF, the STA host executes `ASIOStop()` -> `ASIODisposeBuffers()` -> `ASIOExit()` -> `CoUninitialize()` before process exit so DVS never remains wedged in an exclusive-lock state.

---

## 3. System Topology & Future-Ready Boundaries

```mermaid
flowchart LR
    subgraph WindowsHost["Windows 10/11 Host Machine"]
        AE["apps/audio-engine (Rust Sidecar)\nASIO STA Host | WASAPI | MIDI | DSP"]
        CS["apps/core-server (Node/TS)\nState Engine | Show Timers | Rules | SQLite"]
        TAURI["apps/desktop (Tauri v2)\nNative Windows WebView2 Shell"]
        AE <-- "IPC JSON/Binary\n(Meters, Devices, Routes)" --> CS
        CS <-- "HTTP + WS (:4740)" --> TAURI
    end

    LAN_FOH["LAN Browser: FOH / Lighting"] <-- "WS / HTTP (:4740)" --> CS
    LAN_STAGE["LAN Browser: Green Room / Stage"] <-- "WS / HTTP (:4740)" --> CS
    EXT_SHOW["Phase 3-4: PCO / ProPresenter / OBS / Q-SYS / Shure"] <--> CS
    FUTURE_ESP["Phase 5 (Deferred): ESP32 MQTT/WS Strip\n& RPi Kiosk / Mobile"] -. "Slim Telemetry Topic" .- CS
```

### Future Expansion Compatibility (Architect Now, Build in Phase 5)
1. **ESP32 Telemetry Endpoint:** The Core Server projects a stripped-down `Esp32TelemetryFrame` (`roomId`, `timerSec`, `driftSec`, `alert`, `activeTitle`, `songKey`, `bpm`, `tally`) at 1–2 Hz without requiring any core refactor.
2. **macOS / Linux / Raspberry Pi Headless:** `apps/core-server` and `apps/web` have zero Windows-only imports; platform hardware providers (`AudioEngineAdapter`, `MidiAdapter`) sit behind TypeScript interfaces in `core-server`.
3. **Mobile (iOS/Android):** Clients talk exclusively over the documented `@all-access/protocol` WebSocket & REST contract.

---

## 4. Monorepo Structure

```text
all-access-dashboard/
├── package.json                 # npm workspaces root
├── tsconfig.base.json           # Shared strict TypeScript compiler options
├── Cargo.toml                   # Rust workspace root (audio-engine, desktop)
├── docs/
│   └── ARCHITECTURE.md          # This specification
├── packages/
│   └── protocol/                # @all-access/protocol: shared types, Zod schemas, timer math
├── apps/
│   ├── core-server/             # @all-access/core-server: Fastify + ws + SQLite + sidecar bridge
│   ├── web/                     # @all-access/web: React + Tailwind + react-grid-layout UI
│   ├── audio-engine/            # Rust native sidecar: WASAPI + ASIO registry probe + DSP stub
│   └── desktop/                 # Tauri v2 Windows desktop wrapper (WebView2 + sidecar launcher)
└── plugins/                     # (Phase 5) Local user plugins directory
```

---

## 5. SQLite Database Schema (`apps/core-server`)

All timestamps are Unix epoch milliseconds (`INTEGER`) unless noted. SQLite runs with `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;`.

1. **`rooms`**: `id TEXT PK`, `name TEXT`, `campus TEXT`, `color TEXT`, `sort_order INTEGER`, `created_at INTEGER`
2. **`service_items`**: `id TEXT PK`, `room_id TEXT FK`, `sort_order INTEGER`, `title TEXT`, `item_type TEXT` (`song`|`message`|`element`|`countdown`|`video`), `planned_duration_sec INTEGER`, `actual_duration_sec INTEGER`, `song_key TEXT`, `bpm REAL`, `arrangement TEXT`, `notes TEXT`, `pco_item_id TEXT`, `propresenter_cue TEXT`
3. **`timer_states`**: `room_id TEXT PK FK`, `active_item_id TEXT`, `status TEXT` (`idle`|`running`|`paused`), `started_at_ms INTEGER`, `accumulated_ms INTEGER`, `planned_duration_ms INTEGER`, `cumulative_drift_ms INTEGER`, `target_end_epoch_ms INTEGER`, `warn_threshold_sec INTEGER`, `critical_threshold_sec INTEGER`, `updated_at_ms INTEGER`
4. **`presets`**: `id TEXT PK`, `name TEXT`, `role TEXT`, `description TEXT`, `is_locked INTEGER`, `is_default INTEGER`, `room_scope TEXT` (`single`|`all`), `layout_json TEXT` (widgets + grid coords + per-widget config), `created_at INTEGER`, `updated_at INTEGER`
5. **`audio_routes`**: `id TEXT PK`, `device_id TEXT`, `driver_type TEXT` (`asio`|`wasapi`), `channel_index INTEGER`, `channel_label TEXT`, `target_role TEXT` (`spl_rta`|`broadcast_meter`|`comms_stt`|`unassigned`), `calibration_offset_db REAL`, `enabled INTEGER`
6. **`telemetry_logs`**: `id INTEGER PK AUTOINCREMENT`, `room_id TEXT`, `service_item_id TEXT`, `ts_ms INTEGER`, `metric_type TEXT` (`spl_dba`|`spl_dbc`|`leq`|`drift_sec`|`viewer_yt`|`viewer_fb`|`rf_alert`), `value_num REAL`, `meta_json TEXT`
7. **`integration_configs`**: `id TEXT PK`, `provider TEXT` (`pco`|`propresenter`|`obs`|`vmix`|`qsys`|`companion`|`smaart`|`shure`|`sennheiser`|`resi`), `room_id TEXT`, `enabled INTEGER`, `config_json TEXT`, `updated_at INTEGER`

---

## 6. WebSocket Event Bus Contract (`ws://<host>:4740/ws`)

Every message uses a typed JSON envelope defined in `@all-access/protocol`:

```json
{
  "type": "timer.state",
  "ts": 1733300000000,
  "roomId": "main-auditorium",
  "payload": { }
}
```

### Core Channels & Events
- **Client -> Server Commands:**
  - `client.hello` (role, clientName, subscribedRoomIds)
  - `timer.command` (`start` | `pause` | `reset` | `next_item` | `prev_item` | `jump_to_item` | `adjust_ms` | `update_thresholds`)
  - `preset.activate` / `preset.save_layout` / `preset.toggle_lock`
  - `audio.command` (`refresh_devices` | `set_route` | `toggle_demo_signal`)
- **Server -> Client Broadcasts:**
  - `system.snapshot` (initial full state sync on connect: rooms, timers, service items, presets, audio devices, audio routes, server LAN URLs, connected client count)
  - `timer.tick` / `timer.state` (frame-accurate anchor-based timing + Over/Under drift)
  - `ros.updated` (Run-of-Show items updated)
  - `preset.updated` (active preset or layout changed)
  - `audio.devices` (discovered Windows ASIO + WASAPI devices)
  - `audio.meters` (high-rate per-channel RMS/Peak/dBA telemetry frames)
  - `system.health` (uptime, sidecar status, connected LAN clients)
