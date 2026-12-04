use std::f32::consts::PI;
use rustfft::{num_complex::Complex, FftPlanner};
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RtaBand {
    pub freq_hz: f32,
    pub magnitude_db: f32,
}

#[derive(Debug, Clone)]
pub struct SplState {
    pub fast_energy: f64,
    pub slow_energy: f64,
    pub impulse_energy: f64,
    pub leq_energy_sum: f64,
    pub leq_samples: u64,
}

impl SplState {
    pub fn new() -> Self {
        Self {
            fast_energy: 1e-12,
            slow_energy: 1e-12,
            impulse_energy: 1e-12,
            leq_energy_sum: 0.0,
            leq_samples: 0,
        }
    }

    /// Updates Fast (125 ms), Slow (1000 ms), Impulse (35 ms attack), and integrated Leq SPL values.
    pub fn push_block(&mut self, mean_square: f64, block_duration_sec: f64, cal_offset_db: f64) -> (f64, f64, f64, f64) {
        let alpha_fast = 1.0 - (-block_duration_sec / 0.125).exp();
        let alpha_slow = 1.0 - (-block_duration_sec / 1.0).exp();
        let alpha_imp = 1.0 - (-block_duration_sec / 0.035).exp();

        let energy = mean_square.max(1e-12);
        self.fast_energy = (1.0 - alpha_fast) * self.fast_energy + alpha_fast * energy;
        self.slow_energy = (1.0 - alpha_slow) * self.slow_energy + alpha_slow * energy;
        self.impulse_energy = if energy > self.impulse_energy {
            (1.0 - alpha_imp) * self.impulse_energy + alpha_imp * energy
        } else {
            // Standard IEC 61672 Impulse decay ~1500 ms
            let alpha_decay = 1.0 - (-block_duration_sec / 1.5).exp();
            (1.0 - alpha_decay) * self.impulse_energy + alpha_decay * energy
        };
        self.leq_energy_sum += energy;
        self.leq_samples += 1;

        let leq_avg = (self.leq_energy_sum / (self.leq_samples.max(1) as f64)).max(1e-12);
        let to_db = |e: f64| -> f64 { 10.0 * e.log10() + cal_offset_db };

        (to_db(self.fast_energy), to_db(self.slow_energy), to_db(self.impulse_energy), to_db(leq_avg))
    }
}

/// First-order + biquad approximation of IEC 61672 A-weighting & C-weighting in the frequency domain
/// applied to FFT power bins for calibrated dBA/dBC estimation and octave-band RTA smoothing.
pub fn a_weight_db(freq_hz: f32) -> f32 {
    if freq_hz <= 1.0 {
        return -80.0;
    }
    let f2 = freq_hz * freq_hz;
    let num = 12194.0_f32.powi(2) * f2 * f2;
    let den = (f2 + 20.6_f32.powi(2))
        * ((f2 + 107.7_f32.powi(2)) * (f2 + 737.9_f32.powi(2))).sqrt()
        * (f2 + 12194.0_f32.powi(2));
    if den <= 0.0 {
        return -80.0;
    }
    20.0 * (num / den).log10() + 2.0
}

pub fn c_weight_db(freq_hz: f32) -> f32 {
    if freq_hz <= 1.0 {
        return -60.0;
    }
    let f2 = freq_hz * freq_hz;
    let num = 12194.0_f32.powi(2) * f2;
    let den = (f2 + 20.6_f32.powi(2)) * (f2 + 12194.0_f32.powi(2));
    if den <= 0.0 {
        return -60.0;
    }
    20.0 * (num / den).log10() + 0.06
}

