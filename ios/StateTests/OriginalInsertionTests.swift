import Foundation
import Testing
import KeyboardCore
@testable import KeyboardExtensionState

private struct UnavailableClient: TranslationClient {
    func translate(_ request: TranslationRequest) async throws -> TranslationResult {
        throw TranslationServiceError.unavailable
    }
}

@MainActor
struct OriginalInsertionTests {
    private func withState(source: String = "en", _ run: (KeyboardState) -> Void) {
        let suite = "OriginalInsertionTests." + UUID().uuidString
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        defaults.set(source, forKey: "sourceLanguage")
        let state = KeyboardState(
            translationService: UnavailableClient(),
            pinyinProvider: PinyinLexicon(lines: ["ni\t你 尼"]),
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
