package com.example.translatekeyboard.core

enum class InputKind { LATIN, CYRILLIC, HANGUL, PINYIN }

data class Language(val code: String, val name: String, val short: String, val input: InputKind? = null)

object Languages {
    val input = listOf(
        Language("en", "English", "EN", InputKind.LATIN),
        Language("es", "Spanish", "ES", InputKind.LATIN),
        Language("pt", "Portuguese", "PT", InputKind.LATIN),
        Language("fr", "French", "FR", InputKind.LATIN),
        Language("de", "German", "DE", InputKind.LATIN),
        Language("it", "Italian", "IT", InputKind.LATIN),
        Language("id", "Indonesian", "ID", InputKind.LATIN),
        Language("tr", "Turkish", "TR", InputKind.LATIN),
        Language("vi", "Vietnamese", "VI", InputKind.LATIN),
        Language("ru", "Russian", "RU", InputKind.CYRILLIC),
        Language("ko", "Korean", "KO", InputKind.HANGUL),
        Language("zh-Hans", "Chinese (Simplified)", "中", InputKind.PINYIN)
    )

    val targets = input + listOf(
        Language("ja", "Japanese", "JA"),
        Language("ar", "Arabic", "AR"),
        Language("hi", "Hindi", "HI"),
        Language("bn", "Bengali", "BN"),
        Language("ur", "Urdu", "UR"),
        Language("fa", "Persian", "FA"),
        Language("th", "Thai", "TH"),
        Language("fil", "Filipino", "FIL"),
        Language("ms", "Malay", "MS"),
        Language("nl", "Dutch", "NL"),
        Language("pl", "Polish", "PL"),
        Language("uk", "Ukrainian", "UK"),
        Language("he", "Hebrew", "HE"),
        Language("sw", "Swahili", "SW"),
        Language("ro", "Romanian", "RO"),
        Language("el", "Greek", "EL"),
        Language("cs", "Czech", "CS"),
        Language("sv", "Swedish", "SV"),
        Language("no", "Norwegian", "NO"),
        Language("da", "Danish", "DA"),
        Language("fi", "Finnish", "FI")
    )

    fun inputByCode(code: String) = input.first { it.code == code }
    fun targetByCode(code: String) = targets.first { it.code == code }

    fun targetMatching(code: String): Language? {
        val normalized = code.trim().replace('_', '-')
        targets.firstOrNull { it.code.equals(normalized, ignoreCase = true) }?.let { return it }
        val base = normalized.substringBefore('-').lowercase()
        if (base == "zh") {
            val lower = normalized.lowercase()
            if (lower.contains("hant") || lower.startsWith("zh-tw") || lower.startsWith("zh-hk") || lower.startsWith("zh-mo")) return null
            return targets.firstOrNull { it.code == "zh-Hans" }
        }
        val targetBase = mapOf("tl" to "fil", "nb" to "no", "nn" to "no", "iw" to "he", "in" to "id")[base] ?: base
        return targets.firstOrNull { it.code.substringBefore('-').equals(targetBase, ignoreCase = true) }
    }
}
