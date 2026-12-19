package com.example.translatekeyboard.ime

import android.view.inputmethod.InputConnection
import com.example.translatekeyboard.core.LiveInsertionOperation
import com.example.translatekeyboard.core.LiveInsertionPlan

class LiveInputConnectionHost {
    fun apply(plan: LiveInsertionPlan, connection: InputConnection?, hasSelection: Boolean): Boolean {
        if (plan.operation == LiveInsertionOperation.NONE) return true
        if (connection == null || hasSelection || hasHostSelection(connection) || connection.getTextBeforeCursor(1, 0) == null) return false

        return when (plan.operation) {
            LiveInsertionOperation.NONE -> true
            LiveInsertionOperation.APPEND -> {
                if (!matchesTail(plan.oldText, connection)) false
                else connection.commitText(plan.newText, 1)
            }
            LiveInsertionOperation.REPLACE -> replace(plan.oldText, plan.newText, connection)
        }
    }

    fun insertOriginal(text: String, replacing: String, connection: InputConnection?, hasSelection: Boolean): Boolean {
        if (text.isEmpty() || connection == null) return false
        if (replacing.isEmpty()) return connection.commitText(text, 1)
        if (hasSelection || hasHostSelection(connection)) return false
        return replace(replacing, text, connection)
    }

    fun remove(text: String, connection: InputConnection?, hasSelection: Boolean): Boolean {
        if (text.isEmpty()) return true
        if (connection == null || hasSelection || hasHostSelection(connection) || connection.getTextBeforeCursor(1, 0) == null) return false
        return replace(text, "", connection)
    }

    fun stillMatches(text: String, connection: InputConnection?, hasSelection: Boolean): Boolean {
        if (text.isEmpty()) return true
        if (connection == null || hasSelection || hasHostSelection(connection)) return false
        return matchesTail(text, connection)
    }

    private fun hasHostSelection(connection: InputConnection): Boolean =
        connection.getSelectedText(0)?.isNotEmpty() == true

    private fun matchesTail(text: String, connection: InputConnection): Boolean {
        if (text.isEmpty()) return true
        return connection.getTextBeforeCursor(text.length, 0)?.toString()?.endsWith(text) == true
    }

    private fun replace(oldText: String, newText: String, connection: InputConnection): Boolean {
        if (oldText.isNotEmpty()) {
            val before = connection.getTextBeforeCursor(oldText.length, 0)?.toString() ?: return false
            if (!before.endsWith(oldText)) return false
        }

        connection.beginBatchEdit()
        return try {
            if (oldText.isNotEmpty() && !connection.deleteSurroundingText(oldText.length, 0)) return false
            if (newText.isNotEmpty() && !connection.commitText(newText, 1)) {
                if (oldText.isNotEmpty()) connection.commitText(oldText, 1)
                return false
            }
            true
        } finally {
            connection.endBatchEdit()
        }
    }
}
