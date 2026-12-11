package com.example.translatekeyboard.core

enum class LiveInsertionOperation { NONE, APPEND, REPLACE }

data class LiveInsertionPlan(
    val operation: LiveInsertionOperation,
    val oldText: String = "",
    val newText: String = "",
    val committedSourceText: String = "",
    val committedTranslation: String = ""
)

class LiveInsertionTracker {
    var committedSourceText: String = ""; private set
    var committedTranslation: String = ""; private set
    val hasCommittedText get() = committedTranslation.isNotEmpty()

    fun sourceStillValid(sourceText: String) = committedSourceText.isEmpty() || sourceText.startsWith(committedSourceText)

    fun plan(sourceText: String, translation: String, stableSourceText: String, stableTranslation: String): LiveInsertionPlan {
        if (stableSourceText.isEmpty() || stableTranslation.isEmpty() || !sourceText.startsWith(stableSourceText) || !translation.startsWith(stableTranslation)) return LiveInsertionPlan(LiveInsertionOperation.NONE)
        return replacementPlan(stableSourceText, stableTranslation)
    }

    fun finalPlan(sourceText: String, translation: String): LiveInsertionPlan {
        if (translation.isEmpty()) return LiveInsertionPlan(LiveInsertionOperation.NONE)
        return replacementPlan(sourceText, translation)
    }

    fun accept(plan: LiveInsertionPlan) {
        if (plan.operation == LiveInsertionOperation.NONE) return
        committedSourceText = plan.committedSourceText
        committedTranslation = plan.committedTranslation
    }

    fun reset() {
        committedSourceText = ""
        committedTranslation = ""
    }

    private fun replacementPlan(sourceText: String, translation: String): LiveInsertionPlan {
        if (sourceText == committedSourceText && translation == committedTranslation) return LiveInsertionPlan(LiveInsertionOperation.NONE)
        if (sourceText.startsWith(committedSourceText) && translation.startsWith(committedTranslation)) {
            val delta = translation.removePrefix(committedTranslation)
            if (delta.isEmpty()) return LiveInsertionPlan(LiveInsertionOperation.NONE)
            return LiveInsertionPlan(
                LiveInsertionOperation.APPEND,
                committedTranslation,
                delta,
                sourceText,
                translation
            )
        }
        return LiveInsertionPlan(
            LiveInsertionOperation.REPLACE,
            committedTranslation,
            translation,
            sourceText,
            translation
        )
    }
}
