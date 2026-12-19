package com.example.translatekeyboard.ime

import android.content.SharedPreferences
import com.example.translatekeyboard.core.Languages
import com.example.translatekeyboard.core.PinyinLexicon
import com.example.translatekeyboard.preferences.AppPreferences
import com.example.translatekeyboard.translation.*
import java.lang.reflect.Proxy
import java.util.ArrayDeque
import java.util.concurrent.Executor
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.ScheduledThreadPoolExecutor
import java.util.concurrent.TimeUnit
import org.junit.Assert.*
import org.junit.Test

class KeyboardStateTest {
    @Test fun staleResponseCannotCommitAfterInputReturnsToOriginal() = withFixture {
        state.type("hello")
        completeWorker()
        state.type("!")
        state.backspace()
        deliver()
        assertTrue(state.isTranslating)
        assertFalse(state.canCommit)
        assertEquals("", state.translation)
        completeWorker()
        deliver()
        assertEquals("result 2", state.translation)
        assertTrue(state.canCommit)
    }

    @Test fun disablingAndEnablingInvalidatesQueuedResponse() = withFixture {
        state.type("hello")
        completeWorker()
        state.setTranslationEnabled(false)
        state.setTranslationEnabled(true)
        deliver()
        assertFalse(state.canCommit)
        assertTrue(state.isTranslating)
        completeWorker()
        deliver()
        assertTrue(state.canCommit)
        assertEquals("result 2", state.translation)
    }

    @Test fun resettingDocumentInvalidatesQueuedResponse() = withFixture {
        state.type("hello")
        completeWorker()
        state.resetForNewDocument()
        state.type("hello")
        deliver()
        assertFalse(state.canCommit)
        assertTrue(state.isTranslating)
        completeWorker()
        deliver()
        assertEquals("result 2", state.translation)
    }

    @Test fun closingInvalidatesQueuedResponse() = withFixture {
        state.type("hello")
        completeWorker()
        state.close()
        deliver()
        assertEquals("", state.translation)
        assertFalse(state.canCommit)
    }

    @Test fun languageCollisionAndRecentTargetsPersist() = withFixture {
        state.selectTarget(Languages.targetByCode("en"))
        assertEquals("ko", state.targetLanguage.code)
        state.selectSource(Languages.inputByCode("ko"))
        assertNotEquals(state.sourceLanguage.code, state.targetLanguage.code)
        state.selectTarget(Languages.targetByCode("es"))
        state.selectTarget(Languages.targetByCode("fr"))
        state.selectTarget(Languages.targetByCode("es"))
        state.cycleTone()
        state.setMode(TranslationMode.REVIEW)
        val saved = preferences.load()
        assertEquals("ko", saved.sourceCode)
        assertEquals("es", saved.targetCode)
        assertEquals("casual", saved.tone)
        assertEquals(TranslationMode.REVIEW, saved.mode)
        assertEquals("es", saved.recentTargetCodes.first())
        assertEquals(4, saved.recentTargetCodes.distinct().size)
    }

    @Test fun unfinishedPinyinPreventsCommit() = withFixture {
        state.selectSource(Languages.inputByCode("zh-Hans"))
        state.chooseCandidate("你好")
        completeWorker()
        deliver()
        assertTrue(state.canCommit)
        state.type("n")
        assertFalse(state.canCommit)
    }

    @Test fun originalTextWorksWithoutCloudAccess() = withFixture {
        state.setTranslationEnabled(false)
        state.type("Hello ")
        state.type("\n")
        assertFalse(state.canCommit)
        assertEquals("Hello \n", state.originalTextForInsertion)
        state.clearAfterOriginalInsert()
        assertEquals("", state.originalTextForInsertion)
        assertFalse(state.isTranslating)
    }

    @Test fun originalIncludesPendingPinyinCandidateOrLiteral() = withFixture {
        state.setTranslationEnabled(false)
        state.selectSource(Languages.inputByCode("zh-Hans"))
        state.type("n")
        state.type("i")
        assertEquals("你", state.originalTextForInsertion)
        assertEquals("ni", state.pinyin)
        assertEquals("", state.sourceText)
        state.clearAfterOriginalInsert()
        assertTrue(state.pinyinCandidates.isEmpty())
        state.type("z")
        state.type("z")
        assertEquals("zz", state.originalTextForInsertion)
    }

