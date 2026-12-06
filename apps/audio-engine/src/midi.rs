use midir::{MidiInput, MidiOutput};
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MidiPortInfo {
    pub id: String,
    pub name: String,
    pub direction: String,
}

pub fn list_midi_ports() -> Vec<MidiPortInfo> {
    let mut ports = Vec::new();

    if let Ok(midi_in) = MidiInput::new("all-access-probe-in") {
        for (idx, p) in midi_in.ports().iter().enumerate() {
            let name = midi_in
                .port_name(p)
                .unwrap_or_else(|_| format!("MIDI In {}", idx + 1));
            ports.push(MidiPortInfo {
                id: format!("midi-in:{idx}"),
                name,
                direction: "in".to_string(),
            });
        }
    }

    if let Ok(midi_out) = MidiOutput::new("all-access-probe-out") {
        for (idx, p) in midi_out.ports().iter().enumerate() {
            let name = midi_out
                .port_name(p)
                .unwrap_or_else(|_| format!("MIDI Out {}", idx + 1));
            ports.push(MidiPortInfo {
                id: format!("midi-out:{idx}"),
                name,
                direction: "out".to_string(),
            });
        }
    }

    ports
}

pub fn send_midi_bytes(port_name_match: &str, bytes: &[u8]) -> Result<String, String> {
    let midi_out = MidiOutput::new("all-access-tx").map_err(|e| e.to_string())?;
    let ports = midi_out.ports();
    if ports.is_empty() {
        return Err("No hardware MIDI output ports available".to_string());
    }

    let target = ports
        .iter()
        .find(|p| {
            midi_out
                .port_name(p)
                .map(|n| n.to_lowercase().contains(&port_name_match.to_lowercase()))
                .unwrap_or(false)
        })
        .unwrap_or(&ports[0]);

    let chosen_name = midi_out
        .port_name(target)
        .unwrap_or_else(|_| "MIDI Out".to_string());

    let mut conn = midi_out.connect(target, "all-access-out").map_err(|e| e.to_string())?;
    conn.send(bytes).map_err(|e| e.to_string())?;
    Ok(chosen_name)
}
