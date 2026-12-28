//! Windows inbuilt `mpv` player host (`mpv.exe` + named-pipe JSON IPC).
//!
//! Uses the pinned bundled `mpv.exe` staged by `desktop-release.yml` (falling
//! back to system `mpv.exe` on `PATH`), hardware-accelerated via `d3d11va-copy`,
//! with zero HTML5/FFmpeg remux overhead. Exposes the exact same
//! `BuiltinMpvState` & command surface as Linux's `mpv_embed.rs` so the React
//! PC player UI works identically across both OSes.

#![cfg(target_os = "windows")]

use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::{Mutex, OnceLock};

use serde::{Deserialize, Serialize};
use tauri::Manager;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct MpvTrackItem {
    pub id: i64,
    pub kind: String,
    pub title: String,
    pub lang: String,
    pub selected: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct BuiltinMpvState {
    pub available: bool,
    pub active: bool,
    pub paused: bool,
    pub buffering: bool,
    pub eof: bool,
    pub position: f64,
    pub duration: f64,
    pub volume: f64,
    pub muted: bool,
    pub speed: f64,
    pub sub_visible: bool,
    pub current_aid: Option<i64>,
    pub current_sid: Option<i64>,
    pub audio_tracks: Vec<MpvTrackItem>,
    pub subtitle_tracks: Vec<MpvTrackItem>,
    pub error: Option<String>,
}

#[derive(Debug, Clone)]
pub struct MpvWinPlayRequest {
    pub url: String,
    pub title: Option<String>,
    pub start_position: Option<f64>,
    pub subtitles: Vec<String>,
    pub volume: Option<f64>,
    pub speed: Option<f64>,
}

struct WinSession {
    child: Child,
    pipe: String,
}

fn session() -> &'static Mutex<Option<WinSession>> {
    static CELL: OnceLock<Mutex<Option<WinSession>>> = OnceLock::new();
    CELL.get_or_init(|| Mutex::new(None))
}

fn find_mpv(app: Option<&tauri::AppHandle>) -> Option<PathBuf> {
    if let Some(app) = app {
        if let Some(p) = crate::mpv_ipc::bundled_mpv_path(app.path().resource_dir().ok()) {
            return Some(p);
        }
    }
    if let Ok(env_path) = std::env::var("MOVIEBOX_MPV_PATH") {
        let p = PathBuf::from(env_path);
        if p.exists() {
            return Some(p);
        }
    }
    Some(PathBuf::from("mpv.exe"))
}

pub fn is_available(app: &tauri::AppHandle) -> bool {
    if crate::mpv_ipc::bundled_mpv_path(app.path().resource_dir().ok()).is_some() {
        return true;
    }
    playora_core::player::detect()
        .iter()
        .any(|p| *p == playora_core::player::PlayerKind::Mpv)
}

pub fn play(app: &tauri::AppHandle, req: MpvWinPlayRequest) -> Result<(), String> {
    let _ = stop();
    let mpv = find_mpv(Some(app)).ok_or_else(|| "mpv.exe not found".to_string())?;
    static PIPE_SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1);
    let seq = PIPE_SEQ.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let pipe = format!(r"\\.\pipe\playora-mpv-{}-{seq}", std::process::id());

    let mut cmd = Command::new(&mpv);
    cmd.arg("--no-terminal")
        .arg("--force-window=yes")
        .arg("--keep-open=yes")
        .arg("--hwdec=d3d11va-copy")
        .arg("--vo=gpu")
        .arg("--osc=yes")
        .arg(format!("--input-ipc-server={pipe}"));

    if let Some(title) = req.title.as_deref() {
        cmd.arg(format!("--force-media-title={title}"));
    }
    if let Some(pos) = req.start_position {
        if pos > 1.0 {
            cmd.arg(format!("--start={pos:.1}"));
        }
    }
    if let Some(vol) = req.volume {
        cmd.arg(format!("--volume={}", vol.clamp(0.0, 150.0)));
    }
    if let Some(spd) = req.speed {
        cmd.arg(format!("--speed={}", spd.clamp(0.25, 4.0)));
    }
    for sub in &req.subtitles {
        cmd.arg(format!("--sub-file={sub}"));
    }
    cmd.arg(&req.url)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    let child = cmd
        .spawn()
        .map_err(|e| format!("Failed to launch Windows mpv host: {e}"))?;

    if let Ok(mut guard) = session().lock() {
        *guard = Some(WinSession { child, pipe });
    }
    Ok(())
}