    @Test fun pinyinPreservesLiteralSpacesWithoutComposition() = withFixture {
        state.setTranslationEnabled(false)
        state.selectSource(Languages.inputByCode("zh-Hans"))
        state.type(" ")
        state.type(" ")
        assertEquals("  ", state.originalTextForInsertion)
        state.clearAfterOriginalInsert()
        listOf("n", "i").forEach(state::type)
        state.chooseCandidate("你")
        state.type(" ")
        listOf("1", "2", " ", "3").forEach(state::type)
        assertEquals("你 12 3", state.originalTextForInsertion)
        state.backspace()
        assertEquals("你 12 ", state.originalTextForInsertion)
        state.backspace()
        assertEquals("你 12", state.originalTextForInsertion)
        assertFalse(state.canCommit)
        assertFalse(state.isTranslating)
    }

    @Test fun pinyinSpaceCommitsPendingCandidateOrFallback() = withFixture {
        state.setTranslationEnabled(false)
        state.selectSource(Languages.inputByCode("zh-Hans"))
        listOf("n", "i", " ").forEach(state::type)
        assertEquals("你", state.sourceText)
        assertTrue(state.pinyin.isEmpty())
        assertTrue(state.pinyinCandidates.isEmpty())
        state.type(" ")
        listOf("z", "z", " ").forEach(state::type)
        assertEquals("你 zz", state.sourceText)
        state.type(" ")
        listOf("n", "i", ".", ",", "?", "!").forEach(state::type)
        assertEquals("你 zz 你。，？！", state.originalTextForInsertion)
        state.clearAfterOriginalInsert()
        assertTrue(state.originalTextForInsertion.isEmpty())
    }

    @Test fun originalPreservesComposedHangul() = withFixture {
        state.setTranslationEnabled(false)
        state.selectSource(Languages.inputByCode("ko"))
        listOf("ㅎ", "ㅏ", "ㄴ").forEach(state::type)
        assertEquals("한", state.originalTextForInsertion)
        state.clearAfterOriginalInsert()
        state.type("ㄱ")
        assertEquals("ㄱ", state.originalTextForInsertion)
    }

    @Test fun originalCommitInvalidatesQueuedResponseEvenWhenDraftRepeats() = withFixture {
        state.type("hello")
        completeWorker()
        state.clearAfterOriginalInsert()
        assertEquals("", state.originalTextForInsertion)
        state.type("hello")
        deliver()
        assertFalse(state.canCommit)
        assertEquals("", state.translation)
        completeWorker()
        deliver()
        assertEquals("result 2", state.translation)
        assertTrue(state.canCommit)
    }

    private fun withFixture(test: Fixture.() -> Unit) {
        val fixture = Fixture()
        try { fixture.test() } finally { fixture.state.close() }
    }

    private class Fixture {
        val preferences = AppPreferences(memoryPreferences())
        private val worker = ManualWorker()
        private val callbacks = ArrayDeque<Runnable>()
        private var calls = 0
        val state = KeyboardState(
            TranslationClient { request ->
                calls++
                TranslationResult("result $calls", request.sourceText, "result $calls",
                    request.sourceLanguage, null, 0.9)
            },
            PinyinLexicon(listOf("ni\t你")),
            preferences,
            worker,
            Executor { callbacks.addLast(it) },
            {}
        )

        fun completeWorker() = worker.runPending()
        fun deliver() = callbacks.removeFirst().run()
    }

    private class ManualWorker : ScheduledThreadPoolExecutor(1) {
        private var latest: Runnable? = null
        override fun schedule(command: Runnable, delay: Long, unit: TimeUnit): ScheduledFuture<*> {
            latest = command
            return super.schedule(command, 1, TimeUnit.DAYS)
        }

        fun runPending() {
            val task = checkNotNull(latest)
            latest = null
            task.run()
        }
    }

    companion object {
        private fun memoryPreferences(): SharedPreferences {
            val values = mutableMapOf<String, Any?>()
            val loader = SharedPreferences::class.java.classLoader
            val editor = Proxy.newProxyInstance(loader, arrayOf(SharedPreferences.Editor::class.java)) { self, method, args ->
                when (method.name) {
                    "putString", "putLong" -> { values[args!![0] as String] = args[1]; self }
                    "remove" -> { values.remove(args!![0] as String); self }
                    "apply" -> null
                    "commit" -> true
                    else -> error("Unexpected editor call: ${method.name}")
                }
            }
            return Proxy.newProxyInstance(loader, arrayOf(SharedPreferences::class.java)) { _, method, args ->
                when (method.name) {
                    "getString", "getLong" -> values[args!![0] as String] ?: args[1]
                    "edit" -> editor
                    else -> error("Unexpected preferences call: ${method.name}")
                }
            } as SharedPreferences
        }
    }
}
