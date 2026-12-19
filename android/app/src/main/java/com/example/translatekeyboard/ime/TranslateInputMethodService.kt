package com.example.translatekeyboard.ime

import android.inputmethodservice.InputMethodService
import android.text.InputType
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.inputmethod.EditorInfo
import android.widget.*
import com.example.translatekeyboard.BuildConfig
import com.example.translatekeyboard.core.*
import com.example.translatekeyboard.translation.*
import com.example.translatekeyboard.preferences.AppPreferences

class TranslateInputMethodService : InputMethodService() {
    private lateinit var state: KeyboardState
    private val liveHost = LiveInputConnectionHost()
    private val liveTracker = LiveInsertionTracker()
    private lateinit var root: LinearLayout
    private lateinit var sourceButton: Button
    private lateinit var targetButton: Button
    private lateinit var toneButton: Button
    private lateinit var modeButton: Button
    private lateinit var insertButton: Button
    private lateinit var originalButton: Button
    private lateinit var sourceView: TextView
    private lateinit var translationView: TextView
    private lateinit var meaningView: TextView
    private lateinit var warningView: TextView
    private lateinit var quickTargets: LinearLayout
    private lateinit var candidates: LinearLayout
    private lateinit var keys: LinearLayout
    private var privateField = false
    private var hasSelection = false
    private var applyingHostEdit = false
    private var liveWarning = ""
    private var unresolvedLiveFragment = false
    private var shifted = false
    private var page = KeyboardPage.LETTERS
    private lateinit var preferences: AppPreferences

    override fun onCreateInputView(): View {
        preferences = AppPreferences(applicationContext)
        val translationClient: TranslationClient = HttpTranslationClient(
            BuildConfig.TRANSLATION_BASE_URL,
            BuildConfig.TRANSLATION_CLIENT_TOKEN,
            preferences::cloudAccessToken,
            preferences::clearCloudAccess
        )
        state = KeyboardState(
            translationClient,
            AssetPinyinCandidateProvider(applicationContext),
            preferences
        ) { refresh() }
        state.setTranslationEnabled(cloudTranslationAvailable())

        root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(8, 8, 8, 8) }
        val languages = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        sourceButton = button("") { showLanguageMenu(it, true) }
        targetButton = button("") { showLanguageMenu(it, false) }
        toneButton = button("") { prepareForRetranslation { state.cycleTone() } }
        modeButton = button("") { toggleMode() }
        languages.addView(sourceButton, weight())
        languages.addView(TextView(this).apply { text = "→"; gravity = Gravity.CENTER }, weight(0.25f))
        languages.addView(targetButton, weight())
        languages.addView(toneButton, weight(0.8f))
        languages.addView(modeButton, weight(0.8f))
        root.addView(languages)

        quickTargets = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        root.addView(quickTargets)

        sourceView = label()
        translationView = label().apply { textSize = 15f }
        meaningView = label()
        warningView = label()
        root.addView(sourceView); root.addView(translationView); root.addView(meaningView); root.addView(warningView)

