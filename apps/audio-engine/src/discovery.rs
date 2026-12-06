use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioDeviceInfo {
    pub id: String,
    pub name: String,
    pub driver_type: String,
    pub is_dante: bool,
    pub input_channels: u16,
    pub output_channels: u16,
    pub supported_sample_rates: Vec<u32>,
    pub default_sample_rate: u32,
    pub available: bool,
    pub clsid: Option<String>,
}

/// Enumerates Windows WASAPI audio devices via `cpal` and installed Windows ASIO
/// drivers (e.g., Dante Virtual Soundcard, USB interfaces) via `HKLM\SOFTWARE\ASIO`.
pub fn enumerate_devices() -> Vec<AudioDeviceInfo> {
    let mut devices = Vec::new();
    devices.extend(enumerate_asio_registry());
    devices.extend(enumerate_wasapi_cpal());
    devices
}

#[cfg(windows)]
fn enumerate_asio_registry() -> Vec<AudioDeviceInfo> {
    use winreg::enums::HKEY_LOCAL_MACHINE;
    use winreg::RegKey;

    let mut out = Vec::new();
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let Ok(asio_root) = hklm.open_subkey("SOFTWARE\\ASIO") else {
        return out;
    };

    for subkey_name in asio_root.enum_keys().flatten() {
        let Ok(subkey) = asio_root.open_subkey(&subkey_name) else {
            continue;
        };
        let description: String = subkey
            .get_value("Description")
            .unwrap_or_else(|_| subkey_name.clone());
        let clsid: Option<String> = subkey.get_value("CLSID").ok();
        let lower = format!("{} {}", subkey_name, description).to_lowercase();
        let is_dante = lower.contains("dante");

        out.push(AudioDeviceInfo {
            id: format!("asio:{}", subkey_name),
            name: description,
            driver_type: "asio".to_string(),
            is_dante,
            // Channel counts are populated upon STA ASIOInit() in Phase 2
            input_channels: if is_dante { 64 } else { 32 },
            output_channels: if is_dante { 64 } else { 32 },
            supported_sample_rates: vec![44100, 48000, 96000],
            default_sample_rate: 48000,
            available: true,
            clsid,
        });
    }

    out
}

#[cfg(not(windows))]
fn enumerate_asio_registry() -> Vec<AudioDeviceInfo> {
    Vec::new()
}

fn system_driver_type() -> &'static str {
    #[cfg(target_os = "macos")]
    {
        "coreaudio"
    }
    #[cfg(target_os = "linux")]
    {
        "alsa"
    }
    #[cfg(windows)]
    {
        "wasapi"
    }
}

fn system_driver_prefix() -> &'static str {
    #[cfg(target_os = "macos")]
    {
        "CoreAudio"
    }
    #[cfg(target_os = "linux")]
    {
        "ALSA"
    }
    #[cfg(windows)]
    {
        "WASAPI"
    }
}

fn enumerate_wasapi_cpal() -> Vec<AudioDeviceInfo> {
    use cpal::traits::{DeviceTrait, HostTrait};

    let mut out = Vec::new();
    let host = cpal::default_host();
    let driver = system_driver_type();
    let prefix = system_driver_prefix();

    if let Ok(input_devices) = host.input_devices() {
        for (idx, dev) in input_devices.enumerate() {
            let name = dev
                .name()
                .unwrap_or_else(|_| format!("{prefix} Input {}", idx + 1));
            let lower = name.to_lowercase();
            let (channels, default_sr, rates) = match dev.default_input_config() {
                Ok(cfg) => {
                    let sr = cfg.sample_rate().0;
                    let mut supported = vec![44100, 48000];
                    if !supported.contains(&sr) {
                        supported.push(sr);
                    }
                    supported.sort_unstable();
                    (cfg.channels(), sr, supported)
                }
                Err(_) => (2, 48000, vec![44100, 48000]),
            };

            out.push(AudioDeviceInfo {
                id: format!("{driver}-in:{idx}:{}", sanitize_id(&name)),
                name,
                driver_type: driver.to_string(),
                is_dante: lower.contains("dante"),
                input_channels: channels,
                output_channels: 0,
                supported_sample_rates: rates,
                default_sample_rate: default_sr,
                available: true,
                clsid: None,
            });
        }
    }

    out
}

fn sanitize_id(input: &str) -> String {
    input
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c.to_ascii_lowercase() } else { '-' })
        .collect()
}
