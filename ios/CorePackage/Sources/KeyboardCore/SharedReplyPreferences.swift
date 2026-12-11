import Foundation

public enum AppGroup {
    public static func identifier(in bundle: Bundle = .main) -> String? {
        (bundle.object(forInfoDictionaryKey: "AppGroupIdentifier") as? String)?.nonEmpty
    }
}

public final class SharedReplyPreferences {
    private enum Key {
        static let nativeLanguage = "nativeLanguage"
        static let suggestedReplyTarget = "suggestedReplyTarget"
    }

    private let defaults: UserDefaults?

    public init(suiteName: String? = AppGroup.identifier()) {
        defaults = suiteName.flatMap { UserDefaults(suiteName: $0) }
    }

    public init(defaults: UserDefaults?) {
        self.defaults = defaults
    }

    public var isAvailable: Bool { defaults != nil }

    public func nativeLanguageCode() -> String {
        defaults?.string(forKey: Key.nativeLanguage)?.nonEmpty ?? "en"
    }

    @discardableResult
    public func saveNativeLanguageCode(_ code: String) -> Bool {
        guard let defaults else { return false }
        defaults.set(code, forKey: Key.nativeLanguage)
        return true
    }

    public func consumeReplyTargetSuggestion() -> String? {
        guard let defaults, let code = defaults.string(forKey: Key.suggestedReplyTarget)?.nonEmpty else { return nil }
        defaults.removeObject(forKey: Key.suggestedReplyTarget)
        return code
    }

    @discardableResult
    public func saveReplyTargetSuggestion(_ code: String) -> Bool {
        guard let defaults else { return false }
        defaults.set(code, forKey: Key.suggestedReplyTarget)
        return true
    }
}

private extension String {
    var nonEmpty: String? { isEmpty ? nil : self }
}
