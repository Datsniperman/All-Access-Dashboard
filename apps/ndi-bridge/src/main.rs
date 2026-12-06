use std::env;
use std::ffi::{c_char, c_void, CStr, CString};
use std::io::{self, BufWriter, Write};
use std::path::PathBuf;
use std::ptr;
use std::time::{Duration, Instant};

use jpeg_encoder::{ColorType, Encoder};
use libloading::{Library, Symbol};
use serde::Serialize;

#[repr(C)]
#[derive(Clone, Copy)]
struct NdiSource {
    p_ndi_name: *const c_char,
    p_url_address: *const c_char,
}

#[repr(C)]
struct NdiFindCreate {
    show_local_sources: bool,
    p_groups: *const c_char,
    p_extra_ips: *const c_char,
}

#[repr(C)]
struct NdiRecvCreateV3 {
    source_to_connect_to: NdiSource,
    color_format: i32,
    bandwidth: i32,
    allow_video_fields: bool,
    p_ndi_recv_name: *const c_char,
}

#[repr(C)]
struct NdiVideoFrameV2 {
    xres: i32,
    yres: i32,
    fourcc: u32,
    frame_rate_n: i32,
    frame_rate_d: i32,
    picture_aspect_ratio: f32,
    frame_format_type: i32,
    timecode: i64,
    p_data: *mut u8,
    line_stride_or_size: i32,
    p_metadata: *const c_char,
    timestamp: i64,
}

const NDI_FRAME_TYPE_VIDEO: i32 = 1;
const NDI_COLOR_FORMAT_BGRX_BGRA: i32 = 0;
const NDI_BANDWIDTH_LOWEST: i32 = 0;
const NDI_BANDWIDTH_HIGHEST: i32 = 100;

const FOURCC_BGRA: u32 = u32::from_le_bytes(*b"BGRA");
const FOURCC_BGRX: u32 = u32::from_le_bytes(*b"BGRX");
const FOURCC_RGBA: u32 = u32::from_le_bytes(*b"RGBA");
const FOURCC_RGBX: u32 = u32::from_le_bytes(*b"RGBX");
const FOURCC_UYVY: u32 = u32::from_le_bytes(*b"UYVY");
const FOURCC_UYVA: u32 = u32::from_le_bytes(*b"UYVA");

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ListedNdiSource {
    name: String,
    url: String,
}

#[cfg(windows)]
fn ndi_lib_filename() -> &'static str {
    "Processing.NDI.Lib.x64.dll"
}

#[cfg(target_os = "macos")]
fn ndi_lib_filename() -> &'static str {
    "libndi.dylib"
}

#[cfg(all(unix, not(target_os = "macos")))]
fn ndi_lib_filename() -> &'static str {
    "libndi.so"
}

fn find_ndi_lib() -> Option<PathBuf> {
    let lib_name = ndi_lib_filename();
    let env_vars = [
        "NDI_RUNTIME_DIR_V6",
        "NDI_RUNTIME_DIR_V5",
        "NDI_RUNTIME_DIR_V4",
        "NDI_RUNTIME_DIR",
    ];
    for var in env_vars {
        if let Ok(dir) = env::var(var) {
            let p = PathBuf::from(&dir).join(lib_name);
            if p.exists() {
                return Some(p);
            }
            #[cfg(target_os = "macos")]
            {
                let dylib_fallback = PathBuf::from(&dir).join("libndi_licenses.dylib");
                if dylib_fallback.exists() && p.exists() {
                    return Some(p);
                }
            }
        }
    }

    #[cfg(windows)]
    {
        let known = [
            r"C:\Program Files\NDI\NDI 6 Runtime\v6\Processing.NDI.Lib.x64.dll",
            r"C:\Program Files\NDI\NDI 5 Runtime\v5\Processing.NDI.Lib.x64.dll",
            r"C:\Program Files\NDI\NDI 4 Runtime\v4\Processing.NDI.Lib.x64.dll",
            r"C:\Program Files\NDI\NDI 6 Tools\Studio Monitor\Processing.NDI.Lib.x64.dll",
            r"C:\Program Files\NDI\NDI 5 Tools\Studio Monitor\Processing.NDI.Lib.x64.dll",
            r"C:\Program Files\Capture 2023\Processing.NDI.Lib.x64.dll",
        ];
        for k in known {
            let p = PathBuf::from(k);
            if p.exists() {
                return Some(p);
            }
        }

        if let Ok(entries) = std::fs::read_dir(r"C:\Program Files") {
            for entry in entries.flatten() {
                let candidate = entry.path().join(lib_name);
                if candidate.exists() {
                    return Some(candidate);
                }
            }
        }
    }

    #[cfg(target_os = "macos")]
    {
        let known = [
            "/Library/NDI SDK for Apple/lib/macOS/libndi.dylib",
            "/Library/Application Support/NewTek/NDI/libndi.dylib",
            "/Applications/NDI Video Monitor.app/Contents/Frameworks/libndi.dylib",
            "/usr/local/lib/libndi.dylib",
            "/opt/homebrew/lib/libndi.dylib",
        ];
        for k in known {
            let p = PathBuf::from(k);
            if p.exists() {
                return Some(p);
            }
        }
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let known = [
            "/usr/local/lib/libndi.so",
            "/usr/lib/libndi.so",
            "/usr/lib/x86_64-linux-gnu/libndi.so",
        ];
        for k in known {
            let p = PathBuf::from(k);
            if p.exists() {
                return Some(p);
            }
        }
    }

    None
}

