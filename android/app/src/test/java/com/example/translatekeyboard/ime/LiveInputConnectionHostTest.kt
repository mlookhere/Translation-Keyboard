package com.example.translatekeyboard.ime

import android.view.inputmethod.InputConnection
import com.example.translatekeyboard.core.LiveInsertionOperation
import com.example.translatekeyboard.core.LiveInsertionPlan
import java.lang.reflect.Proxy
import org.junit.Assert.*
import org.junit.Test

class LiveInputConnectionHostTest {
    private val host = LiveInputConnectionHost()
    private val append = LiveInsertionPlan(LiveInsertionOperation.APPEND, "old", " new")
    private val replace = LiveInsertionPlan(LiveInsertionOperation.REPLACE, "old", "new")

    @Test fun appendsOnlyAfterMatchingTail() {
        val editor = Editor("prefix old")
        assertTrue(host.apply(append, editor.connection, false))
        assertEquals("prefix old new", editor.text)
        assertEquals(1, editor.commits)
    }

    @Test fun rejectsChangedHostTextWithoutMutation() {
        val editor = Editor("prefix edited")
        assertFalse(host.apply(append, editor.connection, false))
        assertFalse(host.apply(replace, editor.connection, false))
        assertFalse(host.remove("old", editor.connection, false))
        assertFalse(host.stillMatches("old", editor.connection, false))
        assertEquals("prefix edited", editor.text)
        assertEquals(0, editor.commits + editor.deletions)
    }

    @Test fun rejectsHostOrTrackedSelection() {
        val editor = Editor("prefix old")
        assertFalse(host.apply(replace, editor.connection, true))
        editor.selection = "old"
        assertFalse(host.apply(append, editor.connection, false))
        assertFalse(host.remove("old", editor.connection, false))
        assertFalse(host.stillMatches("old", editor.connection, false))
        assertEquals(0, editor.commits + editor.deletions)
    }

    @Test fun rejectsUnavailableCursorAndConnection() {
        val editor = Editor("prefix old").apply { readable = false }
        assertFalse(host.apply(append, editor.connection, false))
        assertFalse(host.remove("old", editor.connection, false))
        assertFalse(host.apply(replace, null, false))
        assertEquals(0, editor.commits + editor.deletions)
    }

    @Test fun replacesAndRemovesOnlyOwnedTail() {
        val editor = Editor("prefix old")
        assertTrue(host.apply(replace, editor.connection, false))
        assertEquals("prefix new", editor.text)
        assertTrue(host.stillMatches("new", editor.connection, false))
        assertTrue(host.remove("new", editor.connection, false))
        assertEquals("prefix ", editor.text)
        assertEquals(2, editor.begins)
        assertEquals(editor.begins, editor.ends)
    }

    @Test fun failedDeletionDoesNotInsertReplacement() {
        val editor = Editor("prefix old").apply { allowDelete = false }
        assertFalse(host.apply(replace, editor.connection, false))
        assertEquals("prefix old", editor.text)
        assertEquals(0, editor.commits)
        assertEquals(1, editor.begins)
        assertEquals(editor.begins, editor.ends)
    }

    @Test fun failedCommitAttemptsToRestoreOriginalTail() {
        val editor = Editor("prefix old").apply { failNextCommit = true }
        assertFalse(host.apply(replace, editor.connection, false))
        assertEquals("prefix old", editor.text)
        assertEquals(2, editor.commits)
        assertEquals(1, editor.deletions)
        assertEquals(editor.begins, editor.ends)
    }

    @Test fun noOperationNeedsNoConnection() {
        assertTrue(host.apply(LiveInsertionPlan(LiveInsertionOperation.NONE), null, true))
        assertTrue(host.remove("", null, true))
    }

    @Test fun originalInsertionDoesNotRequireReadableContext() {
        val editor = Editor("prefix ").apply { readable = false }
        assertTrue(host.insertOriginal("你好 한", "", editor.connection, false))
        assertEquals("prefix 你好 한", editor.text)
        assertEquals(0, editor.deletions)
    }

    @Test fun originalInsertionReportsRejectedCommitOrMissingConnection() {
        val editor = Editor("prefix ").apply { failNextCommit = true }
        assertFalse(host.insertOriginal("hello", "", editor.connection, false))
        assertFalse(host.insertOriginal("hello", "", null, false))
        assertFalse(host.insertOriginal("", "", editor.connection, false))
        assertEquals("prefix ", editor.text)
        assertEquals(1, editor.commits)
    }

    @Test fun originalReplacesOnlyMatchingLiveTail() {
        val editor = Editor("prefix old")
        assertTrue(host.insertOriginal("original", "old", editor.connection, false))
        assertEquals("prefix original", editor.text)
        assertEquals(1, editor.deletions)
        assertEquals(editor.begins, editor.ends)
    }

    @Test fun originalRejectsUnsafeLiveReplacement() {
        val editor = Editor("prefix edited")
        assertFalse(host.insertOriginal("original", "old", editor.connection, false))
        editor.text = "prefix old"
        assertFalse(host.insertOriginal("original", "old", editor.connection, true))
        editor.selection = "old"
        assertFalse(host.insertOriginal("original", "old", editor.connection, false))
        editor.selection = null
        editor.readable = false
        assertFalse(host.insertOriginal("original", "old", editor.connection, false))
        assertEquals("prefix old", editor.text)
        assertEquals(0, editor.commits + editor.deletions)
    }

    @Test fun failedOriginalReplacementRestoresLiveTail() {
        val editor = Editor("prefix old").apply { failNextCommit = true }
        assertFalse(host.insertOriginal("original", "old", editor.connection, false))
        assertEquals("prefix old", editor.text)
        assertTrue(host.stillMatches("old", editor.connection, false))
        assertEquals(editor.begins, editor.ends)
    }

    private class Editor(var text: String) {
        var selection: String? = null
        var readable = true
        var allowDelete = true
        var failNextCommit = false
        var commits = 0
        var deletions = 0
        var begins = 0
        var ends = 0

        val connection = Proxy.newProxyInstance(
            InputConnection::class.java.classLoader,
            arrayOf(InputConnection::class.java)
        ) { _, method, args ->
            when (method.name) {
                "getSelectedText" -> selection
                "getTextBeforeCursor" -> if (readable) text.takeLast(args!![0] as Int) else null
                "commitText" -> {
                    commits++
                    if (failNextCommit) {
                        failNextCommit = false
                        false
                    } else {
                        text += args!![0].toString()
                        true
                    }
                }
                "deleteSurroundingText" -> {
                    deletions++
                    if (allowDelete) {
                        text = text.dropLast(args!![0] as Int)
                        true
                    } else false
                }
                "beginBatchEdit" -> { begins++; true }
                "endBatchEdit" -> { ends++; true }
                else -> error("Unexpected InputConnection call: ${method.name}")
            }
        } as InputConnection
    }
}