        candidates = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        root.addView(HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false; addView(candidates) })
        keys = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        root.addView(keys)

        val actions = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        actions.addView(button("123", "Numbers and symbols") { togglePage() }, weight())
        actions.addView(button("⇧", "Shift") { shifted = !shifted; rebuildKeys() }, weight())
        actions.addView(button("🌐", "Next keyboard") { switchToNextInputMethod(false) }, weight())
        actions.addView(button("⌫", "Delete") { if (privateField) deleteRaw() else if (!unresolvedLiveFragment) state.backspace() }, weight())
        actions.addView(button("Space") { inputValue(" ") }, weight(1.4f))
        actions.addView(button("↵", "Return") { inputValue("\n") }, weight())
        root.addView(actions)
        originalButton = button("Insert original") { commitOriginalText() }
        insertButton = button("Finish") { commitCurrentTranslation() }
        val commitActions = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        commitActions.addView(originalButton, weight())
        commitActions.addView(insertButton, weight())
        root.addView(commitActions)

        rebuildKeys(); refresh(); return root
    }

    override fun onStartInput(attribute: EditorInfo?, restarting: Boolean) {
        super.onStartInput(attribute, restarting)
        val inputType = attribute?.inputType ?: 0
        val variation = inputType and InputType.TYPE_MASK_VARIATION
        val cls = inputType and InputType.TYPE_MASK_CLASS
        val passwordField = (cls == InputType.TYPE_CLASS_TEXT && variation in setOf(
            InputType.TYPE_TEXT_VARIATION_PASSWORD,
            InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD,
            InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD
        )) || (cls == InputType.TYPE_CLASS_NUMBER && variation == InputType.TYPE_NUMBER_VARIATION_PASSWORD)
        val noLearning = ((attribute?.imeOptions ?: 0) and EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING) != 0
        privateField = passwordField || noLearning
        hasSelection = attribute != null && attribute.initialSelStart >= 0 && attribute.initialSelStart != attribute.initialSelEnd

        if (::state.isInitialized) {
            if (privateField || !restarting) {
                liveTracker.reset()
                liveWarning = ""
                unresolvedLiveFragment = false
                state.resetForNewDocument()
            }
            state.setTranslationEnabled(cloudTranslationAvailable())
            if (!privateField && !unresolvedLiveFragment) {
                val sourceChanged = state.syncSourcePreference()
                val targetChanged = state.applySuggestedReplyTarget()
                if (sourceChanged || targetChanged) {
                    liveTracker.reset()
                    liveWarning = ""
                    page = KeyboardPage.LETTERS
                    shifted = false
                    rebuildKeys()
                }
            }
        }
        refresh()
    }

    override fun onUpdateSelection(
        oldSelStart: Int,
        oldSelEnd: Int,
        newSelStart: Int,
        newSelEnd: Int,
        candidatesStart: Int,
        candidatesEnd: Int
    ) {
        super.onUpdateSelection(oldSelStart, oldSelEnd, newSelStart, newSelEnd, candidatesStart, candidatesEnd)
        hasSelection = newSelStart != newSelEnd
        if (applyingHostEdit || !::state.isInitialized || state.mode != TranslationMode.LIVE || !liveTracker.hasCommittedText) return
        if (!liveHost.stillMatches(liveTracker.committedTranslation, currentInputConnection, hasSelection)) {
            pauseLiveInsertion("Live insertion paused because the cursor or host text changed")
        }
    }

    override fun onWindowShown() {
        super.onWindowShown()
        if (::state.isInitialized && !privateField) {
            state.setTranslationEnabled(cloudTranslationAvailable())
            if (unresolvedLiveFragment) { refresh(); return }
            val sourceChanged = state.syncSourcePreference()
            val targetChanged = state.applySuggestedReplyTarget()
            if (sourceChanged || targetChanged) {
                liveTracker.reset()
                liveWarning = ""
                page = KeyboardPage.LETTERS
                shifted = false
                rebuildKeys()
                refresh()
            }
        }
    }

    override fun onDestroy() { if (::state.isInitialized) state.close(); super.onDestroy() }

    private fun refresh(reconcile: Boolean = true) {
        if (!::root.isInitialized) return
        if (reconcile && state.mode == TranslationMode.LIVE && liveTracker.hasCommittedText && !liveTracker.sourceStillValid(state.sourceText)) {
            if (!rollbackLiveDraft()) pauseLiveInsertion("Live insertion paused because earlier source text was edited")
        }
        if (reconcile && !unresolvedLiveFragment && state.mode == TranslationMode.LIVE && !privateField && cloudTranslationAvailable()) reconcileLiveInsertion()

        sourceButton.text = state.sourceLanguage.short
        targetButton.text = state.targetLanguage.short
        toneButton.text = state.tone.replaceFirstChar { it.uppercase() }
        modeButton.text = if (state.mode == TranslationMode.LIVE) "Live" else "Review"
        insertButton.text = if (state.mode == TranslationMode.LIVE) "Finish" else "Insert"
        insertButton.isEnabled = !privateField && !unresolvedLiveFragment && state.canCommit
        modeButton.isEnabled = !unresolvedLiveFragment
        originalButton.text = if (unresolvedLiveFragment) "Discard draft" else "Insert original"
        originalButton.isEnabled = !privateField && (unresolvedLiveFragment || state.originalTextForInsertion.isNotEmpty())
        val cloud = cloudTranslationAvailable()
        sourceView.text = when {
            privateField -> "Translation off for this field · use 🌐 if needed"
            !cloud -> "Pro required for cloud translation · local typing remains available\nYou: ${state.sourceText}${if (state.pinyin.isNotEmpty()) " [${state.pinyin}]" else ""}"
            else -> "You: ${state.sourceText}${if (state.pinyin.isNotEmpty()) " [${state.pinyin}]" else ""}"
        }
        val busy = if (state.isTranslating) " …" else ""
        translationView.text = if (privateField || !cloud) "" else "Translation$busy: ${state.translation.ifEmpty { "—" }}"
        val confidence = state.confidence?.let { " · ${(it * 100).toInt()}%" }.orEmpty()
        meaningView.text = if (privateField || !cloud) "" else "Meaning check$confidence: ${state.meaningCheck.ifEmpty { "—" }}"
        val warning = if (unresolvedLiveFragment) "Review the host text, then discard this draft to resume typing" else liveWarning.ifEmpty { if (cloud) state.warning else "" }
        warningView.text = if (privateField || warning.isBlank()) "" else "⚠ $warning"
        rebuildCandidates(); rebuildQuickTargets()
    }

    private fun rebuildQuickTargets() {
        quickTargets.removeAllViews()
        state.recentTargets.filter { it.code != state.sourceLanguage.code && it.code != state.targetLanguage.code }.take(4).forEach { language ->
            quickTargets.addView(button(language.short) { prepareForRetranslation { state.selectTarget(language) } }, weight())
        }
    }

    private fun rebuildCandidates() {
        candidates.removeAllViews()
        state.pinyinCandidates.take(8).forEach { candidate -> candidates.addView(button(candidate) { if (!unresolvedLiveFragment) state.chooseCandidate(candidate) }) }
    }

    private fun rebuildKeys() {
        if (!::keys.isInitialized) return
        keys.removeAllViews()
        KeyboardLayouts.rows(state.sourceLanguage, page, shifted).forEach { values ->
            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            values.forEach { spec ->
                val keyButton = button(spec.value) {
                    when (spec.value) {
                        "#+=" -> { page = KeyboardPage.SYMBOLS; rebuildKeys() }
                        "123" -> { page = KeyboardPage.NUMBERS; rebuildKeys() }
                        else -> {
                            inputValue(spec.value)
                            if (shifted && page == KeyboardPage.LETTERS && state.sourceLanguage.input != InputKind.HANGUL) {
                                shifted = false
                                rebuildKeys()
                            }
                        }
                    }
                }
                if (spec.alternates.isNotEmpty()) keyButton.setOnLongClickListener { showAlternates(it, spec.alternates); true }
                row.addView(keyButton, weight())
            }
            keys.addView(row)
        }
    }

    private fun showAlternates(anchor: View, alternates: List<String>) {
        PopupMenu(this, anchor).apply {
            alternates.forEachIndexed { index, value -> menu.add(0, index, index, value) }
            setOnMenuItemClickListener { item ->
                inputValue(alternates[item.itemId])
                if (shifted && page == KeyboardPage.LETTERS && state.sourceLanguage.input != InputKind.HANGUL) {
                    shifted = false
                    rebuildKeys()
                }
                true
            }
            show()
        }
    }

    private fun togglePage() {
        page = if (page == KeyboardPage.LETTERS) KeyboardPage.NUMBERS else KeyboardPage.LETTERS
        shifted = false
        rebuildKeys()
    }

    private fun showLanguageMenu(anchor: View, source: Boolean) {
        val choices = if (source) Languages.input else Languages.targets.filter { it.code != state.sourceLanguage.code }
        PopupMenu(this, anchor).apply {
            choices.forEachIndexed { index, language -> menu.add(0, index, index, language.name) }
            setOnMenuItemClickListener { item ->
                val language = choices[item.itemId]
                val unchanged = if (source) language.code == state.sourceLanguage.code else language.code == state.targetLanguage.code
                if (!unchanged) {
                    prepareForRetranslation {
                        if (source) {
                            state.selectSource(language)
                            page = KeyboardPage.LETTERS
                            shifted = false
                            rebuildKeys()
                        } else state.selectTarget(language)
                    }
                }
                true
            }
            show()
        }
    }

    private fun toggleMode() {
        if (unresolvedLiveFragment) return
        if (state.mode == TranslationMode.LIVE) {
            if (!rollbackLiveDraft()) {
                pauseLiveInsertion("A live fragment remains in the text field")
                return
            }
            state.setMode(TranslationMode.REVIEW)
        } else {
            liveWarning = ""
            liveTracker.reset()
            state.setMode(TranslationMode.LIVE)
        }
    }

    private fun prepareForRetranslation(action: () -> Unit) {
        if (unresolvedLiveFragment) return
        if (state.mode == TranslationMode.LIVE && liveTracker.hasCommittedText && !rollbackLiveDraft()) {
            pauseLiveInsertion("Live insertion paused because the existing host text could not be safely replaced")
            return
        }
        action()
    }

    private fun reconcileLiveInsertion() {
        val plan = liveTracker.plan(state.sourceText, state.translation, state.stableSourceText, state.stableTranslation)
        if (plan.operation == LiveInsertionOperation.NONE) return
        applyingHostEdit = true
        val applied = liveHost.apply(plan, currentInputConnection, hasSelection)
        applyingHostEdit = false
        if (applied) {
            liveTracker.accept(plan)
            liveWarning = ""
        } else {
            pauseLiveInsertion("Live insertion paused because this text field does not expose reliable cursor context")
        }
    }

    private fun commitOriginalText() {
        if (privateField) return
        if (unresolvedLiveFragment) {
            unresolvedLiveFragment = false
            liveWarning = ""
            state.resetForNewDocument()
            state.setMode(TranslationMode.REVIEW)
            return
        }
        val value = state.originalTextForInsertion
        if (value.isEmpty()) return
        val connection = currentInputConnection
        val previous = liveTracker.committedTranslation
        applyingHostEdit = true
        val inserted = try {
            liveHost.insertOriginal(value, previous, connection, hasSelection)
        } finally {
            applyingHostEdit = false
        }
        if (!inserted) {
            if (previous.isNotEmpty() && !liveHost.stillMatches(previous, connection, hasSelection)) {
                unresolvedLiveFragment = true
                liveTracker.reset()
            }
            liveWarning = "Could not insert the original into this text field"
            refresh(reconcile = false)
            return
        }
        liveTracker.reset()
        liveWarning = ""
        state.clearAfterOriginalInsert()
    }

    private fun commitCurrentTranslation() {
        if (privateField || unresolvedLiveFragment || !state.canCommit) return
        val value = state.translation

        if (state.mode == TranslationMode.REVIEW) {
            if (currentInputConnection?.commitText(value, 1) == true) {
                liveWarning = ""
                state.clearAfterInsert()
            } else {
                liveWarning = "Could not insert the translation into this text field"
                refresh()
            }
            return
        }

        val plan = liveTracker.finalPlan(state.sourceText, value)
        applyingHostEdit = true
        val applied = liveHost.apply(plan, currentInputConnection, hasSelection)
        applyingHostEdit = false
        if (!applied) {
            pauseLiveInsertion("Could not safely finish this live translation; use Review mode")
            return
        }
        liveTracker.accept(plan)
        liveTracker.reset()
        liveWarning = ""
        state.clearAfterInsert()
    }

    private fun rollbackLiveDraft(): Boolean {
        if (!liveTracker.hasCommittedText) {
            liveTracker.reset()
            return true
        }
        applyingHostEdit = true
        val removed = liveHost.remove(liveTracker.committedTranslation, currentInputConnection, hasSelection)
        applyingHostEdit = false
        if (removed) liveTracker.reset()
        return removed
    }

    private fun pauseLiveInsertion(reason: String) {
        unresolvedLiveFragment = unresolvedLiveFragment || liveTracker.hasCommittedText
        liveWarning = reason
        liveTracker.reset()
        if (!unresolvedLiveFragment && state.mode != TranslationMode.REVIEW) state.setMode(TranslationMode.REVIEW)
        else refresh()
    }

    private fun inputValue(value: String) {
        if (privateField) currentInputConnection?.commitText(value, 1) else if (!unresolvedLiveFragment) state.type(value)
    }

    private fun deleteRaw() {
        currentInputConnection?.deleteSurroundingTextInCodePoints(1, 0)
    }

    private fun label() = TextView(this).apply { setPadding(8, 3, 8, 3); textSize = 13f; maxLines = 2 }

    private fun button(text: String, description: String? = null, action: (View) -> Unit) = Button(this).apply {
        this.text = text; isAllCaps = false; minWidth = 0
        if (description != null) contentDescription = description
        setOnClickListener { v -> v.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP); action(v) }
    }

    private fun weight(value: Float = 1f) = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, value)
    private fun cloudTranslationAvailable(): Boolean =
        !privateField && (::preferences.isInitialized && preferences.hasCloudAccess(BuildConfig.DEBUG))

}
