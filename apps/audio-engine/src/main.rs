mod discovery;
mod dsp;
mod midi;
mod sta_host;

use std::io::{self, BufRead, Write};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use rtrb::RingBuffer;
use serde::{Deserialize, Serialize};

use discovery::{enumerate_devices, AudioDeviceInfo};
use dsp::{compute_rta_bands, compute_weighted_powers, RtaBand, SplState};
use midi::{list_midi_ports, send_midi_bytes, MidiPortInfo};
use sta_host::{init_sta_apartment, uninit_sta_apartment, AsioHostState, StaHostHandle};

#[derive(Debug, Deserialize)]
#[serde(tag = "cmd", rename_all = "snake_case")]
enum SidecarCommand {
    ListDevices,
    ListMidi,
    StartCapture {
        #[allow(dead_code)]
        device_id: String,
        sample_rate: u32,
        buffer_size: u32,
    },
    StopCapture,
    SetRtaSmoothing {
        smoothing: String,
    },
    SendMidi {
        port_match: String,
        bytes: Vec<u8>,
    },
    Shutdown,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ChannelMeterOut {
    route_id: String,
    channel_index: u16,
    rms_dbfs: f64,
    peak_dbfs: f64,
    spl_dba: f64,
    spl_dbc: f64,
    spl_dbz: f64,
    spl_fast_dba: f64,
    spl_slow_dba: f64,
    spl_impulse_dba: f64,
    leq_dba: f64,
    clipping: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct MetersFrameOut {
    ts: u64,
    engine_state: &'static str,
    active_device_name: Option<String>,
    sample_rate: u32,
    buffer_size: u32,
    channels: Vec<ChannelMeterOut>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct RtaFrameOut {
    ts: u64,
    sample_rate: u32,
    smoothing: String,
    source_label: String,
    bands: Vec<RtaBand>,
}

#[derive(Debug, Serialize)]
#[serde(tag = "event", rename_all = "snake_case")]
enum SidecarEvent {
    Ready { sta_state: &'static str },
    Devices { devices: Vec<AudioDeviceInfo> },
    MidiPorts { ports: Vec<MidiPortInfo> },
    Meters { frame: MetersFrameOut },
    Rta { frame: RtaFrameOut },
    MidiSent { port: String, bytes: Vec<u8> },
    Error { message: String },
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn emit_event(event: &SidecarEvent) {
    if let Ok(json) = serde_json::to_string(event) {
        let mut stdout = io::stdout().lock();
        let _ = writeln!(stdout, "{json}");
        let _ = stdout.flush();
    }
}

struct CaptureSession {
    stop_flag: Arc<AtomicBool>,
    join_handle: Option<thread::JoinHandle<()>>,
}

impl CaptureSession {
    fn stop(&mut self) {
        self.stop_flag.store(true, Ordering::Relaxed);
        if let Some(h) = self.join_handle.take() {
            let _ = h.join();
        }
    }
}

fn start_wasapi_capture(
    requested_sr: u32,
    buffer_size: u32,
    smoothing_arc: Arc<Mutex<String>>,
) -> Result<CaptureSession, String> {
    let host = cpal::default_host();
    let device = host
        .default_input_device()
        .ok_or_else(|| "No default Windows WASAPI input device found".to_string())?;
    let dev_name = device
        .name()
        .unwrap_or_else(|_| "Default WASAPI Input".to_string());

    let default_cfg = device
        .default_input_config()
        .map_err(|e| format!("Failed to query WASAPI input config: {e}"))?;
    let channels = default_cfg.channels().max(1);
    let sample_rate = default_cfg.sample_rate().0.max(requested_sr.min(48_000));

    let stream_cfg = cpal::StreamConfig {
        channels,
        sample_rate: cpal::SampleRate(sample_rate),
        buffer_size: cpal::BufferSize::Default,
    };

    // Lock-free SPSC ring buffer between real-time audio callback and DSP thread
    let (mut producer, mut consumer) = RingBuffer::<f32>::new(sample_rate as usize * 2);
    let stop_flag = Arc::new(AtomicBool::new(false));
    let stop_worker = Arc::clone(&stop_flag);

    let join_handle = thread::Builder::new()
        .name("dsp-worker".to_string())
        .spawn(move || {
            let stream = match device.build_input_stream(
                &stream_cfg,
                move |data: &[f32], _| {
                    // Zero-allocation real-time audio callback: push ch0 samples into lock-free ring
                    for frame in data.chunks(channels as usize) {
                        let _ = producer.push(frame[0]);
                    }
                },
                |err| {
                    eprintln!("[audio-engine] WASAPI stream error: {err}");
                },
                None,
            ) {
                Ok(s) => s,
                Err(e) => {
                    emit_event(&SidecarEvent::Error {
                        message: format!("Failed to build input stream: {e}"),
                    });
                    return;
                }
            };

            if let Err(e) = stream.play() {
                emit_event(&SidecarEvent::Error {
                    message: format!("Failed to start input stream: {e}"),
                });
                return;
            }

            let mut spl = SplState::new();
            let mut fft_window: Vec<f32> = Vec::with_capacity(2048);

            while !stop_worker.load(Ordering::Relaxed) {
                thread::sleep(Duration::from_millis(50));
                let mut sum_sq = 0.0_f64;
                let mut peak = 0.0_f32;
                let mut count = 0_usize;

                while let Ok(sample) = consumer.pop() {
                    let abs = sample.abs();
                    if abs > peak {
                        peak = abs;
                    }
                    sum_sq += (sample as f64) * (sample as f64);
                    count += 1;

                    fft_window.push(sample);
                    if fft_window.len() > 2048 {
                        let drain = fft_window.len() - 2048;
                        fft_window.drain(0..drain);
                    }
                }

                if count == 0 {
                    continue;
                }

                let mean_sq = (sum_sq / (count as f64)).max(1e-12);
                let rms_dbfs = (10.0 * mean_sq.log10()).clamp(-96.0, 0.0);
                let peak_dbfs = (20.0 * (peak.max(1e-6) as f64).log10()).clamp(-96.0, 0.0);
                let (power_a, power_c) = if fft_window.len() >= 256 {
                    compute_weighted_powers(&fft_window, sample_rate)
                } else {
                    (mean_sq, mean_sq)
                };
                let (fast_dba, slow_dba, impulse_dba, leq_dba) =
                    spl.push_block(power_a, (count as f64) / (sample_rate as f64), 94.0);
                let spl_dbc = 10.0 * power_c.log10() + 94.0;
                let spl_dbz = 10.0 * mean_sq.log10() + 94.0;

                emit_event(&SidecarEvent::Meters {
                    frame: MetersFrameOut {
                        ts: now_ms(),
                        engine_state: "streaming",
                        active_device_name: Some(dev_name.clone()),
                        sample_rate,
                        buffer_size,
                        channels: vec![ChannelMeterOut {
                            route_id: "route-spl-1".to_string(),
                            channel_index: 0,
                            rms_dbfs: (rms_dbfs * 10.0).round() / 10.0,
                            peak_dbfs: (peak_dbfs * 10.0).round() / 10.0,
                            spl_dba: (fast_dba * 10.0).round() / 10.0,
                            spl_dbc: (spl_dbc * 10.0).round() / 10.0,
                            spl_dbz: (spl_dbz * 10.0).round() / 10.0,
                            spl_fast_dba: (fast_dba * 10.0).round() / 10.0,
                            spl_slow_dba: (slow_dba * 10.0).round() / 10.0,
                            spl_impulse_dba: (impulse_dba * 10.0).round() / 10.0,
                            leq_dba: (leq_dba * 10.0).round() / 10.0,
                            clipping: peak >= 0.98,
                        }],
                    },
                });

                if fft_window.len() >= 512 {
                    let smoothing = smoothing_arc
                        .lock()
                        .map(|s| s.clone())
                        .unwrap_or_else(|_| "1/3".to_string());
                    let bands = compute_rta_bands(&fft_window, sample_rate, &smoothing);
                    emit_event(&SidecarEvent::Rta {
                        frame: RtaFrameOut {
                            ts: now_ms(),
                            sample_rate,
                            smoothing,
                            source_label: dev_name.clone(),
                            bands,
                        },
                    });
                }
            }
        })
        .map_err(|e| format!("Failed to spawn DSP worker: {e}"))?;

    Ok(CaptureSession {
        stop_flag,
        join_handle: Some(join_handle),
    })
}

enum StaTask {
    ProbeDevicesAndMidi,
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let ipc_mode = args.iter().any(|a| a == "--ipc");

    if !ipc_mode {
        let devices = enumerate_devices();
        println!(
            "{}",
            serde_json::to_string_pretty(&devices).unwrap_or_else(|_| "[]".to_string())
        );
        return;
    }

    let (tx, rx) = std::sync::mpsc::channel::<StaTask>();
    let sta_thread = thread::Builder::new()
        .name("asio-sta-host".to_string())
        .spawn(move || {
            let _ = init_sta_apartment();
            let mut host = StaHostHandle::new();
            host.state = AsioHostState::Probing;
            let _state = host.state;
            emit_event(&SidecarEvent::Ready {
                sta_state: "sta_initialized",
            });

            while let Ok(task) = rx.recv() {
                match task {
                    StaTask::ProbeDevicesAndMidi => {
                        emit_event(&SidecarEvent::Devices {
                            devices: enumerate_devices(),
                        });
                        emit_event(&SidecarEvent::MidiPorts {
                            ports: list_midi_ports(),
                        });
                    }
                }
            }

            uninit_sta_apartment();
        })
        .expect("failed to spawn asio-sta-host thread");

    let smoothing = Arc::new(Mutex::new("1/3".to_string()));
    let mut capture: Option<CaptureSession> = None;

    let stdin = io::stdin();
    for line in stdin.lock().lines() {
        let Ok(line) = line else { break };
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        match serde_json::from_str::<SidecarCommand>(trimmed) {
            Ok(SidecarCommand::ListDevices) => {
                let _ = tx.send(StaTask::ProbeDevicesAndMidi);
            }
            Ok(SidecarCommand::ListMidi) => {
                emit_event(&SidecarEvent::MidiPorts {
                    ports: list_midi_ports(),
                });
            }
            Ok(SidecarCommand::StartCapture {
                device_id: _,
                sample_rate,
                buffer_size,
            }) => {
                if let Some(mut prev) = capture.take() {
                    prev.stop();
                }
                match start_wasapi_capture(sample_rate, buffer_size, Arc::clone(&smoothing)) {
                    Ok(session) => capture = Some(session),
                    Err(message) => emit_event(&SidecarEvent::Error { message }),
                }
            }
            Ok(SidecarCommand::StopCapture) => {
                if let Some(mut prev) = capture.take() {
                    prev.stop();
                }
            }
            Ok(SidecarCommand::SetRtaSmoothing { smoothing: next }) => {
                if let Ok(mut guard) = smoothing.lock() {
                    *guard = next;
                }
            }
            Ok(SidecarCommand::SendMidi { port_match, bytes }) => {
                match send_midi_bytes(&port_match, &bytes) {
                    Ok(port) => emit_event(&SidecarEvent::MidiSent { port, bytes }),
                    Err(message) => emit_event(&SidecarEvent::Error { message }),
                }
            }
            Ok(SidecarCommand::Shutdown) => {
                break;
            }
            Err(err) => {
                eprintln!("[audio-engine] invalid command: {err}");
            }
        }
    }

    if let Some(mut prev) = capture.take() {
        prev.stop();
    }
    drop(tx);
    let _ = sta_thread.join();
}

#[cfg(test)]
mod tests {
    use super::discovery::enumerate_devices;
    use super::midi::list_midi_ports;
    use super::sta_host::{AsioHostState, StaHostHandle};

    #[test]
    fn sta_host_starts_disconnected() {
        let h = StaHostHandle::new();
        assert_eq!(h.state, AsioHostState::Disconnected);
    }

    #[test]
    fn enumerate_devices_and_midi_do_not_panic() {
        let _devices = enumerate_devices();
        let _midi = list_midi_ports();
    }
}