fn load_ndi_library() -> Result<Library, String> {
    let lib_name = ndi_lib_filename();
    if let Some(path) = find_ndi_lib() {
        unsafe { Library::new(&path) }
            .map_err(|e| format!("Failed loading {}: {e}", path.display()))
    } else {
        unsafe { Library::new(lib_name) }
            .map_err(|e| format!("{lib_name} not found on system: {e}"))
    }
}

fn decode_frame_to_rgb_scaled(frame: &NdiVideoFrameV2) -> Option<(u32, u32, Vec<u8>)> {
    let w = frame.xres.max(0) as usize;
    let h = frame.yres.max(0) as usize;
    if w == 0 || h == 0 || frame.p_data.is_null() {
        return None;
    }

    let stride = if frame.line_stride_or_size > 0 {
        frame.line_stride_or_size as usize
    } else if frame.fourcc == FOURCC_UYVY || frame.fourcc == FOURCC_UYVA {
        w * 2
    } else {
        w * 4
    };

    // Downsample preview cleanly to <= 640px wide for low-latency dashboard streaming
    let max_w = 640_usize;
    let step = if w > max_w { (w + max_w - 1) / max_w } else { 1 };
    let out_w = (w + step - 1) / step;
    let out_h = (h + step - 1) / step;
    let mut rgb = Vec::with_capacity(out_w * out_h * 3);

    unsafe {
        if frame.fourcc == FOURCC_BGRA || frame.fourcc == FOURCC_BGRX {
            for y in (0..h).step_by(step) {
                let row = frame.p_data.add(y * stride);
                for x in (0..w).step_by(step) {
                    let px = row.add(x * 4);
                    rgb.push(*px.add(2)); // R
                    rgb.push(*px.add(1)); // G
                    rgb.push(*px);        // B
                }
            }
        } else if frame.fourcc == FOURCC_RGBA || frame.fourcc == FOURCC_RGBX {
            for y in (0..h).step_by(step) {
                let row = frame.p_data.add(y * stride);
                for x in (0..w).step_by(step) {
                    let px = row.add(x * 4);
                    rgb.push(*px);
                    rgb.push(*px.add(1));
                    rgb.push(*px.add(2));
                }
            }
        } else if frame.fourcc == FOURCC_UYVY || frame.fourcc == FOURCC_UYVA {
            for y in (0..h).step_by(step) {
                let row = frame.p_data.add(y * stride);
                for x in (0..w).step_by(step) {
                    let pair_x = (x & !1) * 2;
                    let u = *row.add(pair_x) as f32 - 128.0;
                    let v = *row.add(pair_x + 2) as f32 - 128.0;
                    let y_val = *row.add(x * 2 + 1) as f32;
                    let r = (y_val + 1.402 * v).clamp(0.0, 255.0) as u8;
                    let g = (y_val - 0.344136 * u - 0.714136 * v).clamp(0.0, 255.0) as u8;
                    let b = (y_val + 1.772 * u).clamp(0.0, 255.0) as u8;
                    rgb.push(r);
                    rgb.push(g);
                    rgb.push(b);
                }
            }
        } else {
            return None;
        }
    }

    Some((out_w as u32, out_h as u32, rgb))
}

