package com.example.translatekeyboard.translation

enum class TranslationMode { LIVE, REVIEW }

enum class TranslationFailure { SUBSCRIPTION_REQUIRED, QUOTA_REACHED, UNAVAILABLE, MISCONFIGURED }
class TranslationServiceException(val failure: TranslationFailure) : RuntimeException()

data class TranslationContext(val previousSource: String, val previousTranslation: String)

data class TranslationRequest(
    val sourceText: String,
    val sourceLanguage: String,
    val targetLanguage: String,
    val tone: String = "natural",
    val includeMeaningCheck: Boolean = true,
    val liveMode: Boolean = false,
    val context: TranslationContext? = null
)

data class TranslationResult(
    val translation: String,
    val stableSourceText: String = "",
    val stableTranslation: String = "",
    val detectedSourceLanguage: String = "und",
    val meaningCheck: String?,
    val confidence: Double?,
    val warning: String? = null
)

fun interface TranslationClient {
    fun translate(request: TranslationRequest): TranslationResult
    fun cancel() {}
}
