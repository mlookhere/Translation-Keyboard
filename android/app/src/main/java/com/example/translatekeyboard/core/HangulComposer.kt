package com.example.translatekeyboard.core

class HangulComposer {
    companion object {
        private val initials = listOf("ㄱ","ㄲ","ㄴ","ㄷ","ㄸ","ㄹ","ㅁ","ㅂ","ㅃ","ㅅ","ㅆ","ㅇ","ㅈ","ㅉ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ")
        private val vowels = listOf("ㅏ","ㅐ","ㅑ","ㅒ","ㅓ","ㅔ","ㅕ","ㅖ","ㅗ","ㅘ","ㅙ","ㅚ","ㅛ","ㅜ","ㅝ","ㅞ","ㅟ","ㅠ","ㅡ","ㅢ","ㅣ")
        private val finals = listOf("","ㄱ","ㄲ","ㄳ","ㄴ","ㄵ","ㄶ","ㄷ","ㄹ","ㄺ","ㄻ","ㄼ","ㄽ","ㄾ","ㄿ","ㅀ","ㅁ","ㅂ","ㅄ","ㅅ","ㅆ","ㅇ","ㅈ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ")
        private val doubleInitial = mapOf("ㄱㄱ" to "ㄲ", "ㄷㄷ" to "ㄸ", "ㅂㅂ" to "ㅃ", "ㅅㅅ" to "ㅆ", "ㅈㅈ" to "ㅉ")
        private val splitInitial = mapOf("ㄲ" to "ㄱ", "ㄸ" to "ㄷ", "ㅃ" to "ㅂ", "ㅆ" to "ㅅ", "ㅉ" to "ㅈ")
        private val compoundVowel = mapOf("ㅗㅏ" to "ㅘ", "ㅗㅐ" to "ㅙ", "ㅗㅣ" to "ㅚ", "ㅜㅓ" to "ㅝ", "ㅜㅔ" to "ㅞ", "ㅜㅣ" to "ㅟ", "ㅡㅣ" to "ㅢ")
        private val splitVowel = mapOf("ㅘ" to "ㅗ", "ㅙ" to "ㅗ", "ㅚ" to "ㅗ", "ㅝ" to "ㅜ", "ㅞ" to "ㅜ", "ㅟ" to "ㅜ", "ㅢ" to "ㅡ")
        private val compoundFinal = mapOf("ㄱㅅ" to "ㄳ", "ㄴㅈ" to "ㄵ", "ㄴㅎ" to "ㄶ", "ㄹㄱ" to "ㄺ", "ㄹㅁ" to "ㄻ", "ㄹㅂ" to "ㄼ", "ㄹㅅ" to "ㄽ", "ㄹㅌ" to "ㄾ", "ㄹㅍ" to "ㄿ", "ㄹㅎ" to "ㅀ", "ㅂㅅ" to "ㅄ")
        private val splitFinal = mapOf(
            "ㄳ" to ("ㄱ" to "ㅅ"), "ㄵ" to ("ㄴ" to "ㅈ"), "ㄶ" to ("ㄴ" to "ㅎ"), "ㄺ" to ("ㄹ" to "ㄱ"), "ㄻ" to ("ㄹ" to "ㅁ"),
            "ㄼ" to ("ㄹ" to "ㅂ"), "ㄽ" to ("ㄹ" to "ㅅ"), "ㄾ" to ("ㄹ" to "ㅌ"), "ㄿ" to ("ㄹ" to "ㅍ"), "ㅀ" to ("ㄹ" to "ㅎ"), "ㅄ" to ("ㅂ" to "ㅅ")
        )
    }

    private var committed = ""
    private var initial: String? = null
    private var vowel: String? = null
    private var final: String? = null

    val text: String get() = committed + renderCurrent()

    fun reset() {
        committed = ""
        initial = null
        vowel = null
        final = null
    }

    fun appendLiteral(value: String) {
        commitCurrent()
        committed += value
    }

    fun input(jamo: String) {
        if (jamo in vowels) inputVowel(jamo) else inputConsonant(jamo)
    }

    fun backspace() {
        final?.let {
            final = splitFinal[it]?.first
            return
        }
        vowel?.let {
            vowel = splitVowel[it]
            return
        }
        initial?.let {
            initial = splitInitial[it]
            return
        }
        if (committed.isNotEmpty()) committed = committed.dropLast(1)
    }

    private fun inputConsonant(consonant: String) {
        if (initial == null) {
            initial = consonant
            return
        }
        if (vowel == null) {
            val combined = doubleInitial[initial + consonant]
            if (combined != null) initial = combined else {
                commitCurrent()
                initial = consonant
            }
            return
        }
        if (final != null) {
            val combined = compoundFinal[final + consonant]
            if (combined != null) final = combined else {
                commitCurrent()
                initial = consonant
            }
            return
        }
        if (consonant in finals) final = consonant else {
            commitCurrent()
            initial = consonant
        }
    }

    private fun inputVowel(newVowel: String) {
        if (initial == null) {
            commitCurrent()
            committed += newVowel
            return
        }
        val currentVowel = vowel
        if (currentVowel == null) {
            vowel = newVowel
            return
        }
        val currentFinal = final
        if (currentFinal == null) {
            val combined = compoundVowel[currentVowel + newVowel]
            if (combined != null) vowel = combined else {
                commitCurrent()
                committed += newVowel
            }
            return
        }
        val split = splitFinal[currentFinal]
        if (split != null) {
            final = split.first
            commitCurrent()
            initial = split.second
            vowel = newVowel
        } else {
            final = null
            commitCurrent()
            initial = currentFinal
            vowel = newVowel
        }
    }

    private fun renderCurrent(): String {
        val lValue = initial ?: return ""
        val vValue = vowel ?: return lValue
        val l = initials.indexOf(lValue)
        val v = vowels.indexOf(vValue)
        if (l < 0 || v < 0) return lValue + vValue + (final ?: "")
        val t = finals.indexOf(final ?: "").coerceAtLeast(0)
        return ((0xAC00 + ((l * 21) + v) * 28 + t).toChar()).toString()
    }

    private fun commitCurrent() {
        committed += renderCurrent()
        initial = null
        vowel = null
        final = null
    }
}