fn main() {
    let args: Vec<String> = env::args().collect();
    let list_mode = args.iter().any(|a| a == "--list");

    let mut source_name: Option<String> = None;
    let mut source_url: Option<String> = None;
    let mut i = 1;
    while i < args.len() {
        if args[i] == "--source" && i + 1 < args.len() {
            source_name = Some(args[i + 1].clone());
            i += 2;
        } else if args[i] == "--url" && i + 1 < args.len() {
            source_url = Some(args[i + 1].clone());
            i += 2;
        } else {
            i += 1;
        }
    }

    let lib = match load_ndi_library() {
        Ok(l) => l,
        Err(e) => {
            eprintln!("[ndi-bridge] {e}");
            std::process::exit(1);
        }
    };

    unsafe {
        let ndi_init: Symbol<unsafe extern "C" fn() -> bool> =
            lib.get(b"NDIlib_initialize\0").expect("NDIlib_initialize");
        let ndi_destroy: Symbol<unsafe extern "C" fn()> =
            lib.get(b"NDIlib_destroy\0").expect("NDIlib_destroy");

        if !ndi_init() {
            eprintln!("[ndi-bridge] NDIlib_initialize failed");
            std::process::exit(1);
        }

        if list_mode {
            let find_create: Symbol<unsafe extern "C" fn(*const NdiFindCreate) -> *mut c_void> =
                lib.get(b"NDIlib_find_create_v2\0").expect("NDIlib_find_create_v2");
            let find_wait: Symbol<unsafe extern "C" fn(*mut c_void, u32) -> bool> =
                lib.get(b"NDIlib_find_wait_for_sources\0").expect("NDIlib_find_wait_for_sources");
            let find_get: Symbol<unsafe extern "C" fn(*mut c_void, *mut u32) -> *const NdiSource> =
                lib.get(b"NDIlib_find_get_current_sources\0").expect("NDIlib_find_get_current_sources");
            let find_destroy: Symbol<unsafe extern "C" fn(*mut c_void)> =
                lib.get(b"NDIlib_find_destroy\0").expect("NDIlib_find_destroy");

            let cfg = NdiFindCreate {
                show_local_sources: true,
                p_groups: ptr::null(),
                p_extra_ips: ptr::null(),
            };
            let finder = find_create(&cfg);
            if !finder.is_null() {
                find_wait(finder, 1200);
                let mut count: u32 = 0;
                let ptr = find_get(finder, &mut count);
                let mut listed = Vec::new();
                if !ptr.is_null() && count > 0 {
                    let slice = std::slice::from_raw_parts(ptr, count as usize);
                    for s in slice {
                        let name = if s.p_ndi_name.is_null() {
                            String::new()
                        } else {
                            CStr::from_ptr(s.p_ndi_name).to_string_lossy().into_owned()
                        };
                        let url = if s.p_url_address.is_null() {
                            String::new()
                        } else {
                            CStr::from_ptr(s.p_url_address).to_string_lossy().into_owned()
                        };
                        listed.push(ListedNdiSource { name, url });
                    }
                }
                println!("{}", serde_json::to_string(&listed).unwrap_or_else(|_| "[]".into()));
                find_destroy(finder);
            } else {
                println!("[]");
            }
            ndi_destroy();
            return;
        }

        let Some(src_name) = source_name else {
            eprintln!("Usage: all-access-ndi --source <NDI_NAME> [--url <IP:PORT>] | --list");
            ndi_destroy();
            std::process::exit(2);
        };

        let recv_create: Symbol<unsafe extern "C" fn(*const NdiRecvCreateV3) -> *mut c_void> =
            lib.get(b"NDIlib_recv_create_v3\0").expect("NDIlib_recv_create_v3");
        let recv_capture: Symbol<
            unsafe extern "C" fn(*mut c_void, *mut NdiVideoFrameV2, *mut c_void, *mut c_void, u32) -> i32,
        > = lib.get(b"NDIlib_recv_capture_v2\0").expect("NDIlib_recv_capture_v2");
        let recv_free_video: Symbol<unsafe extern "C" fn(*mut c_void, *const NdiVideoFrameV2)> =
            lib.get(b"NDIlib_recv_free_video_v2\0").expect("NDIlib_recv_free_video_v2");
        let recv_destroy: Symbol<unsafe extern "C" fn(*mut c_void)> =
            lib.get(b"NDIlib_recv_destroy\0").expect("NDIlib_recv_destroy");

        let c_name = CString::new(src_name).unwrap();
        let c_url = source_url.and_then(|u| CString::new(u).ok());
        let c_recv_name = CString::new("All Access Dashboard Preview").unwrap();

        let create_cfg = NdiRecvCreateV3 {
            source_to_connect_to: NdiSource {
                p_ndi_name: c_name.as_ptr(),
                p_url_address: c_url.as_ref().map(|u| u.as_ptr()).unwrap_or(ptr::null()),
            },
            color_format: NDI_COLOR_FORMAT_BGRX_BGRA,
            bandwidth: if env::var("ALL_ACCESS_NDI_HIGH_BW").is_ok() {
                NDI_BANDWIDTH_HIGHEST
            } else {
                NDI_BANDWIDTH_LOWEST
            },
            allow_video_fields: false,
            p_ndi_recv_name: c_recv_name.as_ptr(),
        };

        let recv = recv_create(&create_cfg);
        if recv.is_null() {
            eprintln!("[ndi-bridge] NDIlib_recv_create_v3 returned null");
            ndi_destroy();
            std::process::exit(1);
        }

        let mut stdout = BufWriter::new(io::stdout().lock());
        let mut last_emit = Instant::now() - Duration::from_millis(100);
        let min_frame_interval = Duration::from_millis(50); // ~20 fps cap for crisp, low-CPU preview

        loop {
            let mut vframe: NdiVideoFrameV2 = std::mem::zeroed();
            let ftype = recv_capture(recv, &mut vframe, ptr::null_mut(), ptr::null_mut(), 1000);
            if ftype == NDI_FRAME_TYPE_VIDEO {
                let now = Instant::now();
                if now.duration_since(last_emit) >= min_frame_interval {
                    if let Some((out_w, out_h, rgb)) = decode_frame_to_rgb_scaled(&vframe) {
                        let mut jpeg_buf: Vec<u8> = Vec::with_capacity(64 * 1024);
                        let enc = Encoder::new(&mut jpeg_buf, 72);
                        if enc.encode(&rgb, out_w as u16, out_h as u16, ColorType::Rgb).is_ok() {
                            let len_bytes = (jpeg_buf.len() as u32).to_le_bytes();
                            if stdout.write_all(&len_bytes).is_err()
                                || stdout.write_all(&jpeg_buf).is_err()
                                || stdout.flush().is_err()
                            {
                                recv_free_video(recv, &vframe);
                                break;
                            }
                            last_emit = now;
                        }
                    }
                }
                recv_free_video(recv, &vframe);
            }
        }

        recv_destroy(recv);
        ndi_destroy();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_bgra_frame_to_rgb() {
        let mut bgra = vec![10_u8, 20, 30, 255, 40, 50, 60, 255, 70, 80, 90, 255, 100, 110, 120, 255];
        let frame = NdiVideoFrameV2 {
            xres: 2,
            yres: 2,
            fourcc: FOURCC_BGRA,
            frame_rate_n: 30000,
            frame_rate_d: 1001,
            picture_aspect_ratio: 1.0,
            frame_format_type: 1,
            timecode: 0,
            p_data: bgra.as_mut_ptr(),
            line_stride_or_size: 8,
            p_metadata: ptr::null(),
            timestamp: 0,
        };
        let (w, h, rgb) = decode_frame_to_rgb_scaled(&frame).expect("decoded");
        assert_eq!((w, h), (2, 2));
        assert_eq!(rgb[0..3], [30, 20, 10]); // B,G,R -> R,G,B
    }
}
