package app.manimize.speech

import android.content.Context
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import java.util.Locale

/**
 * Android TextToSpeech wrapper. One utterance at a time: speak()
 * resolves its Invoke from the utterance-progress callback
 * ("finished"), stop() resolves it "cancelled", engine errors reject
 * with a category string. Android TTS has no pause API — the JS
 * player stops + restarts the block instead (honest status).
 */
class TtsEngine(private val context: Context) {
    private var tts: TextToSpeech? = null
    private var ready = false
    private var initFailed = false
    private var pending: Invoke? = null
    private val queued = mutableListOf<() -> Unit>()

    fun ensureInit() {
        if (tts != null) return
        tts = TextToSpeech(context.applicationContext) { status ->
            if (status == TextToSpeech.SUCCESS) {
                ready = true
                tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(utteranceId: String?) {}
                    override fun onDone(utteranceId: String?) = settle("finished")
                    @Deprecated("deprecated in API 21")
                    override fun onError(utteranceId: String?) = fail("text-to-speech error")
                    override fun onError(utteranceId: String?, errorCode: Int) =
                        fail("text-to-speech error (code $errorCode)")
                })
                val actions = queued.toList()
                queued.clear()
                actions.forEach { it() }
            } else {
                initFailed = true
                queued.clear()
            }
        }
    }

    val available: Boolean
        get() = ready && !initFailed

    val detail: String?
        get() = when {
            initFailed -> "Android text-to-speech engine failed to initialize."
            !ready -> "Android text-to-speech engine is still initializing."
            else -> null
        }

    private fun settle(outcome: String) {
        val invoke = pending ?: return
        pending = null
        val result = JSObject()
        result.put("outcome", outcome)
        invoke.resolve(result)
    }

    private fun fail(message: String) {
        val invoke = pending ?: return
        pending = null
        invoke.reject(message)
    }

    fun voices(invoke: Invoke) {
        ensureInit()
        val engine = tts
        if (engine == null || !ready) {
            val result = JSObject()
            result.put("voices", emptyList<JSObject>())
            invoke.resolve(result)
            return
        }
        val defaultVoice = engine.defaultVoice
        val voices = engine.voices.orEmpty().map { voice ->
            val entry = JSObject()
            entry.put("name", voice.name)
            entry.put("lang", voice.locale.toLanguageTag())
            entry.put("isDefault", voice.name == defaultVoice?.name)
            entry
        }
        val result = JSObject()
        result.put("voices", voices)
        invoke.resolve(result)
    }

    fun speak(invoke: Invoke, text: String, language: String, voiceName: String?, rate: Double, pitch: Double) {
        ensureInit()
        if (initFailed) {
            invoke.reject("Android text-to-speech engine failed to initialize.")
            return
        }
        val action = { speakNow(invoke, text, language, voiceName, rate, pitch) }
        if (ready) action() else queued.add(action)
    }

    private fun speakNow(invoke: Invoke, text: String, language: String, voiceName: String?, rate: Double, pitch: Double) {
        val engine = tts
        if (engine == null) {
            invoke.reject("Android text-to-speech engine unavailable.")
            return
        }
        settle("cancelled")
        val locale = Locale.forLanguageTag(language)
        val languageResult = engine.setLanguage(locale)
        if (languageResult == TextToSpeech.LANG_MISSING_DATA ||
            languageResult == TextToSpeech.LANG_NOT_SUPPORTED
        ) {
            invoke.reject("No $language voice data installed on this device.")
            return
        }
        if (voiceName != null) {
            engine.voices?.firstOrNull { it.name == voiceName }?.let { engine.voice = it }
        }
        engine.setSpeechRate(rate.toFloat())
        engine.setPitch(pitch.toFloat())
        pending = invoke
        val result = engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, UTTERANCE_ID)
        if (result == TextToSpeech.ERROR) {
            pending = null
            invoke.reject("Android text-to-speech refused the utterance.")
        }
    }

    fun stop() {
        tts?.stop()
        settle("cancelled")
    }

    companion object {
        private const val UTTERANCE_ID = "manimize-narration"
    }
}
