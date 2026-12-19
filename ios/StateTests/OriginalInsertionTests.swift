import Foundation
import Testing
import KeyboardCore
@testable import KeyboardExtensionState

private struct UnavailableClient: TranslationClient {
    func translate(_ request: TranslationRequest) async throws -> TranslationResult {
        throw TranslationServiceError.unavailable
    }
}

private final class TrackingPinyinProvider: PinyinCandidateProvider {
    private let lexicon = PinyinLexicon(lines: ["ni\t你 尼", "n\t嗯"])

    func candidates(for pinyin: String) -> [String] {
        lexicon.candidates(for: pinyin)
    }
}

@MainActor
struct OriginalInsertionTests {
    private func withState(
        source: String = "en",
        makePinyinProvider: @escaping () -> any PinyinCandidateProvider = { PinyinLexicon(lines: ["ni\t你 尼"]) },
        _ run: (KeyboardState) -> Void
    ) {
        let suite = "OriginalInsertionTests." + UUID().uuidString
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        defaults.set(source, forKey: "sourceLanguage")
        let state = KeyboardState(
            translationService: UnavailableClient(),
            makePinyinProvider: makePinyinProvider,
            preferences: KeyboardPreferences(defaults: defaults, shared: SharedReplyPreferences(defaults: nil))
        )
        state.setTranslationEnabled(false)
        run(state)
    }

    @Test func originalDoesNotRequireCloudResult() {
        withState { state in
            state.type("Hello")
            #expect(!state.canCommit)
            #expect(state.originalTextForInsertion == "Hello")
            #expect(!state.isTranslating)
            state.clearAfterOriginalInsert()
            #expect(state.originalTextForInsertion.isEmpty)
            #expect(state.translation.isEmpty)
        }
    }

    @Test func pendingPinyinUsesCandidateWithoutChangingDraft() {
        withState(source: "zh-Hans") { state in
            state.type("n")
            state.type("i")
            #expect(state.originalTextForInsertion == "你")
            #expect(state.pinyin == "ni")
            #expect(state.sourceText.isEmpty)
            state.clearAfterOriginalInsert()
            #expect(state.pinyin.isEmpty)
            #expect(state.pinyinCandidates.isEmpty)
        }
    }

    @Test func unknownPinyinPreservesLiteralInput() {
        withState(source: "zh-Hans") { state in
            state.type("z")
            state.type("z")
            #expect(state.originalTextForInsertion == "zz")
        }
    }

    @Test func pinyinPreservesLiteralSpacesWithoutComposition() {
        withState(source: "zh-Hans") { state in
            state.type(" ")
            state.type(" ")
            #expect(state.originalTextForInsertion == "  ")
            state.clearAfterOriginalInsert()
            for key in ["n", "i"] { state.type(key) }
            state.choosePinyinCandidate("尼")
            state.type(" ")
            for key in ["1", "2", " ", "3"] { state.type(key) }
            #expect(state.originalTextForInsertion == "尼 12 3")
            state.backspace()
            #expect(state.originalTextForInsertion == "尼 12 ")
            state.backspace()
            #expect(state.originalTextForInsertion == "尼 12")
            #expect(!state.canCommit)
            #expect(!state.isTranslating)
        }
    }

    @Test func pinyinSpaceCommitsPendingCandidateOrFallback() {
        withState(source: "zh-Hans") { state in
            for key in ["n", "i", " "] { state.type(key) }
            #expect(state.sourceText == "你")
            #expect(state.pinyin.isEmpty)
            #expect(state.pinyinCandidates.isEmpty)
            state.type(" ")
            for key in ["z", "z", " "] { state.type(key) }
            #expect(state.sourceText == "你 zz")
            state.type(" ")
            for key in ["n", "i", ".", ",", "?", "!"] { state.type(key) }
            #expect(state.originalTextForInsertion == "你 zz 你。，？！")
            state.clearAfterOriginalInsert()
            #expect(state.originalTextForInsertion.isEmpty)
        }
    }

    @Test func composedHangulIsPreserved() {
        withState(source: "ko") { state in
            state.type("ㅎ")
            state.type("ㅏ")
            state.type("ㄴ")
            #expect(state.originalTextForInsertion == "한")
            state.clearAfterOriginalInsert()
            #expect(state.hangul.text.isEmpty)
            #expect(state.originalTextForInsertion.isEmpty)
        }
    }

    @Test func memoryWarningReleasesAndLazilyReloadsProvider() {
        var loads = 0
        weak var provider: TrackingPinyinProvider?
        withState(source: "zh-Hans", makePinyinProvider: {
            loads += 1
            let instance = TrackingPinyinProvider()
            provider = instance
            return instance
        }) { state in
            #expect(loads == 0)
            state.releasePinyinCache()
            #expect(loads == 0)
            state.choosePinyinCandidate("你好")
            state.type("n")
            state.type("i")
            #expect(loads == 1)
            #expect(provider != nil)
            let candidates = state.pinyinCandidates
            #expect(candidates == ["你", "尼"])
            state.releasePinyinCache()
            #expect(provider == nil)
            #expect(state.sourceText == "你好")
            #expect(state.pinyin == "ni")
            #expect(state.pinyinCandidates == candidates)
            #expect(state.originalTextForInsertion == "你好你")
            #expect(loads == 1)
            state.backspace()
            #expect(loads == 2)
            #expect(state.pinyinCandidates == ["嗯"])
            state.type("i")
            #expect(state.pinyinCandidates == candidates)
            #expect(loads == 2)
            state.backspace()
            state.releasePinyinCache()
            state.backspace()
            #expect(state.pinyin.isEmpty)
            #expect(state.pinyinCandidates.isEmpty)
            #expect(loads == 2)
        }
    }

    @Test func releasingPinyinCacheDoesNotChangeHangulOrTranslation() {
        var loads = 0
        withState(source: "ko", makePinyinProvider: {
            loads += 1
            return TrackingPinyinProvider()
        }) { state in
            state.type("ㅎ")
            state.type("ㅏ")
            state.type("ㄴ")
            state.translation = "Korean"
            state.meaningCheck = "한"
            let target = state.targetLanguage.code
            let mode = state.mode
            state.releasePinyinCache()
            #expect(state.originalTextForInsertion == "한")
            #expect(state.translation == "Korean")
            #expect(state.meaningCheck == "한")
            #expect(state.targetLanguage.code == target)
            #expect(state.mode == mode)
            #expect(loads == 0)
        }
    }

    @Test func originalInsertCancelsPendingTranslation() {
        withState { state in
            state.setTranslationEnabled(true)
            state.type("Hello")
            #expect(state.isTranslating)
            state.clearAfterOriginalInsert()
            #expect(!state.isTranslating)
            #expect(state.originalTextForInsertion.isEmpty)
            #expect(!state.canCommit)
        }
    }
}
