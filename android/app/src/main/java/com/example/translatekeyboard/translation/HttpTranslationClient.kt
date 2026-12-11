package com.example.translatekeyboard.translation

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.atomic.AtomicReference

class HttpTranslationClient(
    private val baseUrl: String,
    private val clientToken: String = "",
    private val accessTokenProvider: () -> String? = { null },
    private val onAccessRejected: () -> Unit = {}
) : TranslationClient {
    private val activeConnection = AtomicReference<HttpURLConnection?>()

    override fun cancel() {
        activeConnection.getAndSet(null)?.disconnect()
    }

    override fun translate(request: TranslationRequest): TranslationResult {
        val connection = (URL(baseUrl.trimEnd('/') + "/v1/translate").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 5_000
            readTimeout = 9_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Accept", "application/json")
            if (clientToken.isNotBlank()) setRequestProperty("X-Client-Token", clientToken)
            accessTokenProvider()?.takeIf { it.isNotBlank() }?.let { setRequestProperty("Authorization", "Bearer $it") }
        }
        activeConnection.set(connection)

        return try {
            val body = JSONObject()
                .put("sourceText", request.sourceText)
                .put("sourceLanguage", request.sourceLanguage)
                .put("targetLanguage", request.targetLanguage)
                .put("tone", request.tone)
                .put("includeMeaningCheck", request.includeMeaningCheck)
                .put("liveMode", request.liveMode)
            request.context?.let { body.put("context", JSONObject().put("previousSource", it.previousSource).put("previousTranslation", it.previousTranslation)) }
            connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val status = connection.responseCode
            if (status == 401) throw TranslationServiceException(TranslationFailure.MISCONFIGURED)
            if (status == 402) {
                onAccessRejected()
                throw TranslationServiceException(TranslationFailure.SUBSCRIPTION_REQUIRED)
            }
            if (status == 429) {
                val payload = connection.errorStream?.bufferedReader()?.use { it.readText() }.orEmpty()
                val code = runCatching { JSONObject(payload).optJSONObject("error")?.optString("code") }.getOrNull()
                throw TranslationServiceException(if (code == "quota_reached") TranslationFailure.QUOTA_REACHED else TranslationFailure.UNAVAILABLE)
            }
            if (status !in 200..299) throw TranslationServiceException(TranslationFailure.UNAVAILABLE)
            val json = JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
            TranslationResult(
                translation = json.getString("translation"),
                stableSourceText = json.optString("stableSourceText"),
                stableTranslation = json.optString("stableTranslation"),
                detectedSourceLanguage = json.optString("detectedSourceLanguage", "und"),
                meaningCheck = json.optString("meaningCheck").takeIf { it.isNotBlank() },
                confidence = if (json.has("confidence") && !json.isNull("confidence")) json.getDouble("confidence") else null,
                warning = json.optString("warning").takeIf { it.isNotBlank() }
            )
        } finally {
            activeConnection.compareAndSet(connection, null)
            connection.disconnect()
        }
    }
}