pub fn stop() -> Result<(), String> {
    let prev = session().lock().ok().and_then(|mut g| g.take());
    if let Some(mut s) = prev {
        let _ = send_ipc(&s.pipe, serde_json::json!({ "command": ["quit"] }));
        let _ = s.child.kill();
        let _ = s.child.wait();
    }
    Ok(())
}

fn send_ipc(pipe: &str, payload: serde_json::Value) -> Result<serde_json::Value, String> {
    let mut file = std::fs::OpenOptions::new()
        .read(true)
        .write(true)
        .open(pipe)
        .map_err(|e| format!("pipe open failed: {e}"))?;
    let mut req = payload;
    let req_id = 1u64;
    if let Some(obj) = req.as_object_mut() {
        obj.entry("request_id").or_insert_with(|| serde_json::json!(req_id));
    }
    let line = format!("{req}\n");
    file.write_all(line.as_bytes())
        .map_err(|e| format!("pipe write failed: {e}"))?;
    file.flush().ok();

    let mut reader = BufReader::new(file);
    let mut buf = String::new();
    for _ in 0..32 {
        buf.clear();
        if reader.read_line(&mut buf).unwrap_or(0) == 0 {
            break;
        }
        if let Ok(val) = serde_json::from_str::<serde_json::Value>(&buf) {
            if val.get("event").is_some() {
                continue;
            }
            if val.get("error").is_some()
                && val.get("request_id").and_then(|v| v.as_u64()).unwrap_or(req_id) == req_id
            {
                return Ok(val);
            }
        }
    }
    Ok(serde_json::json!({ "error": "no response" }))
}

fn active_pipe() -> Option<String> {
    let mut guard = session().lock().ok()?;
    let s = guard.as_mut()?;
    if let Ok(Some(_)) = s.child.try_wait() {
        *guard = None;
        return None;
    }
    Some(s.pipe.clone())
}

fn get_prop(pipe: &str, name: &str) -> Option<serde_json::Value> {
    let resp = send_ipc(pipe, serde_json::json!({ "command": ["get_property", name] })).ok()?;
    if resp.get("error").and_then(|e| e.as_str()) == Some("success") {
        resp.get("data").cloned()
    } else {
        None
    }
}

pub fn command(action: &str, value: Option<serde_json::Value>) -> Result<(), String> {
    let pipe = active_pipe().ok_or_else(|| "Windows mpv is not running".to_string())?;
    let cmd = match action {
        "toggle_pause" => serde_json::json!({ "command": ["cycle", "pause"] }),
        "set_pause" => {
            let p = value.as_ref().and_then(|v| v.as_bool()).unwrap_or(true);
            serde_json::json!({ "command": ["set_property", "pause", p] })
        }
        "seek" => {
            let secs = value.as_ref().and_then(|v| v.as_f64()).unwrap_or(0.0).max(0.0);
            serde_json::json!({ "command": ["seek", secs, "absolute"] })
        }
        "seek_relative" => {
            let secs = value.as_ref().and_then(|v| v.as_f64()).unwrap_or(0.0);
            serde_json::json!({ "command": ["seek", secs, "relative"] })
        }
        "set_volume" => {
            let vol = value.as_ref().and_then(|v| v.as_f64()).unwrap_or(100.0).clamp(0.0, 200.0);
            serde_json::json!({ "command": ["set_property", "volume", vol] })
        }
        "set_mute" => {
            let m = value.as_ref().and_then(|v| v.as_bool()).unwrap_or(false);
            serde_json::json!({ "command": ["set_property", "mute", m] })
        }
        "set_speed" => {
            let spd = value.as_ref().and_then(|v| v.as_f64()).unwrap_or(1.0).clamp(0.25, 4.0);
            serde_json::json!({ "command": ["set_property", "speed", spd] })
        }
        "set_audio" => {
            let id = value.as_ref().and_then(|v| v.as_i64()).unwrap_or(1);
            serde_json::json!({ "command": ["set_property", "aid", id] })
        }
        "set_subtitle" => {
            if let Some(id) = value.as_ref().and_then(|v| v.as_i64()).filter(|&n| n > 0) {
                let _ = send_ipc(&pipe, serde_json::json!({ "command": ["set_property", "sub-visibility", true] }));
                serde_json::json!({ "command": ["set_property", "sid", id] })
            } else {
                serde_json::json!({ "command": ["set_property", "sid", "no"] })
            }
        }
        "set_sub_visible" => {
            let vis = value.as_ref().and_then(|v| v.as_bool()).unwrap_or(true);
            serde_json::json!({ "command": ["set_property", "sub-visibility", vis] })
        }
        "add_subtitle" => {
            let url = value
                .as_ref()
                .and_then(|v| v.as_str())
                .ok_or_else(|| "missing subtitle url".to_string())?;
            serde_json::json!({ "command": ["sub-add", url, "select"] })
        }
        "load_url" => {
            let url = value
                .as_ref()
                .and_then(|v| v.as_str())
                .ok_or_else(|| "missing stream url".to_string())?;
            serde_json::json!({ "command": ["loadfile", url, "replace"] })
        }
        "set_aspect" => {
            let mode = value.as_ref().and_then(|v| v.as_str()).unwrap_or("contain");
            match mode {
                "cover" => {
                    let _ = send_ipc(&pipe, serde_json::json!({ "command": ["set_property", "keepaspect", true] }));
                    serde_json::json!({ "command": ["set_property", "panscan", 1.0] })
                }
                "fill" => {
                    let _ = send_ipc(&pipe, serde_json::json!({ "command": ["set_property", "panscan", 0.0] }));
                    serde_json::json!({ "command": ["set_property", "keepaspect", false] })
                }
                _ => {
                    let _ = send_ipc(&pipe, serde_json::json!({ "command": ["set_property", "panscan", 0.0] }));
                    serde_json::json!({ "command": ["set_property", "keepaspect", true] })
                }
            }
        }
        "set_color" => {
            if let Some(obj) = value.as_ref().and_then(|v| v.as_object()) {
                let map_pct = |key: &str| -> Option<i64> {
                    obj.get(key)
                        .and_then(|v| v.as_f64())
                        .map(|n| (n - 100.0).round().clamp(-100.0, 100.0) as i64)
                };
                if let Some(b) = map_pct("brightness") {
                    let _ = send_ipc(&pipe, serde_json::json!({ "command": ["set_property", "brightness", b] }));
                }
                if let Some(c) = map_pct("contrast") {
                    let _ = send_ipc(&pipe, serde_json::json!({ "command": ["set_property", "contrast", c] }));
                }
                if let Some(s) = map_pct("saturation") {
                    let _ = send_ipc(&pipe, serde_json::json!({ "command": ["set_property", "saturation", s] }));
                }
            }
            return Ok(());
        }
        _ => return Err(format!("Unsupported mpv_win action: {action}")),
    };
    send_ipc(&pipe, cmd).map(|_| ())
}

