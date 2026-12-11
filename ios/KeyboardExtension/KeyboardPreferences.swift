import Foundation
import KeyboardCore

struct KeyboardPreferenceSnapshot {
    let sourceCode: String
    let targetCode: String
    let tone: TranslationTone
    let mode: TranslationMode
    let recentTargetCodes: [String]
}

final class KeyboardPreferences {
    private enum Key {
        static let source = "sourceLanguage"
        static let target = "targetLanguage"
        static let tone = "translationTone"
        static let mode = "translationMode"
        static let recentTargets = "recentTargets"
    }

    private let defaults: UserDefaults
    private let shared: SharedReplyPreferences

    init(defaults: UserDefaults = .standard, shared: SharedReplyPreferences = SharedReplyPreferences()) {
        self.defaults = defaults
        self.shared = shared
    }

    func load() -> KeyboardPreferenceSnapshot {
        KeyboardPreferenceSnapshot(
            sourceCode: defaults.string(forKey: Key.source) ?? shared.nativeLanguageCode(),
            targetCode: defaults.string(forKey: Key.target) ?? "ko",
            tone: TranslationTone(rawValue: defaults.string(forKey: Key.tone) ?? "") ?? .natural,
            mode: TranslationMode(rawValue: defaults.string(forKey: Key.mode) ?? "") ?? .live,
            recentTargetCodes: defaults.stringArray(forKey: Key.recentTargets) ?? []
        )
    }

    func save(source: Language, target: Language, tone: TranslationTone, mode: TranslationMode, recentTargets: [Language]) {
        defaults.set(source.code, forKey: Key.source)
        shared.saveNativeLanguageCode(source.code)
        defaults.set(target.code, forKey: Key.target)
        defaults.set(tone.rawValue, forKey: Key.tone)
        defaults.set(mode.rawValue, forKey: Key.mode)
        defaults.set(recentTargets.map(\.code), forKey: Key.recentTargets)
    }

    func currentSourceCode() -> String { shared.nativeLanguageCode() }

    func consumeReplyTargetSuggestion() -> String? { shared.consumeReplyTargetSuggestion() }
}
