import Foundation
import KeyboardCore

@MainActor
final class KeyboardState {
    var sourceLanguage: Language
    var targetLanguage: Language
    var tone: TranslationTone
    var mode: TranslationMode
    var sourceText = ""
    var translation = ""
    var stableSourceText = ""
    var stableTranslation = ""
    var detectedSourceLanguage = ""
    var meaningCheck = ""
    var warning = ""
    var confidence: Double?
    var isTranslating = false
    var canCommit: Bool { !isTranslating && pinyin.isEmpty && !translation.isEmpty && translatedSourceText == sourceText }
    var pinyin = ""
    var pinyinCandidates: [String] = []
    var hangul = HangulComposer()
    var recentTargets: [Language]
    var onChange: (() -> Void)?
    private(set) var translationEnabled = true

    private let translationService: any TranslationClient
    private let preferences: KeyboardPreferences
    private let makePinyinProvider: () -> any PinyinCandidateProvider
    private var cachedPinyinProvider: (any PinyinCandidateProvider)?
    private var translationTask: Task<Void, Never>?
    private var translatedSourceText = ""
    private var previousSource = ""
    private var previousTranslation = ""
    private var contextPair = ""

    init(
        translationService: any TranslationClient = ConfiguredTranslationService(),
        makePinyinProvider: @escaping () -> any PinyinCandidateProvider = { BundledPinyinCandidateProvider() },
        preferences: KeyboardPreferences = KeyboardPreferences()
    ) {
        self.translationService = translationService
        self.preferences = preferences
        self.makePinyinProvider = makePinyinProvider

        let saved = preferences.load()
        let source = Languages.inputByCode(saved.sourceCode) ?? Languages.inputByCode("en")!
        let target = Languages.byCode(saved.targetCode) ?? Languages.byCode("ko")!
        sourceLanguage = source
        targetLanguage = target.code == source.code
            ? Languages.targets.first { $0.code != source.code }!
            : target
        tone = saved.tone
        mode = saved.mode

        let defaults = ["ko", "zh-Hans", "es", "fr"].compactMap(Languages.byCode)
        recentTargets = Array((saved.recentTargetCodes.compactMap(Languages.byCode) + defaults).reduce(into: [Language]()) { list, value in
            if !list.contains(where: { $0.code == value.code }) { list.append(value) }
        }.prefix(4))
    }

    func syncSourcePreference() -> Bool {
        guard sourceText.isEmpty, pinyin.isEmpty else { return false }
        guard let language = Languages.inputByCode(preferences.currentSourceCode()), language.code != sourceLanguage.code else { return false }
        selectSource(language)
        return true
    }

    func applySuggestedReplyTarget() -> Bool {
        guard sourceText.isEmpty, pinyin.isEmpty, let code = preferences.consumeReplyTargetSuggestion() else { return false }
        let language = Languages.targetMatching(code)
        guard let language, language.code != sourceLanguage.code else { return false }
        selectTarget(language)
        return true
    }

    func setTranslationEnabled(_ enabled: Bool) {
        guard translationEnabled != enabled else { return }
        translationEnabled = enabled
        if enabled { scheduleTranslation() } else { clearTranslationResult() }
        notify()
    }

    func setMode(_ newMode: TranslationMode) {
        guard mode != newMode else { return }
        mode = newMode
        invalidateStability()
        persistPreferences()
        scheduleTranslation()
        notify()
    }

    func selectSource(_ language: Language) {
        guard language.code != sourceLanguage.code else { return }
        sourceLanguage = language
        if targetLanguage.code == language.code {
            targetLanguage = Languages.targets.first { $0.code != language.code } ?? targetLanguage
        }
        clearContext()
        resetComposition()
        persistPreferences()
        notify()
    }

    func selectTarget(_ language: Language) {
        guard language.code != sourceLanguage.code, language.code != targetLanguage.code else { return }
        if language.code != targetLanguage.code { clearContext() }
        targetLanguage = language
        recentTargets = Array(([language] + recentTargets).reduce(into: [Language]()) { list, value in
            if !list.contains(where: { $0.code == value.code }) { list.append(value) }
        }.prefix(4))
        invalidateStability()
        persistPreferences()
        scheduleTranslation()
        notify()
    }

    func cycleTone() {
        tone = switch tone { case .natural: .casual; case .casual: .formal; case .formal: .natural }
        invalidateStability()
        persistPreferences()
        scheduleTranslation()
        notify()
    }

    func type(_ value: String) {
        let previousText = sourceText
        switch sourceLanguage.input {
        case .hangul:
            if [" ", "\n", ".", ",", "?", "!"].contains(value) { hangul.appendLiteral(value) }
            else { hangul.input(value) }
            sourceText = hangul.text
        case .pinyin:
            typePinyin(value)
        default:
            sourceText += value
        }
        if sourceText != previousText {
            invalidateStability()
            scheduleTranslation()
        }
        notify()
    }

    private func typePinyin(_ value: String) {
        if value == "'", !pinyin.isEmpty {
            pinyin += value
            pinyinCandidates = pinyinProviderInstance().candidates(for: pinyin)
            return
        }
        if value.count == 1, value.rangeOfCharacter(from: .letters) != nil {
            pinyin += value.lowercased()
            pinyinCandidates = pinyinProviderInstance().candidates(for: pinyin)
            return
        }
        if !pinyin.isEmpty {
            commitBestPinyinCandidateOrFallback()
            if value == " " { return }
        }
        switch value {
        case ".": sourceText += "。"
        case ",": sourceText += "，"
        case "?": sourceText += "？"
        case "!": sourceText += "！"
        default: sourceText += value
        }
    }

