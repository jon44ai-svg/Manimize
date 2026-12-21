//! Android native speech plugin (wave 4): Kotlin `TextToSpeech` +
//! `SpeechRecognizer` behind `run_mobile_plugin`, mediated by the
//! app's `speech_*` Rust commands so the webview never invokes plugin
//! commands directly. On non-Android targets every call returns an
//! honest "unavailable" error and the frontend falls back to the Web
//! Speech API. See docs/NARRATION-SPEECH.md for the IPC contract and
//! what remains unverified without a device build.

use serde::{Deserialize, Serialize};
use tauri::{
    plugin::{Builder, TauriPlugin},
    Manager, Runtime,
};

#[cfg(target_os = "android")]
use tauri::plugin::PluginHandle;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeakPayload {
    pub text: String,
    pub language: String,
    pub voice_name: Option<String>,
    pub rate: f64,
    pub pitch: f64,
}

#[derive(Debug, Deserialize)]
pub struct SpeakResponse {
    pub outcome: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Capabilities {
    pub tts_available: bool,
    pub recognition_available: bool,
    pub detail: Option<String>,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Voice {
    pub name: String,
    pub lang: String,
    pub is_default: bool,
}

#[derive(Debug, Deserialize)]
pub struct VoicesResponse {
    pub voices: Vec<Voice>,
}

#[derive(Debug, Clone, Serialize)]
pub struct RecognitionStartPayload {
    pub language: String,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecognitionPoll {
    pub state: String,
    pub interim: String,
    #[serde(rename = "final")]
    pub final_text: String,
    pub error_code: Option<String>,
    pub message: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct EmptyResponse {}

/// Managed plugin state. On Android it holds the Kotlin plugin
/// handle; elsewhere it is an inert marker so commands can report
/// unavailable instead of failing to resolve state.
pub struct Speech<R: Runtime> {
    #[cfg(target_os = "android")]
    handle: PluginHandle<R>,
    #[cfg(not(target_os = "android"))]
    _marker: std::marker::PhantomData<R>,
}

impl<R: Runtime> Clone for Speech<R> {
    fn clone(&self) -> Self {
        Self {
            #[cfg(target_os = "android")]
            handle: self.handle.clone(),
            #[cfg(not(target_os = "android"))]
            _marker: std::marker::PhantomData,
        }
    }
}

const UNAVAILABLE: &str = "native speech is only available in the Android app";

impl<R: Runtime> Speech<R> {
    fn call<T: serde::de::DeserializeOwned>(
        &self,
        _method: &str,
        _payload: impl Serialize,
    ) -> Result<T, String> {
        #[cfg(target_os = "android")]
        {
            self.handle
                .run_mobile_plugin(_method, _payload)
                .map_err(|error| error.to_string())
        }
        #[cfg(not(target_os = "android"))]
        {
            Err(UNAVAILABLE.to_string())
        }
    }

    pub fn capabilities(&self) -> Result<Capabilities, String> {
        self.call("capabilities", serde_json::json!({}))
    }

    pub fn voices(&self) -> Result<Vec<Voice>, String> {
        Ok(self.call::<VoicesResponse>("ttsVoices", serde_json::json!({}))?.voices)
    }

    /// Blocking until the utterance finishes; callers run this on a
    /// blocking thread (see `tts_speak` in the app crate).
    pub fn speak_blocking(&self, payload: SpeakPayload) -> Result<String, String> {
        Ok(self.call::<SpeakResponse>("ttsSpeak", payload)?.outcome)
    }

    pub fn stop(&self) -> Result<(), String> {
        self.call::<EmptyResponse>("ttsStop", serde_json::json!({}))?;
        Ok(())
    }

    pub fn recognition_start(&self, language: String) -> Result<(), String> {
        self.call::<EmptyResponse>(
            "recognitionStart",
            RecognitionStartPayload { language },
        )?;
        Ok(())
    }

    pub fn recognition_poll(&self) -> Result<RecognitionPoll, String> {
        self.call("recognitionPoll", serde_json::json!({}))
    }

    pub fn recognition_stop(&self) -> Result<(), String> {
        self.call::<EmptyResponse>("recognitionStop", serde_json::json!({}))?;
        Ok(())
    }
}

/// Extension trait so app commands reach the managed state typed.
pub trait SpeechExt<R: Runtime> {
    fn speech(&self) -> Speech<R>;
}

impl<R: Runtime, T: Manager<R>> SpeechExt<R> for T {
    fn speech(&self) -> Speech<R> {
        self.state::<Speech<R>>().inner().clone()
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("speech")
        .setup(|app, _api| {
            #[cfg(target_os = "android")]
            {
                let handle =
                    _api.register_android_plugin("app.manimize.speech", "SpeechPlugin")?;
                app.manage(Speech { handle });
            }
            #[cfg(not(target_os = "android"))]
            {
                app.manage(Speech::<R> {
                    _marker: std::marker::PhantomData,
                });
            }
            Ok(())
        })
        .build()
}
