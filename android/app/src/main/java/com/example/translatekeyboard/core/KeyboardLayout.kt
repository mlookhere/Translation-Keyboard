package com.example.translatekeyboard.core

enum class KeyboardPage { LETTERS, NUMBERS, SYMBOLS }

data class KeySpec(val value: String, val alternates: List<String> = emptyList())

object KeyboardLayouts {
    private val genericAlternates = mapOf(
        "a" to listOf("á","à","â","ä","ã","å","æ"),
        "c" to listOf("ç"),
        "e" to listOf("é","è","ê","ë"),
        "i" to listOf("í","ì","î","ï"),
        "n" to listOf("ñ"),
        "o" to listOf("ó","ò","ô","ö","õ","ø","œ"),
        "s" to listOf("ß","ş"),
        "u" to listOf("ú","ù","û","ü"),
        "y" to listOf("ý","ÿ"),
        "g" to listOf("ğ")
    )

    private val localeAlternates = mapOf(
        "es" to mapOf("a" to listOf("á"), "e" to listOf("é"), "i" to listOf("í"), "o" to listOf("ó"), "u" to listOf("ú","ü"), "n" to listOf("ñ")),
        "pt" to mapOf("a" to listOf("á","à","â","ã"), "c" to listOf("ç"), "e" to listOf("é","ê"), "i" to listOf("í"), "o" to listOf("ó","ô","õ"), "u" to listOf("ú")),
        "fr" to mapOf("a" to listOf("à","â","ä","æ"), "c" to listOf("ç"), "e" to listOf("é","è","ê","ë"), "i" to listOf("î","ï"), "o" to listOf("ô","ö","œ"), "u" to listOf("ù","û","ü"), "y" to listOf("ÿ")),
        "de" to mapOf("a" to listOf("ä"), "o" to listOf("ö"), "u" to listOf("ü"), "s" to listOf("ß")),
        "it" to mapOf("a" to listOf("à"), "e" to listOf("è","é"), "i" to listOf("ì"), "o" to listOf("ò"), "u" to listOf("ù")),
        "tr" to mapOf("c" to listOf("ç"), "g" to listOf("ğ"), "i" to listOf("ı","İ"), "o" to listOf("ö"), "s" to listOf("ş"), "u" to listOf("ü")),
        "vi" to mapOf(
            "a" to listOf("á","à","ả","ã","ạ","ă","ắ","ằ","ẳ","ẵ","ặ","â","ấ","ầ","ẩ","ẫ","ậ"),
            "d" to listOf("đ"),
            "e" to listOf("é","è","ẻ","ẽ","ẹ","ê","ế","ề","ể","ễ","ệ"),
            "i" to listOf("í","ì","ỉ","ĩ","ị"),
            "o" to listOf("ó","ò","ỏ","õ","ọ","ô","ố","ồ","ổ","ỗ","ộ","ơ","ớ","ờ","ở","ỡ","ợ"),
            "u" to listOf("ú","ù","ủ","ũ","ụ","ư","ứ","ừ","ử","ữ","ự"),
            "y" to listOf("ý","ỳ","ỷ","ỹ","ỵ")
        )
    )

    fun rows(language: Language, page: KeyboardPage, shifted: Boolean): List<List<KeySpec>> {
        if (page == KeyboardPage.NUMBERS) return listOf(
            "1234567890".map { plain(it.toString()) },
            listOf("-","/",":",";","(",")","$","&","@","\"").map(::plain),
            listOf("#+=",".",",","?","!","'").map(::plain)
        )
        if (page == KeyboardPage.SYMBOLS) return listOf(
            listOf("[","]","{","}","#","%","^","*","+","=").map(::plain),
            listOf("_","\\","|","~","<",">","€","£","¥","•").map(::plain),
            listOf("123",".",",","?","!","'").map(::plain)
        )

        val raw = when (language.input) {
            InputKind.HANGUL -> if (shifted) listOf(
                listOf("ㅃ","ㅉ","ㄸ","ㄲ","ㅆ","ㅛ","ㅕ","ㅑ","ㅒ","ㅖ"),
                listOf("ㅁ","ㄴ","ㅇ","ㄹ","ㅎ","ㅗ","ㅓ","ㅏ","ㅣ"),
                listOf("ㅋ","ㅌ","ㅊ","ㅍ","ㅠ","ㅜ","ㅡ")
            ) else listOf(
                listOf("ㅂ","ㅈ","ㄷ","ㄱ","ㅅ","ㅛ","ㅕ","ㅑ","ㅐ","ㅔ"),
                listOf("ㅁ","ㄴ","ㅇ","ㄹ","ㅎ","ㅗ","ㅓ","ㅏ","ㅣ"),
                listOf("ㅋ","ㅌ","ㅊ","ㅍ","ㅠ","ㅜ","ㅡ")
            )
            InputKind.CYRILLIC -> listOf(
                "йцукенгшщзхъ".map { it.toString() },
                "фывапролджэ".map { it.toString() },
                "ячсмитьбю".map { it.toString() }
            )
            else -> latinRows(language.code)
        }

        return raw.map { row -> row.map { value ->
            val rendered = if (shifted && language.input in listOf(InputKind.LATIN, InputKind.CYRILLIC, InputKind.PINYIN)) shiftedValue(language.code, value) else value
            KeySpec(rendered, alternates(language.code, value).map { if (shifted) shiftedValue(language.code, it) else it })
        } }
    }

    private fun latinRows(code: String): List<List<String>> = when (code) {
        "fr" -> listOf("azertyuiop".letters(), "qsdfghjklm".letters(), "wxcvbn".letters())
        "de" -> listOf("qwertzuiopü".letters(), "asdfghjklöä".letters(), "yxcvbnmß".letters())
        "es" -> listOf("qwertyuiop".letters(), "asdfghjklñ".letters(), "zxcvbnm".letters())
        "tr" -> listOf("qwertyuıopğü".letters(), "asdfghjklşi".letters(), "zxcvbnmöç".letters())
        else -> listOf("qwertyuiop".letters(), "asdfghjkl".letters(), "zxcvbnm".letters())
    }

    private fun shiftedValue(code: String, value: String) = when {
        code == "tr" && value == "i" -> "İ"
        code == "tr" && value == "ı" -> "I"
        code == "de" && value == "ß" -> "ẞ"
        else -> value.uppercase()
    }

    private fun String.letters() = map { it.toString() }
    private fun plain(value: String) = KeySpec(value)
    private fun alternates(code: String, value: String) = localeAlternates[code]?.get(value.lowercase()) ?: genericAlternates[value.lowercase()].orEmpty()
}
