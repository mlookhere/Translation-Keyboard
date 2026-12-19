package com.example.translatekeyboard.ime

import android.os.Handler
import android.os.Looper
import com.example.translatekeyboard.core.*
import com.example.translatekeyboard.translation.*
import com.example.translatekeyboard.preferences.AppPreferences
import java.util.concurrent.Executor
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit

class KeyboardState internal constructor(
    private val translationClient: TranslationClient,
    private val pinyinProvider: PinyinCandidateProvider,
    private val preferences: AppPreferences,
    private val scheduler: ScheduledExecutorService,
    private val main: Executor,
    private val onChanged: () -> Unit
) {
    constructor(
        translationClient: TranslationClient,
        pinyinProvider: PinyinCandidateProvider,
        preferences: AppPreferences,
        onChanged: () -> Unit
    ) : this(translationClient, pinyinProvider, preferences,
        Executors.newSingleThreadScheduledExecutor(),
        Handler(Looper.getMainLooper()).let { handler -> Executor { handler.post(it) } },
        onChanged
    )

    private val saved = preferences.load()
    var sourceLanguage = Languages.input.firstOrNull { it.code == saved.sourceCode } ?: Languages.inputByCode("en"); private set
    var targetLanguage = Languages.targets.firstOrNull { it.code == saved.targetCode } ?: Languages.targetByCode("ko"); private set
    var sourceText = ""; private set
    var translation = ""; private set
    var stableSourceText = ""; private set
    var stableTranslation = ""; private set
    var detectedSourceLanguage = ""; private set
    var meaningCheck = ""; private set
    var warning = ""; private set
    var confidence: Double? = null; private set
    var pinyin = ""; private set
    var pinyinCandidates: List<String> = emptyList(); private set
    var tone = saved.tone.takeIf { it in setOf("natural", "casual", "formal") } ?: "natural"; private set
    var mode = saved.mode; private set
    var isTranslating = false; private set
    val canCommit get() = !isTranslating && pinyin.isEmpty() && translation.isNotEmpty() && translatedSourceText == sourceText
    var recentTargets: List<Language>; private set

    private val hangul = HangulComposer()
    private var pending: ScheduledFuture<*>? = null
    private var requestGeneration = 0L
    private var translatedSourceText = ""
    private var previousSource = ""
    private var previousTranslation = ""
    private var contextPair = ""
    private var translationEnabled = true

    init {
        if (targetLanguage.code == sourceLanguage.code) targetLanguage = Languages.targets.first { it.code != sourceLanguage.code }
        val defaults = listOf("ko", "zh-Hans", "es", "fr").map(Languages::targetByCode)
        recentTargets = (saved.recentTargetCodes.mapNotNull { code -> Languages.targets.firstOrNull { it.code == code } } + defaults).distinctBy { it.code }.take(4)
    }


    fun syncSourcePreference(): Boolean {
        if (sourceText.isNotEmpty() || pinyin.isNotEmpty()) return false
        val language = Languages.input.firstOrNull { it.code == preferences.load().sourceCode } ?: return false
        if (language.code == sourceLanguage.code) return false
        selectSource(language)
        return true
    }

    fun applySuggestedReplyTarget(): Boolean {
        if (sourceText.isNotBlank() || pinyin.isNotBlank()) return false
        val code = preferences.consumeReplyTargetSuggestion() ?: return false
        val language = Languages.targetMatching(code)
        if (language == null || language.code == sourceLanguage.code) return false
        selectTarget(language)
        return true
    }

    fun setTranslationEnabled(enabled: Boolean) {
        if (translationEnabled == enabled) return
        translationEnabled = enabled
        if (!enabled) {
            cancelTranslation()
            clearTranslationResult()
        } else {
            scheduleTranslation()
        }
        onChanged()
    }

    fun setMode(newMode: TranslationMode) {
        if (mode == newMode) return
        mode = newMode
        invalidateStability()
        persistPreferences()
        scheduleTranslation()
        onChanged()
    }

    fun selectSource(language: Language) {
        if (language.code == sourceLanguage.code) return
        sourceLanguage = language
        if (targetLanguage.code == language.code) targetLanguage = Languages.targets.first { it.code != language.code }
        clearContext()
        resetComposition()
        persistPreferences()
        onChanged()
    }

    fun selectTarget(language: Language) {
        if (language.code == sourceLanguage.code || language.code == targetLanguage.code) return
        if (language.code != targetLanguage.code) clearContext()
        targetLanguage = language
        recentTargets = (listOf(language) + recentTargets).distinctBy { it.code }.take(4)
        invalidateStability()
        persistPreferences()
        scheduleTranslation()
        onChanged()
    }

    fun cycleTone() {
        tone = when (tone) { "natural" -> "casual"; "casual" -> "formal"; else -> "natural" }
        invalidateStability()
        persistPreferences()
        scheduleTranslation()
        onChanged()
    }

    fun type(value: String) {
        val previousText = sourceText
        when (sourceLanguage.input) {
            InputKind.HANGUL -> {
                if (value in setOf(" ", "\n", ".", ",", "?", "!")) hangul.appendLiteral(value) else hangul.input(value)
                sourceText = hangul.text
            }
            InputKind.PINYIN -> typePinyin(value)
            else -> sourceText += value
        }
        if (sourceText != previousText) {
            invalidateStability()
            scheduleTranslation()
        }
        onChanged()
    }

    private fun typePinyin(value: String) {
        if (value == "'" && pinyin.isNotEmpty()) {
            pinyin += value
            pinyinCandidates = pinyinProvider.candidates(pinyin)
            return
        }
        if (value.length == 1 && value[0].isLetter()) {
            pinyin += value.lowercase()
            pinyinCandidates = pinyinProvider.candidates(pinyin)
            return
        }
        if (pinyin.isNotEmpty()) {
            sourceText += pinyinCandidates.firstOrNull() ?: pinyin
            pinyin = ""
            pinyinCandidates = emptyList()
            if (value == " ") return
        }
        sourceText += when (value) { "." -> "。"; "," -> "，"; "?" -> "？"; "!" -> "！"; else -> value }
    }

    fun chooseCandidate(candidate: String) {
        sourceText += candidate
        pinyin = ""
        pinyinCandidates = emptyList()
        invalidateStability()
        scheduleTranslation()
        onChanged()
    }

    fun backspace() {
        val previousText = sourceText
        when {
            sourceLanguage.input == InputKind.HANGUL -> { hangul.backspace(); sourceText = hangul.text }
            sourceLanguage.input == InputKind.PINYIN && pinyin.isNotEmpty() -> {
                pinyin = pinyin.dropLast(1); pinyinCandidates = pinyinProvider.candidates(pinyin)
            }
            sourceText.isNotEmpty() -> sourceText = sourceText.dropLast(1)
        }
        if (sourceText != previousText) {
            invalidateStability()
            scheduleTranslation()
        }
        onChanged()
    }

    val originalTextForInsertion: String
        get() = sourceText + if (pinyin.isEmpty()) "" else (pinyinCandidates.firstOrNull() ?: pinyin)

    fun clearAfterOriginalInsert() {
        clearContext()
        resetComposition()
        onChanged()
    }

    fun clearAfterInsert() {
        if (sourceText.isNotBlank() && translation.isNotBlank()) {
            previousSource = sourceText
            previousTranslation = translation
            contextPair = "${sourceLanguage.code}>${targetLanguage.code}"
        }
        resetComposition()
        onChanged()
    }

    fun resetForNewDocument() {
        clearContext()
        resetComposition()
        onChanged()
    }

    fun close() {
        cancelTranslation()
        scheduler.shutdownNow()
    }

    private fun persistPreferences() {
        preferences.saveKeyboard(sourceLanguage.code, targetLanguage.code, tone, mode, recentTargets.map { it.code })
    }

    private fun clearContext() { previousSource = ""; previousTranslation = ""; contextPair = "" }

    private fun invalidateStability() {
        stableSourceText = ""
        stableTranslation = ""
    }

    private fun resetComposition() {
        cancelTranslation()
        sourceText = ""
        clearTranslationResult()
        pinyin = ""
        pinyinCandidates = emptyList()
        hangul.reset()
    }

    private fun cancelTranslation() {
        requestGeneration++
        pending?.cancel(true)
        pending = null
        translationClient.cancel()
    }

    private fun clearTranslationResult() {
        translation = ""
        stableSourceText = ""
        stableTranslation = ""
        detectedSourceLanguage = ""
        translatedSourceText = ""
        meaningCheck = ""
        warning = ""
        confidence = null
        isTranslating = false
    }

    private fun scheduleTranslation() {
        cancelTranslation()
        if (!translationEnabled) {
            clearTranslationResult()
            return
        }
        val text = sourceText
        if (text.isBlank()) {
            clearTranslationResult()
            return
        }
        stableSourceText = ""
        stableTranslation = ""
        val pair = "${sourceLanguage.code}>${targetLanguage.code}"
        val request = TranslationRequest(
            sourceText = text,
            sourceLanguage = sourceLanguage.code,
            targetLanguage = targetLanguage.code,
            tone = tone,
            includeMeaningCheck = text.length >= 4,
            liveMode = mode == TranslationMode.LIVE,
            context = if (contextPair == pair && previousSource.isNotBlank()) TranslationContext(previousSource, previousTranslation) else null
        )
        val generation = requestGeneration
        isTranslating = true
        pending = scheduler.schedule(Runnable {
            val outcome = runCatching { translationClient.translate(request) }
            val result = outcome.getOrNull()
            val failure = (outcome.exceptionOrNull() as? TranslationServiceException)?.failure
            main.execute {
                if (generation == requestGeneration && translationEnabled && sourceText == request.sourceText && sourceLanguage.code == request.sourceLanguage && targetLanguage.code == request.targetLanguage && tone == request.tone && (mode == TranslationMode.LIVE) == request.liveMode) {
                    isTranslating = false
                    translation = result?.translation.orEmpty()
                    translatedSourceText = if (result == null) "" else request.sourceText
                    stableSourceText = result?.stableSourceText.orEmpty()
                    stableTranslation = result?.stableTranslation.orEmpty()
                    detectedSourceLanguage = result?.detectedSourceLanguage.orEmpty()
                    meaningCheck = result?.meaningCheck.orEmpty()
                    warning = result?.warning ?: when (failure) {
                        TranslationFailure.SUBSCRIPTION_REQUIRED -> "Pro required for cloud translation · open the app to subscribe"
                        TranslationFailure.QUOTA_REACHED -> "Cloud translation quota reached · try again later"
                        TranslationFailure.MISCONFIGURED -> "Cloud translation is not configured correctly"
                        else -> if (result == null) "Translation unavailable" else ""
                    }
                    confidence = result?.confidence
                    onChanged()
                }
            }
        }, 260, TimeUnit.MILLISECONDS)
    }
}
