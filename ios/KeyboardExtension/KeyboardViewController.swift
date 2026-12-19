import UIKit
import KeyboardCore

final class KeyboardViewController: UIInputViewController {
    private let state = KeyboardState()
    private let liveHost = LiveTextHost()
    private var liveTracker = LiveInsertionTracker()
    private let sourceButton = UIButton(type: .system)
    private let targetButton = UIButton(type: .system)
    private let toneButton = UIButton(type: .system)
    private let modeButton = UIButton(type: .system)
    private let insertButton = UIButton(type: .system)
    private let originalButton = UIButton(type: .system)
    private let sourceLabel = UILabel()
    private let translationLabel = UILabel()
    private let meaningLabel = UILabel()
    private let warningLabel = UILabel()
    private let quickTargetsStack = UIStackView()
    private let candidatesStack = UIStackView()
    private let candidatesScroll = UIScrollView()
    private let keysStack = UIStackView()
    private let root = UIStackView()
    private var preferredHeight: NSLayoutConstraint?
    private var candidateHeight: NSLayoutConstraint?
    private var layoutMetrics: KeyboardLayoutMetrics?
    private let feedback = UISelectionFeedbackGenerator()
    private var globeButton: UIButton?
    private var activeDocumentIdentifier: UUID?
    private var liveWarning = ""
    private var unresolvedLiveFragment = false
    private var applyingHostEdit = false
    private var shifted = false
    private var page: KeyboardPage = .letters

    override func viewDidLoad() {
        super.viewDidLoad()
        activeDocumentIdentifier = textDocumentProxy.documentIdentifier
        buildUI()
        state.onChange = { [weak self] in self?.refreshFromState() }
        configureLanguageMenus()
        rebuildKeys()
        refreshAccessState()
        refreshFromState()
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        updateGlobeVisibility()
        refreshAccessState()
        let sourceChanged = hasFullAccess && state.syncSourcePreference()
        let targetChanged = hasFullAccess && state.applySuggestedReplyTarget()
        if sourceChanged || targetChanged {
            primaryLanguage = state.sourceLanguage.code
            configureLanguageMenus()
            rebuildKeys()
        }
    }

    override func didReceiveMemoryWarning() {
        super.didReceiveMemoryWarning()
        state.releasePinyinCache()
    }

    override func viewWillLayoutSubviews() {
        super.viewWillLayoutSubviews()
        updateGlobeVisibility()
        updateLayoutMetrics()
    }

    private func updateLayoutMetrics() {
        let metrics = KeyboardLayoutMetrics(compactHeight: traitCollection.verticalSizeClass == .compact)
        guard metrics != layoutMetrics else { return }
        layoutMetrics = metrics
        preferredHeight?.constant = CGFloat(metrics.preferredHeight)
        candidateHeight?.constant = CGFloat(metrics.candidateHeight)
        root.spacing = CGFloat(metrics.rowSpacing)
    }

    private func updateGlobeVisibility() {
        globeButton?.isHidden = !needsInputModeSwitchKey
    }

    override func textDidChange(_ textInput: (any UITextInput)?) {
        super.textDidChange(textInput)
        guard !applyingHostEdit else { return }
        let sourceChanged = hasFullAccess && state.syncSourcePreference()
        let targetChanged = hasFullAccess && state.applySuggestedReplyTarget()
        if sourceChanged || targetChanged {
            primaryLanguage = state.sourceLanguage.code
            configureLanguageMenus()
            rebuildKeys()
        }
        let current = textDocumentProxy.documentIdentifier
        if activeDocumentIdentifier != current {
            activeDocumentIdentifier = current
            liveHost.reset()
            liveTracker.reset()
            liveWarning = ""
            unresolvedLiveFragment = false
            state.resetForNewDocument()
            let sourceChanged = hasFullAccess && state.syncSourcePreference()
            let targetChanged = hasFullAccess && state.applySuggestedReplyTarget()
            if sourceChanged || targetChanged {
                primaryLanguage = state.sourceLanguage.code
                configureLanguageMenus()
                rebuildKeys()
            }
            return
        }
        guard state.mode == .live, liveTracker.hasCommittedText else { return }
        if !liveHost.stillMatches(liveTracker.committedTranslation, proxy: textDocumentProxy) {
            pauseLiveInsertion("Live insertion paused because the cursor or host text changed")
        }
    }