pub fn get_state() -> BuiltinMpvState {
    let Some(pipe) = active_pipe() else {
        let available = playora_core::player::detect()
            .iter()
            .any(|p| *p == playora_core::player::PlayerKind::Mpv);
        return BuiltinMpvState {
            available,
            active: false,
            speed: 1.0,
            volume: 100.0,
            sub_visible: true,
            ..Default::default()
        };
    };

    let mut audio_tracks = Vec::new();
    let mut subtitle_tracks = Vec::new();
    if let Some(serde_json::Value::Array(list)) = get_prop(&pipe, "track-list") {
        for item in list {
            let kind = item.get("type").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let id = item.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
            let title = item.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let lang = item.get("lang").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let selected = item.get("selected").and_then(|v| v.as_bool()).unwrap_or(false);
            let track = MpvTrackItem { id, kind: kind.clone(), title, lang, selected };
            if kind == "audio" {
                audio_tracks.push(track);
            } else if kind == "sub" {
                subtitle_tracks.push(track);
            }
        }
    }

    BuiltinMpvState {
        available: true,
        active: true,
        paused: get_prop(&pipe, "pause").and_then(|v| v.as_bool()).unwrap_or(false),
        buffering: get_prop(&pipe, "paused-for-cache").and_then(|v| v.as_bool()).unwrap_or(false),
        eof: get_prop(&pipe, "eof-reached").and_then(|v| v.as_bool()).unwrap_or(false),
        position: get_prop(&pipe, "time-pos").and_then(|v| v.as_f64()).unwrap_or(0.0),
        duration: get_prop(&pipe, "duration").and_then(|v| v.as_f64()).unwrap_or(0.0),
        volume: get_prop(&pipe, "volume").and_then(|v| v.as_f64()).unwrap_or(100.0),
        muted: get_prop(&pipe, "mute").and_then(|v| v.as_bool()).unwrap_or(false),
        speed: get_prop(&pipe, "speed").and_then(|v| v.as_f64()).unwrap_or(1.0),
        sub_visible: get_prop(&pipe, "sub-visibility").and_then(|v| v.as_bool()).unwrap_or(true),
        current_aid: get_prop(&pipe, "aid").and_then(|v| v.as_i64()),
        current_sid: get_prop(&pipe, "sid").and_then(|v| v.as_i64()),
        audio_tracks,
        subtitle_tracks,
        error: None,
    }
}
