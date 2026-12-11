package com.example.translatekeyboard.core

interface PinyinCandidateProvider {
    fun candidates(pinyin: String): List<String>
}

class PinyinLexicon(lines: List<String>) : PinyinCandidateProvider {
    private val entries: Map<String, List<String>> = lines.asSequence()
        .map(String::trim)
        .filter { it.isNotEmpty() && !it.startsWith("#") && it.contains('\t') }
        .mapNotNull { line ->
            val parts = line.split('\t', limit = 2)
            val key = normalize(parts[0])
            val values = parts.getOrNull(1)?.split(' ')?.filter { it.isNotBlank() }.orEmpty()
            if (key.isBlank() || values.isEmpty()) null else key to values
        }
        .toMap()

    override fun candidates(pinyin: String): List<String> {
        val key = normalize(pinyin)
        if (key.isEmpty()) return emptyList()
        val exact = entries[key].orEmpty()
        if (exact.isNotEmpty()) return exact.take(8)
        val segmented = segment(key)
        return if (segmented.isEmpty()) emptyList() else listOf(segmented)
    }

    private fun segment(input: String): String {
        data class Path(val index: Int, val text: String, val score: Int)
        var beam = listOf(Path(0, "", 0))
        while (beam.isNotEmpty()) {
            val finished = beam.filter { it.index == input.length }.maxByOrNull { it.score }
            if (finished != null) return finished.text
            val next = mutableListOf<Path>()
            for (path in beam) {
                val maxEnd = minOf(input.length, path.index + 12)
                for (end in (path.index + 1)..maxEnd) {
                    val token = input.substring(path.index, end)
                    val candidate = entries[token]?.firstOrNull() ?: continue
                    next += Path(end, path.text + candidate, path.score + token.length * token.length)
                }
            }
            beam = next.sortedByDescending { it.score }.take(12)
        }
        return ""
    }

    private fun normalize(value: String) = value.lowercase().replace(" ", "").replace("'", "")
}
