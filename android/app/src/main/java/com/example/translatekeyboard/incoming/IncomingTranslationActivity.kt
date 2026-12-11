package com.example.translatekeyboard.incoming

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.os.PersistableBundle
import android.content.Intent
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import com.example.translatekeyboard.BuildConfig
import com.example.translatekeyboard.core.Languages
import com.example.translatekeyboard.preferences.AppPreferences
import com.example.translatekeyboard.translation.HttpTranslationClient
import com.example.translatekeyboard.translation.TranslationFailure
import com.example.translatekeyboard.translation.TranslationRequest
import com.example.translatekeyboard.translation.TranslationResult
import com.example.translatekeyboard.translation.TranslationServiceException
import java.util.concurrent.Executors

class IncomingTranslationActivity : Activity() {
    private val executor = Executors.newSingleThreadExecutor()
    private lateinit var preferences: AppPreferences
    private lateinit var client: HttpTranslationClient
    private lateinit var status: TextView
    private lateinit var translation: TextView
    private lateinit var translateButton: Button
    private lateinit var replyButton: Button
    private lateinit var copyButton: Button
    private lateinit var replaceButton: Button
    private lateinit var progress: ProgressBar
    private var sourceText = ""
    private var nativeLanguageCode = "en"
    private var writableProcessText = false
    private var result: TranslationResult? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        preferences = AppPreferences(applicationContext)
        client = HttpTranslationClient(BuildConfig.TRANSLATION_BASE_URL, BuildConfig.TRANSLATION_CLIENT_TOKEN, preferences::cloudAccessToken, preferences::clearCloudAccess)
        sourceText = incomingText(intent)
        writableProcessText = intent.action == Intent.ACTION_PROCESS_TEXT &&
            !intent.getBooleanExtra(Intent.EXTRA_PROCESS_TEXT_READONLY, true)
        nativeLanguageCode = preferences.load().sourceCode
        if (sourceText.isBlank()) {
            finish()
            return
        }
        setContentView(buildView())
        if (preferences.hasCloudAccess(BuildConfig.DEBUG)) showReady() else showSubscriptionRequired()
    }

    override fun onDestroy() {
        client.cancel()
        executor.shutdownNow()
        super.onDestroy()
    }

    private fun buildView(): View {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(32, 32, 32, 24)
        }
        root.addView(TextView(this).apply {
            text = "Translate incoming text"
            textSize = 22f
        })
        root.addView(TextView(this).apply {
            text = sourceText
            textSize = 16f
            setPadding(0, 18, 0, 18)
        })
        progress = ProgressBar(this).apply { isIndeterminate = true; visibility = View.GONE }
        root.addView(progress, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
            gravity = Gravity.CENTER_HORIZONTAL
        })
        status = TextView(this).apply { textSize = 14f }
        translation = TextView(this).apply { textSize = 20f; setPadding(0, 16, 0, 12) }
        translateButton = Button(this).apply {
            text = "Translate"
            isAllCaps = false
            visibility = View.GONE
            setOnClickListener { translate() }
        }
        replyButton = Button(this).apply { visibility = View.GONE; isAllCaps = false }
        copyButton = Button(this).apply {
            text = "Copy translation"
            isAllCaps = false
            visibility = View.GONE
            setOnClickListener { copyTranslation() }
        }
        replaceButton = Button(this).apply {
            text = "Replace selected text"
            isAllCaps = false
            visibility = View.GONE
            setOnClickListener { replaceSelection() }
        }
        root.addView(status)
        root.addView(translateButton)
        root.addView(translation)
        root.addView(replyButton)
        root.addView(copyButton)
        root.addView(replaceButton)
        root.addView(Button(this).apply {
            text = "Done"
            isAllCaps = false
            setOnClickListener { finish() }
        })
        return ScrollView(this).apply { addView(root) }
    }

    private fun showReady() {
        progress.visibility = View.GONE
        status.text = "Ready to translate."
        translateButton.visibility = View.VISIBLE
        translateButton.isEnabled = true
    }

    private fun showSubscriptionRequired() {
        progress.visibility = View.GONE
        translateButton.visibility = View.GONE
        status.text = "Pro is required for cloud translation. Open Translate Keyboard to start a trial or subscribe."
        translation.text = ""
    }

    private fun translate() {
        translateButton.isEnabled = false
        progress.visibility = View.VISIBLE
        status.text = "Detecting language and translating…"
        executor.execute {
            try {
                val translated = client.translate(
                    TranslationRequest(
                        sourceText = sourceText,
                        sourceLanguage = "auto",
                        targetLanguage = nativeLanguageCode,
                        tone = "natural",
                        includeMeaningCheck = false,
                        liveMode = false
                    )
                )
                updateUi { showResult(translated) }
            } catch (error: Exception) {
                updateUi {
                    progress.visibility = View.GONE
                    status.text = when ((error as? TranslationServiceException)?.failure) {
                        TranslationFailure.SUBSCRIPTION_REQUIRED -> "Pro is required for cloud translation. Open Translate Keyboard to subscribe."
                        TranslationFailure.QUOTA_REACHED -> "Cloud translation quota reached. Try again later."
                        TranslationFailure.MISCONFIGURED -> "Cloud translation is not configured correctly."
                        else -> "Translation unavailable"
                    }
                    translateButton.isEnabled = true
                }
            }
        }
    }

    private fun showResult(value: TranslationResult) {
        result = value
        progress.visibility = View.GONE
        translateButton.visibility = View.GONE
        val detected = Languages.targetMatching(value.detectedSourceLanguage)
        status.text = buildString {
            append(detected?.name ?: "Language detected")
            value.confidence?.let { append(" · ${((it * 100).toInt())}%") }
            value.warning?.takeIf { it.isNotBlank() }?.let { append("\n⚠ $it") }
        }
        translation.text = value.translation
        copyButton.visibility = View.VISIBLE
        if (detected != null && detected.code != nativeLanguageCode) {
            replyButton.text = "Reply in ${detected.name}"
            replyButton.visibility = View.VISIBLE
            replyButton.setOnClickListener {
                if (preferences.saveReplyTargetSuggestion(detected.code)) {
                    finish()
                } else {
                    status.text = "Could not save the reply language"
                    replyButton.isEnabled = false
                }
            }
        }
        replaceButton.visibility = if (writableProcessText) View.VISIBLE else View.GONE
    }

    private fun updateUi(block: () -> Unit) {
        runOnUiThread { if (!isFinishing && !isDestroyed) block() }
    }

    private fun copyTranslation() {
        val translated = result?.translation ?: return
        val clip = ClipData.newPlainText("Translation", translated)
        clip.description.extras = PersistableBundle().apply {
            putBoolean("android.content.extra.IS_SENSITIVE", true)
        }
        getSystemService(ClipboardManager::class.java).setPrimaryClip(clip)
        copyButton.text = "Copied"
    }

    private fun replaceSelection() {
        val translated = result?.translation ?: return
        setResult(RESULT_OK, Intent().putExtra(Intent.EXTRA_PROCESS_TEXT, translated))
        finish()
    }

    private fun incomingText(intent: Intent): String = when (intent.action) {
        Intent.ACTION_PROCESS_TEXT -> intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)?.toString().orEmpty()
        Intent.ACTION_SEND -> intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString().orEmpty()
        else -> ""
    }
}
