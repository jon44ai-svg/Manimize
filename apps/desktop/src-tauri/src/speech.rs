//! `speech_*` commands (wave 4): the webview-facing side of Android
//! native narration/dictation. Inputs are validated here (the webview
//! is not trusted); the Kotlin plugin does the actual TTS/STT work.
//! On desktop these return honest unavailable errors and the frontend
//! falls back to the Web Speech API. Error strings are categories
//! only — dictated/spoken text is never logged or echoed in errors.

use serde::Serialize;
use tauri_plugin_speech::{RecognitionPoll, SpeakPayload, SpeechExt, Voice};

use crate::config::{
    MAX_SPEAK_CHARS, MAX_SPEECH_PITCH, MAX_SPEECH_RATE, MIN_SPEECH_PITCH, MIN_SPEECH_RATE,
    SPEECH_LANGUAGES,
};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeechCapabilities {
    tts_available: bool,
    recognition_available: bool,
    detail: Option<String>,
}

fn check_language(language: &str) -> Result<(), String> {
    if SPEECH_LANGUAGES.contains(&language) {
        Ok(())
    } else {
        Err(format!("unsupported speech language: {language}"))
    }
}

#[tauri::command]
pub fn speech_capabilities(app: tauri::AppHandle) -> SpeechCapabilities {
    match app.speech().capabilities() {
        Ok(caps) => SpeechCapabilities {
            tts_available: caps.tts_available,
            recognition_available: caps.recognition_available,
            detail: caps.detail,
        },
        Err(detail) => SpeechCapabilities {
            tts_available: false,
            recognition_available: false,
            detail: Some(detail),
        },
    }
}

#[tauri::command]
pub fn speech_tts_voices(app: tauri::AppHandle) -> Result<Vec<Voice>, String> {
    app.speech().voices()
}

/// Speak one block; resolves "finished" | "cancelled" when the
/// utterance ends. Runs on a blocking thread: the Kotlin side
/// resolves only from the utterance-progress callback.
#[tauri::command]
pub async fn speech_tts_speak(
    app: tauri::AppHandle,
    text: String,
    language: String,
    voice_name: Option<String>,
    rate: f64,
    pitch: f64,
) -> Result<String, String> {
    check_language(&language)?;
    if text.chars().count() > MAX_SPEAK_CHARS {
        return Err(format!("speak text over the {MAX_SPEAK_CHARS}-char cap"));
    }
    if !rate.is_finite() || !pitch.is_finite() {
        return Err("rate/pitch must be finite".to_string());
    }
    let payload = SpeakPayload {
        text,
        language,
        voice_name,
        rate: rate.clamp(MIN_SPEECH_RATE, MAX_SPEECH_RATE),
        pitch: pitch.clamp(MIN_SPEECH_PITCH, MAX_SPEECH_PITCH),
    };
    let speech = app.speech();
    tauri::async_runtime::spawn_blocking(move || speech.speak_blocking(payload))
        .await
        .map_err(|_| "speech task failed".to_string())?
}

#[tauri::command]
pub fn speech_tts_stop(app: tauri::AppHandle) -> Result<(), String> {
    app.speech().stop()
}

#[tauri::command]
pub fn speech_recognition_start(app: tauri::AppHandle, language: String) -> Result<(), String> {
    check_language(&language)?;
    app.speech().recognition_start(language)
}

#[tauri::command]
pub fn speech_recognition_poll(app: tauri::AppHandle) -> Result<RecognitionPoll, String> {
    app.speech().recognition_poll()
}

#[tauri::command]
pub fn speech_recognition_stop(app: tauri::AppHandle) -> Result<(), String> {
    app.speech().recognition_stop()
}
