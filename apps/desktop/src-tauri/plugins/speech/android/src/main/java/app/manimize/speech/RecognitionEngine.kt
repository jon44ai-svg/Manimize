package app.manimize.speech

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import app.tauri.plugin.JSObject

/**
 * Android SpeechRecognizer wrapper with pollable state: the JS side
 * polls recognitionPoll (the Tauri bridge here has no event channel)
 * for interim/final transcript. Final segments accumulate; interim is
 * the current hypothesis. Errors map to the web adapter's codes.
 */
class RecognitionEngine(private val context: Context) {
    private var recognizer: SpeechRecognizer? = null
    @Volatile private var state = "ended"
    @Volatile private var interim = ""
    @Volatile private var finalText = ""
    @Volatile private var errorCode: String? = null
    @Volatile private var message: String? = null

    val available: Boolean
        get() = SpeechRecognizer.isRecognitionAvailable(context)

    fun start(language: String) {
        stopInternal()
        state = "listening"
        interim = ""
        finalText = ""
        errorCode = null
        message = null
        val instance = SpeechRecognizer.createSpeechRecognizer(context.applicationContext)
        recognizer = instance
        instance.setRecognitionListener(listener)
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        }
        instance.startListening(intent)
    }

    fun poll(): JSObject {
        val result = JSObject()
        result.put("state", state)
        result.put("interim", interim)
        result.put("final", finalText)
        errorCode?.let { result.put("errorCode", it) }
        message?.let { result.put("message", it) }
        return result
    }

    fun stop() {
        stopInternal()
        if (state == "listening") state = "ended"
        interim = ""
    }

    private fun stopInternal() {
        recognizer?.stopListening()
        recognizer?.destroy()
        recognizer = null
    }

    private fun resultsText(bundle: Bundle?): String =
        bundle?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: ""

    private val listener = object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) {}
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(rmsdB: Float) {}
        override fun onBufferReceived(buffer: ByteArray?) {}
        override fun onEndOfSpeech() {}
        override fun onPartialResults(partialResults: Bundle?) {
            interim = resultsText(partialResults)
        }
        override fun onResults(results: Bundle?) {
            val segment = resultsText(results).trim()
            if (segment.isNotEmpty()) {
                finalText = if (finalText.isEmpty()) segment else "$finalText $segment"
            }
            interim = ""
            state = "ended"
        }
        override fun onError(error: Int) {
            val (code, text) = when (error) {
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ->
                    "not-allowed" to "Microphone permission was denied."
                SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT ->
                    "network" to "Dictation needs a network connection."
                SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT ->
                    "no-speech" to "No speech was heard."
                SpeechRecognizer.ERROR_RECOGNIZER_BUSY ->
                    "aborted" to "Dictation is busy; try again."
                else -> "unknown" to "Dictation error (code $error)."
            }
            errorCode = code
            message = text
            interim = ""
            state = "error"
        }
        override fun onEvent(eventType: Int, params: Bundle?) {}
    }
}