    func choosePinyinCandidate(_ value: String) {
        sourceText += value
        pinyin = ""
        pinyinCandidates = []
        invalidateStability()
        scheduleTranslation()
        notify()
    }

    func backspace() {
        let previousText = sourceText
        switch sourceLanguage.input {
        case .hangul:
            hangul.backspace(); sourceText = hangul.text
        case .pinyin where !pinyin.isEmpty:
            pinyin.removeLast()
            pinyinCandidates = pinyin.isEmpty ? [] : pinyinProviderInstance().candidates(for: pinyin)
        default:
            if !sourceText.isEmpty { sourceText.removeLast() }
        }
        if sourceText != previousText {
            invalidateStability()
            scheduleTranslation()
        }
        notify()
    }

    var originalTextForInsertion: String {
        sourceText + (pinyin.isEmpty ? "" : (pinyinCandidates.first ?? pinyin))
    }

    func clearAfterOriginalInsert() {
        clearContext()
        resetComposition()
        notify()
    }

    func clearAfterInsert() {
        if !sourceText.isEmpty, !translation.isEmpty {
            previousSource = sourceText
            previousTranslation = translation
            contextPair = "\(sourceLanguage.code)>\(targetLanguage.code)"
        }
        resetComposition()
        notify()
    }

    func resetForNewDocument() {
        clearContext()
        resetComposition()
        notify()
    }

    func releasePinyinCache() {
        cachedPinyinProvider = nil
    }

    private func pinyinProviderInstance() -> any PinyinCandidateProvider {
        if let cachedPinyinProvider { return cachedPinyinProvider }
        let provider = makePinyinProvider()
        cachedPinyinProvider = provider
        return provider
    }

    private func commitBestPinyinCandidateOrFallback() {
        sourceText += pinyinCandidates.first ?? pinyin
        pinyin = ""
        pinyinCandidates = []
    }

    private func persistPreferences() {
        preferences.save(source: sourceLanguage, target: targetLanguage, tone: tone, mode: mode, recentTargets: recentTargets)
    }

    private func clearContext() { previousSource = ""; previousTranslation = ""; contextPair = "" }

    private func invalidateStability() {
        stableSourceText = ""
        stableTranslation = ""
    }

    private func clearTranslationResult() {
        translationTask?.cancel()
        translation = ""
        stableSourceText = ""
        stableTranslation = ""
        detectedSourceLanguage = ""
        meaningCheck = ""
        warning = ""
        confidence = nil
        isTranslating = false
        translatedSourceText = ""
    }

    private func resetComposition() {
        clearTranslationResult()
        sourceText = ""
        pinyin = ""
        pinyinCandidates = []
        hangul.reset()
    }

    private func scheduleTranslation() {
        translationTask?.cancel()
        guard translationEnabled else { clearTranslationResult(); return }
        let text = sourceText
        guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            clearTranslationResult(); notify(); return
        }

        stableSourceText = ""
        stableTranslation = ""
        let pair = "\(sourceLanguage.code)>\(targetLanguage.code)"
        let context = contextPair == pair && !previousSource.isEmpty
            ? TranslationContext(previousSource: previousSource, previousTranslation: previousTranslation)
            : nil
        let request = TranslationRequest(
            sourceText: text,
            sourceLanguage: sourceLanguage.code,
            targetLanguage: targetLanguage.code,
            tone: tone,
            includeMeaningCheck: text.count >= 4,
            liveMode: mode == .live,
            context: context
        )
        let service = translationService
        isTranslating = true
        translationTask = Task { [weak self] in
            try? await Task.sleep(for: .milliseconds(260))
            guard !Task.isCancelled else { return }
            do {
                let result = try await service.translate(request)
                guard !Task.isCancelled, let self, self.translationEnabled,
                      self.sourceText == request.sourceText,
                      self.sourceLanguage.code == request.sourceLanguage,
                      self.targetLanguage.code == request.targetLanguage,
                      self.tone == request.tone,
                      (self.mode == .live) == request.liveMode else { return }
                self.isTranslating = false
                self.translation = result.translation
                self.translatedSourceText = request.sourceText
                self.stableSourceText = result.stableSourceText
                self.stableTranslation = result.stableTranslation
                self.detectedSourceLanguage = result.detectedSourceLanguage
                self.meaningCheck = result.meaningCheck ?? ""
                self.warning = result.warning ?? ""
                self.confidence = result.confidence
                self.notify()
            } catch {
                guard !Task.isCancelled, let self, self.translationEnabled else { return }
                self.isTranslating = false
                self.invalidateStability()
                self.translation = ""
                self.translatedSourceText = ""
                self.meaningCheck = ""
                switch error as? TranslationServiceError {
                case .subscriptionRequired:
                    self.warning = "Pro required for cloud translation · open the app to subscribe"
                case .quotaReached:
                    self.warning = "Cloud translation quota reached · try again later"
                case .misconfigured:
                    self.warning = "Cloud translation is not configured correctly"
                default:
                    self.warning = "Translation unavailable"
                }
                self.confidence = nil
                self.notify()
            }
        }
    }

    private func notify() { onChange?() }
}