/// Computes IEC 61672 A-weighted and C-weighted total power ratios from time-domain audio via FFT.
pub fn compute_weighted_powers(samples: &[f32], sample_rate: u32) -> (f64, f64) {
    let n = samples.len().max(256).next_power_of_two().min(2048);
    let mut planner = FftPlanner::<f32>::new();
    let fft = planner.plan_fft_forward(n);

    let mut buffer: Vec<Complex<f32>> = vec![Complex::new(0.0, 0.0); n];
    let copy_len = samples.len().min(n);
    for i in 0..copy_len {
        let hann = 0.5 * (1.0 - (2.0 * PI * (i as f32) / (copy_len as f32)).cos());
        buffer[i] = Complex::new(samples[i] * hann, 0.0);
    }
    fft.process(&mut buffer);

    let bin_hz = (sample_rate as f32) / (n as f32);
    let mut power_a = 0.0_f64;
    let mut power_c = 0.0_f64;
    for b in 1..(n / 2) {
        let freq = (b as f32) * bin_hz;
        let mag = (buffer[b].norm() / (n as f32 * 0.5)) as f64;
        let p = mag * mag;
        let wa = 10.0_f64.powf((a_weight_db(freq) as f64) / 10.0);
        let wc = 10.0_f64.powf((c_weight_db(freq) as f64) / 10.0);
        power_a += p * wa;
        power_c += p * wc;
    }

    (power_a.max(1e-12), power_c.max(1e-12))
}

/// Computes fractional-octave RTA spectrum bands (1/3, 1/6, or 1/12 octave) from time-domain audio.
pub fn compute_rta_bands(samples: &[f32], sample_rate: u32, smoothing: &str) -> Vec<RtaBand> {
    let n = samples.len().max(256).next_power_of_two().min(4096);
    let mut planner = FftPlanner::<f32>::new();
    let fft = planner.plan_fft_forward(n);

    let mut buffer: Vec<Complex<f32>> = vec![Complex::new(0.0, 0.0); n];
    let copy_len = samples.len().min(n);
    for i in 0..copy_len {
        let hann = 0.5 * (1.0 - (2.0 * PI * (i as f32) / (copy_len as f32)).cos());
        buffer[i] = Complex::new(samples[i] * hann, 0.0);
    }

    fft.process(&mut buffer);

    let step_fraction = match smoothing {
        "1/12" => 1.0 / 12.0,
        "1/6" => 1.0 / 6.0,
        _ => 1.0 / 3.0,
    };

    let mut centers = Vec::new();
    let mut k = 0;
    loop {
        let f = 20.0 * 2.0_f32.powf((k as f32) * step_fraction);
        if f > 20_000.0 {
            break;
        }
        centers.push(f);
        k += 1;
    }

    let half_ratio = 2.0_f32.powf(step_fraction * 0.5);
    let bin_hz = (sample_rate as f32) / (n as f32);
    let nyquist_bins = n / 2;

    centers
        .into_iter()
        .map(|fc| {
            let f_low = fc / half_ratio;
            let f_high = fc * half_ratio;
            let bin_start = ((f_low / bin_hz).floor() as usize).clamp(1, nyquist_bins - 1);
            let bin_end = ((f_high / bin_hz).ceil() as usize).clamp(bin_start, nyquist_bins - 1);

            let mut power_sum = 0.0_f32;
            let mut count = 0_usize;
            for b in bin_start..=bin_end {
                let norm = buffer[b].norm() / (n as f32 * 0.5);
                power_sum += norm * norm;
                count += 1;
            }

            let avg_power = (power_sum / (count.max(1) as f32)).max(1e-12);
            let mag_db = (10.0 * avg_power.log10()).clamp(-96.0, 0.0);
            RtaBand {
                freq_hz: (fc * 10.0).round() / 10.0,
                magnitude_db: (mag_db * 10.0).round() / 10.0,
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rta_detects_1khz_tone_peak() {
        let sr = 48_000_u32;
        let len = 2048_usize;
        let samples: Vec<f32> = (0..len)
            .map(|i| 0.5 * (2.0 * PI * 1000.0 * (i as f32) / (sr as f32)).sin())
            .collect();

        let bands = compute_rta_bands(&samples, sr, "1/3");
        let peak = bands
            .iter()
            .max_by(|a, b| a.magnitude_db.partial_cmp(&b.magnitude_db).unwrap())
            .expect("bands non-empty");

        assert!(
            (peak.freq_hz - 1000.0).abs() < 200.0,
            "expected peak near 1kHz, got {}",
            peak.freq_hz
        );
    }

    #[test]
    fn spl_weighting_curves_match_iec_anchors() {
        assert!((a_weight_db(1000.0) - 0.0).abs() < 0.2);
        assert!(a_weight_db(100.0) < -18.0);
        assert!((c_weight_db(1000.0) - 0.0).abs() < 0.2);
    }
}
