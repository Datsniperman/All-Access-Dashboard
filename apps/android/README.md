# All Access Dashboard — Android Companion App

Native Android host-discovery & foldable-aware companion app for **All Access Live Production & Show Control**.

## Features
- **Zero-Config LAN Server Discovery (`HostScanner.kt`):**
  - Sends `ALL_ACCESS_DISCOVER_V1` UDP broadcasts (port `4741`) across active Wi-Fi interfaces to locate running Windows/macOS/Linux All Access Core Servers automatically.
  - Falls back to bounded parallel `/24` HTTP `/api/discovery` subnet scanning when church/enterprise Wi-Fi isolates UDP broadcast traffic.
  - Automatically probes Android Emulator host bridge (`10.0.2.2:4740`).
- **Phone, Tablet, Z Flip & Z Fold Adaptive Layouts:**
  - Uses Jetpack `androidx.window:window` (`WindowInfoTracker` + `FoldingFeature`) to detect hinge posture (`flat`, `half-opened`) and hinge orientation (`vertical` book mode on Fold, `horizontal` Flex mode on Flip) and updates `--aa-hinge-*` CSS variables live without reloading or dropping the WebSocket connection.
  - Cover screen mini controller view on Flip folded outer screens (`< 340px` compact view), Flex upper-stage / lower-transport split when bent, and dual-pane book view on Fold devices.
- **Keep-Screen-Awake & Low-Overhead Rendering:**
  - Bundles the compiled Vite production UI inside `app/src/main/assets` for instant cold startup and direct LAN WebSocket streaming.
  - Allows Stage / Show Caller operators to lock screen wake (`FLAG_KEEP_SCREEN_ON`) directly from the bridge.

## Building & Syncing
From the repository root:

```powershell
npm run build
npm run sync:android
```

Then open `apps/android` in Android Studio, or build from PowerShell using JDK 17 + Gradle 8.9:

```powershell
cd apps/android
gradle :app:assembleDebug
```