    private func refreshAccessState() {
        if !hasFullAccess, liveTracker.hasCommittedText {
            if !rollbackLiveDraft() { pauseLiveInsertion("A live fragment remains in the text field") }
        }
        state.setTranslationEnabled(hasFullAccess)
    }

    private func buildUI() {
        view.backgroundColor = .secondarySystemBackground
        let scroll = UIScrollView()
        scroll.translatesAutoresizingMaskIntoConstraints = false
        scroll.alwaysBounceVertical = false
        scroll.delaysContentTouches = false
        scroll.contentInsetAdjustmentBehavior = .never
        view.addSubview(scroll)

        root.axis = .vertical
        root.translatesAutoresizingMaskIntoConstraints = false
        scroll.addSubview(root)

        NSLayoutConstraint.activate([
            scroll.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            scroll.topAnchor.constraint(equalTo: view.topAnchor),
            scroll.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            root.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor, constant: 6),
            root.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor, constant: -6),
            root.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor, constant: 5),
            root.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor, constant: -5),
            root.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor, constant: -12)
        ])
        let fillViewport = root.heightAnchor.constraint(greaterThanOrEqualTo: scroll.frameLayoutGuide.heightAnchor, constant: -10)
        fillViewport.priority = .defaultLow
        fillViewport.isActive = true

        let languageBar = UIStackView(arrangedSubviews: [sourceButton, UILabel.arrowLabel(), targetButton, toneButton, modeButton])
        languageBar.axis = .horizontal
        languageBar.distribution = .fillProportionally
        languageBar.spacing = 5
        root.addArrangedSubview(languageBar)
        toneButton.addAction(UIAction { [weak self] _ in self?.prepareForRetranslation { self?.state.cycleTone() } }, for: .touchUpInside)
        modeButton.addAction(UIAction { [weak self] _ in self?.toggleMode() }, for: .touchUpInside)

        quickTargetsStack.axis = .horizontal
        quickTargetsStack.spacing = 4
        quickTargetsStack.distribution = .fillEqually
        root.addArrangedSubview(quickTargetsStack)

        [sourceLabel, translationLabel, meaningLabel, warningLabel].forEach {
            $0.numberOfLines = 2
            $0.font = .systemFont(ofSize: 12.5)
            $0.setContentCompressionResistancePriority(.defaultLow, for: .vertical)
            root.addArrangedSubview($0)
        }
        translationLabel.font = .systemFont(ofSize: 14, weight: .semibold)
        meaningLabel.textColor = .secondaryLabel
        warningLabel.textColor = .systemOrange
        warningLabel.numberOfLines = 0
        warningLabel.setContentCompressionResistancePriority(.required, for: .vertical)

        candidatesStack.axis = .horizontal
        candidatesStack.spacing = 4
        candidatesStack.translatesAutoresizingMaskIntoConstraints = false
        candidatesScroll.showsHorizontalScrollIndicator = false
        candidatesScroll.addSubview(candidatesStack)
        NSLayoutConstraint.activate([
            candidatesStack.leadingAnchor.constraint(equalTo: candidatesScroll.contentLayoutGuide.leadingAnchor),
            candidatesStack.trailingAnchor.constraint(equalTo: candidatesScroll.contentLayoutGuide.trailingAnchor),
            candidatesStack.topAnchor.constraint(equalTo: candidatesScroll.contentLayoutGuide.topAnchor),
            candidatesStack.bottomAnchor.constraint(equalTo: candidatesScroll.contentLayoutGuide.bottomAnchor),
            candidatesStack.heightAnchor.constraint(equalTo: candidatesScroll.frameLayoutGuide.heightAnchor)
        ])
        let stripHeight = candidatesScroll.heightAnchor.constraint(equalToConstant: 38)
        stripHeight.priority = UILayoutPriority(999)
        stripHeight.isActive = true
        candidateHeight = stripHeight
        root.addArrangedSubview(candidatesScroll)

        keysStack.axis = .vertical
        keysStack.spacing = 4
        root.addArrangedSubview(keysStack)

        let actions = UIStackView()
        actions.axis = .horizontal
        actions.spacing = 4
        actions.distribution = .fillEqually
        let symbols = makeButton("123") { [weak self] in self?.togglePage() }
        symbols.accessibilityLabel = "Numbers and symbols"
        actions.addArrangedSubview(symbols)
        let shift = makeButton("⇧") { [weak self] in self?.toggleShift() }
        shift.accessibilityLabel = "Shift"
        actions.addArrangedSubview(shift)
        let globe = UIButton(type: .system)
        configureButton(globe, title: "🌐")
        globe.addTarget(self, action: #selector(handleInputModeList(from:with:)), for: .allTouchEvents)
        globe.accessibilityLabel = "Next keyboard"
        globe.accessibilityHint = "Touch and hold to choose a keyboard"
        globeButton = globe
        actions.addArrangedSubview(globe)
        updateGlobeVisibility()
        let backspace = makeButton("⌫") { [weak self] in self?.state.backspace() }
        backspace.accessibilityLabel = "Delete"
        actions.addArrangedSubview(backspace)
        actions.addArrangedSubview(makeButton("Space") { [weak self] in self?.state.type(" ") })
        let returnKey = makeButton("↵") { [weak self] in self?.state.type("\n") }
        returnKey.accessibilityLabel = "Return"
        actions.addArrangedSubview(returnKey)
        root.addArrangedSubview(actions)

        configureButton(originalButton, title: "Insert original") { [weak self] in self?.commitOriginalText() }
        configureButton(insertButton, title: "Finish") { [weak self] in self?.commitCurrentTranslation() }
        let commitActions = UIStackView(arrangedSubviews: [originalButton, insertButton])
        commitActions.axis = .horizontal
        commitActions.spacing = 4
        commitActions.distribution = .fillEqually
        root.addArrangedSubview(commitActions)

        let height = view.heightAnchor.constraint(equalToConstant: 400)
        height.priority = .defaultHigh
        height.isActive = true
        preferredHeight = height
        updateLayoutMetrics()
    }

    private func configureLanguageMenus() {
        sourceButton.menu = UIMenu(children: Languages.input.map { language in
            UIAction(title: language.name) { [weak self] _ in
                guard let self, language.code != self.state.sourceLanguage.code else { return }
                self.prepareForRetranslation {
                    self.state.selectSource(language)
                    self.page = .letters
                    self.shifted = false
                    self.configureLanguageMenus()
                    self.rebuildKeys()
                }
            }
        })
        sourceButton.showsMenuAsPrimaryAction = true

        targetButton.menu = UIMenu(children: Languages.targets.filter { $0.code != state.sourceLanguage.code }.map { language in
            UIAction(title: language.name) { [weak self] _ in
                guard let self, language.code != self.state.targetLanguage.code else { return }
                self.prepareForRetranslation {
                    self.state.selectTarget(language)
                    self.configureLanguageMenus()
                }
            }
        })
        targetButton.showsMenuAsPrimaryAction = true

        sourceButton.setTitle(state.sourceLanguage.short, for: .normal)
        targetButton.setTitle(state.targetLanguage.short, for: .normal)
        primaryLanguage = state.sourceLanguage.code
    }

    private func rebuildKeys() {
        keysStack.arrangedSubviews.forEach { $0.removeFromSuperview() }
        for rowValues in KeyboardLayouts.rows(language: state.sourceLanguage, page: page, shifted: shifted) {
            let row = UIStackView()
            row.axis = .horizontal
            row.spacing = 3
            row.distribution = .fillEqually
            for spec in rowValues {
                row.addArrangedSubview(makeButton(spec.value, alternates: spec.alternates) { [weak self] in
                    guard let self else { return }
                    switch spec.value {
                    case "#+=": self.page = .symbols; self.rebuildKeys()
                    case "123": self.page = .numbers; self.rebuildKeys()
                    default:
                        self.state.type(spec.value)
                        if self.shifted, self.page == .letters, self.state.sourceLanguage.input != .hangul {
                            self.shifted = false
                            self.rebuildKeys()
                        }
                    }
                })
            }
            keysStack.addArrangedSubview(row)
        }
    }

    private func refreshFromState() {
        if state.mode == .live, liveTracker.hasCommittedText, !liveTracker.sourceStillValid(state.sourceText) {
            if !rollbackLiveDraft() { pauseLiveInsertion("Live insertion paused because earlier source text was edited") }
        }
        if state.mode == .live { reconcileLiveInsertion() }

        sourceButton.setTitle(state.sourceLanguage.short, for: .normal)
        targetButton.setTitle(state.targetLanguage.short, for: .normal)
        primaryLanguage = state.sourceLanguage.code
        toneButton.setTitle(state.tone.rawValue.capitalized, for: .normal)
        modeButton.setTitle(state.mode == .live ? "Live" : "Review", for: .normal)
        insertButton.setTitle(state.mode == .live ? "Finish" : "Insert", for: .normal)
        insertButton.isEnabled = state.canCommit && !unresolvedLiveFragment
        modeButton.isEnabled = !unresolvedLiveFragment
        originalButton.setTitle(unresolvedLiveFragment ? "Discard draft" : "Insert original", for: .normal)
        originalButton.isEnabled = unresolvedLiveFragment || !state.originalTextForInsertion.isEmpty
        updateGlobeVisibility()

        let pinyinSuffix = state.pinyin.isEmpty ? "" : "  [\(state.pinyin)]"
        sourceLabel.text = "You: \(state.sourceText)\(pinyinSuffix)"
        translationLabel.text = "Translation\(state.isTranslating ? " …" : ""): \(state.translation.isEmpty ? "—" : state.translation)"
        let confidence = state.confidence.map { " · \(Int($0 * 100))%" } ?? ""
        meaningLabel.text = "Meaning check\(confidence): \(state.meaningCheck.isEmpty ? "—" : state.meaningCheck)"
        if unresolvedLiveFragment {
            warningLabel.text = "Review the host text, then discard this draft to resume typing"
        } else if !state.translationEnabled {
            warningLabel.text = "Enable Full Access to use cloud translation"
        } else if !liveWarning.isEmpty {
            warningLabel.text = "⚠ \(liveWarning)"
        } else {
            warningLabel.text = state.warning.isEmpty ? "" : "⚠ \(state.warning)"
        }
        warningLabel.isHidden = warningLabel.text?.isEmpty != false
        refreshCandidates()
        refreshQuickTargets()
    }

    private func refreshQuickTargets() {
        quickTargetsStack.arrangedSubviews.forEach { $0.removeFromSuperview() }
        for language in state.recentTargets.filter({ $0.code != state.sourceLanguage.code && $0.code != state.targetLanguage.code }).prefix(4) {
            quickTargetsStack.addArrangedSubview(makeButton(language.short) { [weak self] in
                guard let self else { return }
                self.prepareForRetranslation { self.state.selectTarget(language) }
            })
        }
        quickTargetsStack.isHidden = quickTargetsStack.arrangedSubviews.isEmpty
    }

    private func refreshCandidates() {
        candidatesStack.arrangedSubviews.forEach { $0.removeFromSuperview() }
        for candidate in state.pinyinCandidates.prefix(8) {
            candidatesStack.addArrangedSubview(makeButton(candidate) { [weak self] in self?.state.choosePinyinCandidate(candidate) })
        }
        candidatesScroll.isHidden = state.pinyinCandidates.isEmpty
    }

    private func togglePage() {
        page = page == .letters ? .numbers : .letters
        shifted = false
        rebuildKeys()
    }

    private func toggleShift() {
        guard page == .letters else { return }
        shifted.toggle()
        rebuildKeys()
    }

    private func toggleMode() {
        guard !unresolvedLiveFragment else { return }
        feedback.selectionChanged()
        if state.mode == .live {
            if !rollbackLiveDraft() {
                pauseLiveInsertion("A live fragment remains in the text field")
                return
            }
            state.setMode(.review)
        } else {
            liveWarning = ""
            liveHost.reset()
            liveTracker.reset()
            state.setMode(.live)
        }
    }

    private func prepareForRetranslation(_ action: () -> Void) {
        feedback.selectionChanged()
        if state.mode == .live, liveTracker.hasCommittedText, !rollbackLiveDraft() {
            pauseLiveInsertion("Live insertion paused because the existing host text could not be safely replaced")
        }
        action()
    }

    private func reconcileLiveInsertion() {
        let plan = liveTracker.plan(
            sourceText: state.sourceText,
            translation: state.translation,
            stableSourceText: state.stableSourceText,
            stableTranslation: state.stableTranslation
        )
        guard plan.operation != .none else { return }
        applyingHostEdit = true
        let applied = liveHost.apply(plan, to: textDocumentProxy)
        applyingHostEdit = false
        if applied {
            liveTracker.accept(plan)
            liveWarning = ""
        } else {
            pauseLiveInsertion("Live insertion paused because this text field does not expose reliable cursor context")
        }
    }

    private func commitOriginalText() {
        guard activeDocumentIdentifier == textDocumentProxy.documentIdentifier else { return }
        if unresolvedLiveFragment {
            // Explicitly discard only the local draft; do not edit unidentified host text.
            unresolvedLiveFragment = false
            liveWarning = ""
            state.resetForNewDocument()
            return
        }
        let value = state.originalTextForInsertion
        guard !value.isEmpty else { return }
        guard rollbackLiveDraft() else {
            pauseLiveInsertion("Could not safely remove the live fragment; review the text field")
            return
        }
        applyingHostEdit = true
        textDocumentProxy.insertText(value)
        applyingHostEdit = false
        liveWarning = ""
        state.clearAfterOriginalInsert()
    }

    private func commitCurrentTranslation() {
        guard state.canCommit, !unresolvedLiveFragment else { return }
        let value = state.translation

        if state.mode == .review {
            textDocumentProxy.insertText(value)
            state.clearAfterInsert()
            return
        }

        let plan = liveTracker.finalPlan(sourceText: state.sourceText, translation: value)
        applyingHostEdit = true
        let applied = liveHost.apply(plan, to: textDocumentProxy)
        applyingHostEdit = false
        guard applied else {
            pauseLiveInsertion("Could not safely finish this live translation; use Review mode")
            return
        }
        liveTracker.accept(plan)
        liveTracker.reset()
        liveHost.reset()
        liveWarning = ""
        state.clearAfterInsert()
    }

    private func rollbackLiveDraft() -> Bool {
        guard liveTracker.hasCommittedText else { liveTracker.reset(); liveHost.reset(); return true }
        applyingHostEdit = true
        let removed = liveHost.remove(liveTracker.committedTranslation, from: textDocumentProxy)
        applyingHostEdit = false
        if removed {
            liveTracker.reset()
            liveHost.reset()
        }
        return removed
    }

    private func pauseLiveInsertion(_ reason: String) {
        unresolvedLiveFragment = unresolvedLiveFragment || liveTracker.hasCommittedText
        liveWarning = reason
        liveTracker.reset()
        liveHost.reset()
        if state.mode != .review { state.setMode(.review) }
        else { refreshFromState() }
    }

    private func makeButton(_ title: String, alternates: [String] = [], action: @escaping () -> Void) -> UIButton {
        let button = UIButton(type: .system)
        configureButton(button, title: title, action: action)
        if !alternates.isEmpty {
            button.menu = UIMenu(children: alternates.map { alternate in
                UIAction(title: alternate) { [weak self] _ in
                    guard let self else { return }
                    self.feedback.selectionChanged()
                    self.state.type(alternate)
                    if self.shifted, self.page == .letters, self.state.sourceLanguage.input != .hangul {
                        self.shifted = false
                        self.rebuildKeys()
                    }
                }
            })
        }
        return button
    }

    private func configureButton(_ button: UIButton, title: String, action: (() -> Void)? = nil) {
        button.setTitle(title, for: .normal)
        button.titleLabel?.font = .systemFont(ofSize: 16)
        button.backgroundColor = .tertiarySystemBackground
        button.layer.cornerRadius = 6
        let minimumHeight = button.heightAnchor.constraint(greaterThanOrEqualToConstant: 36)
        minimumHeight.priority = UILayoutPriority(999)
        minimumHeight.isActive = true
        button.titleLabel?.adjustsFontSizeToFitWidth = true
        button.titleLabel?.minimumScaleFactor = 0.75
        if let action {
            button.addAction(UIAction { [weak self] _ in self?.feedback.selectionChanged(); action() }, for: .touchUpInside)
        }
    }
}

private extension UILabel {
    static func arrowLabel() -> UILabel {
        let label = UILabel(); label.text = "→"; label.textAlignment = .center; return label
    }
}
