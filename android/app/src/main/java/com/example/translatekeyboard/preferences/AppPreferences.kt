package com.example.translatekeyboard.preferences

import android.content.Context
import android.content.SharedPreferences
import com.example.translatekeyboard.translation.TranslationMode

data class AppPreferenceSnapshot(
    val sourceCode: String,
    val targetCode: String,
    val tone: String,
    val mode: TranslationMode,
    val recentTargetCodes: List<String>
)

class AppPreferences internal constructor(private val values: SharedPreferences) {
    constructor(context: Context) : this(context.getSharedPreferences("keyboard_preferences", Context.MODE_PRIVATE))

    fun load() = AppPreferenceSnapshot(
        sourceCode = values.getString("sourceLanguage", "en") ?: "en",
        targetCode = values.getString("targetLanguage", "ko") ?: "ko",
        tone = values.getString("translationTone", "natural") ?: "natural",
        mode = runCatching { TranslationMode.valueOf(values.getString("translationMode", "LIVE") ?: "LIVE") }.getOrDefault(TranslationMode.LIVE),
        recentTargetCodes = values.getString("recentTargets", "").orEmpty().split(',').filter { it.isNotBlank() }
    )

    fun saveNativeLanguageCode(code: String) {
        values.edit().putString("sourceLanguage", code).apply()
    }

    fun saveKeyboard(sourceCode: String, targetCode: String, tone: String, mode: TranslationMode, recentTargetCodes: List<String>) {
        values.edit()
            .putString("sourceLanguage", sourceCode)
            .putString("targetLanguage", targetCode)
            .putString("translationTone", tone)
            .putString("translationMode", mode.name)
            .putString("recentTargets", recentTargetCodes.joinToString(","))
            .apply()
    }

    fun saveCloudAccess(accessToken: String, expiresAtMillis: Long): Boolean =
        values.edit()
            .putString("cloudAccessToken", accessToken)
            .putLong("cloudAccessExpiresAt", expiresAtMillis)
            .commit()

    fun clearCloudAccess() {
        values.edit().remove("cloudAccessToken").remove("cloudAccessExpiresAt").apply()
    }

    fun hasCloudAccess(developmentBypass: Boolean, now: Long = System.currentTimeMillis()): Boolean =
        developmentBypass || (values.getLong("cloudAccessExpiresAt", 0L) > now && !values.getString("cloudAccessToken", "").isNullOrBlank())

    fun cloudAccessToken(now: Long = System.currentTimeMillis()): String? =
        values.getString("cloudAccessToken", null)?.takeIf { values.getLong("cloudAccessExpiresAt", 0L) > now }


    fun consumeReplyTargetSuggestion(): String? {
        val code = values.getString("suggestedReplyTarget", null)?.takeIf { it.isNotBlank() } ?: return null
        return code.takeIf { values.edit().remove("suggestedReplyTarget").commit() }
    }

    fun saveReplyTargetSuggestion(code: String): Boolean = values.edit().putString("suggestedReplyTarget", code).commit()
}
