/// Windows ASIO STA Host & Lock-Free Ring Buffer Architecture (Phase 1 Foundation)
///
/// Guarantees that Steinberg ASIO COM drivers (such as Dante Virtual Soundcard)
/// always initialize, run, and tear down on a single dedicated thread initialized
/// with `COINIT_APARTMENTTHREADED` (STA), completely isolated from Tokio/MTA threads
/// and UI runtimes.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[allow(dead_code)]
pub enum AsioHostState {
    Disconnected,
    Probing,
    Initializing,
    Streaming,
    Resetting,
    Backoff,
}

#[derive(Debug, Clone)]
pub struct StaHostHandle {
    pub state: AsioHostState,
}

impl StaHostHandle {
    pub fn new() -> Self {
        Self {
            state: AsioHostState::Disconnected,
        }
    }
}

/// Initializes COM STA (`COINIT_APARTMENTTHREADED`) on the calling thread on Windows.
#[cfg(windows)]
pub fn init_sta_apartment() -> Result<(), String> {
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_APARTMENTTHREADED};
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED)
            .ok()
            .map_err(|e| format!("CoInitializeEx STA failed: {e}"))
    }
}

#[cfg(not(windows))]
pub fn init_sta_apartment() -> Result<(), String> {
    Ok(())
}

/// Uninitializes COM STA on the dedicated ASIO host thread prior to thread exit.
#[cfg(windows)]
pub fn uninit_sta_apartment() {
    use windows::Win32::System::Com::CoUninitialize;
    unsafe {
        CoUninitialize();
    }
}

#[cfg(not(windows))]
pub fn uninit_sta_apartment() {}
