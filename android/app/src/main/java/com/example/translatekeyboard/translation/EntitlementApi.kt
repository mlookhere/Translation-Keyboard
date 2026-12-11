package com.example.translatekeyboard.translation

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant

data class EntitlementAccess(val accessToken: String, val expiresAtMillis: Long)

class EntitlementApi(private val baseUrl: String, private val clientToken: String = "") {
    fun verifyGooglePlay(packageName: String, productId: String, purchaseToken: String): EntitlementAccess {
        val connection = (URL(baseUrl.trimEnd('/') + "/v1/entitlement/verify").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 5_000
            readTimeout = 12_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Accept", "application/json")
            if (clientToken.isNotBlank()) setRequestProperty("X-Client-Token", clientToken)
        }
        return try {
            val body = JSONObject()
                .put("platform", "android")
                .put("packageName", packageName)
                .put("productId", productId)
                .put("purchaseToken", purchaseToken)
            connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            if (connection.responseCode !in 200..299) error("Entitlement verification failed")
            val json = JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
            EntitlementAccess(
                accessToken = json.getString("accessToken"),
                expiresAtMillis = Instant.parse(json.getString("expiresAt")).toEpochMilli()
            )
        } finally {
            connection.disconnect()
        }
    }
}
