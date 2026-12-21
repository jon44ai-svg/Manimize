package app.manimize.speech

import android.Manifest
import android.app.Activity
import android.content.pm.PackageManager
import android.webkit.WebView
import androidx.core.content.ContextCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.Permission
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

@InvokeArg
class SpeakArgs {
    lateinit var text: String
    lateinit var language: String
    var voiceName: String? = null
    var rate: Double = 1.0
    var pitch: Double = 1.0
}

@InvokeArg
class RecognitionStartArgs {
    lateinit var language: String
}

/**
 * Tauri Android plugin for narration TTS + dictation STT (wave 4).
 * Called only from Rust (`run_mobile_plugin`) via the app's speech_*
 * commands; the webview never invokes these directly. RECORD_AUDIO is
 * declared in this library's AndroidManifest (merged into the app)
 * and requested at runtime before recognition starts.
 */
@TauriPlugin(
    permissions = [
        Permission(strings = [Manifest.permission.RECORD_AUDIO], alias = "microphone")
    ]
)
class SpeechPlugin(private val activity: Activity) : Plugin(activity) {
    private val tts = TtsEngine(activity)
    private val recognition = RecognitionEngine(activity)
    private var pendingRecognitionLanguage: String? = null

    override fun load(webView: WebView) {
        super.load(webView)
        // Warm up TTS so capabilities() can answer honestly by the
        // time the narration panel probes.
        tts.ensureInit()
    }

    @Command
    fun capabilities(invoke: Invoke) {
        val result = JSObject()
        result.put("ttsAvailable", tts.available)
        result.put("recognitionAvailable", recognition.available)
        val detail = tts.detail
            ?: if (!recognition.available) {
                "No speech recognition service is available on this device."
            } else {
                null
            }
        detail?.let { result.put("detail", it) }
        invoke.resolve(result)
    }

    @Command
    fun ttsVoices(invoke: Invoke) {
        tts.voices(invoke)
    }

    @Command
    fun ttsSpeak(invoke: Invoke) {
        val args = invoke.parseArgs(SpeakArgs::class.java)
        tts.speak(invoke, args.text, args.language, args.voiceName, args.rate, args.pitch)
    }

    @Command
    fun ttsStop(invoke: Invoke) {
        tts.stop()
        invoke.resolve(JSObject())
    }

    @Command
    fun recognitionStart(invoke: Invoke) {
        val args = invoke.parseArgs(RecognitionStartArgs::class.java)
        if (!recognition.available) {
            invoke.reject("No speech recognition service is available on this device.")
            return
        }
        val granted = ContextCompat.checkSelfPermission(
            activity,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        if (granted) {
            startRecognition(invoke, args.language)
        } else {
            pendingRecognitionLanguage = args.language
            requestPermissionForAlias("microphone", invoke, "microphonePermissionCallback")
        }
    }

    @Suppress("unused")
    fun microphonePermissionCallback(invoke: Invoke) {
        val language = pendingRecognitionLanguage
        pendingRecognitionLanguage = null
        val granted = ContextCompat.checkSelfPermission(
            activity,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        if (granted && language != null) {
            startRecognition(invoke, language)
        } else {
            invoke.reject("permission-denied: microphone permission was denied.")
        }
    }

    private fun startRecognition(invoke: Invoke, language: String) {
        // SpeechRecognizer must be created/used on the main thread.
        activity.runOnUiThread {
            try {
                recognition.start(language)
                invoke.resolve(JSObject())
            } catch (error: Exception) {
                invoke.reject("Dictation failed to start: ${error.message}")
            }
        }
    }

    @Command
    fun recognitionPoll(invoke: Invoke) {
        invoke.resolve(recognition.poll())
    }

    @Command
    fun recognitionStop(invoke: Invoke) {
        activity.runOnUiThread { recognition.stop() }
        invoke.resolve(JSObject())
    }
}
