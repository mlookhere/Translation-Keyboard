import Foundation

public enum TranslationTone: String, Codable, Sendable, CaseIterable {
    case natural, casual, formal
}

public enum TranslationMode: String, Codable, Sendable, CaseIterable {
    case live, review
}

public struct TranslationContext: Codable, Sendable, Equatable {
    public let previousSource: String
    public let previousTranslation: String

    public init(previousSource: String, previousTranslation: String) {
        self.previousSource = previousSource
        self.previousTranslation = previousTranslation
    }
}

public struct TranslationRequest: Codable, Sendable, Equatable {
    public let sourceText: String
    public let sourceLanguage: String
    public let targetLanguage: String
    public let tone: TranslationTone
    public let includeMeaningCheck: Bool
    public let liveMode: Bool
    public let context: TranslationContext?

    public init(
        sourceText: String,
        sourceLanguage: String,
        targetLanguage: String,
        tone: TranslationTone = .natural,
        includeMeaningCheck: Bool = true,
        liveMode: Bool = false,
        context: TranslationContext? = nil
    ) {
        self.sourceText = sourceText
        self.sourceLanguage = sourceLanguage
        self.targetLanguage = targetLanguage
        self.tone = tone
        self.includeMeaningCheck = includeMeaningCheck
        self.liveMode = liveMode
        self.context = context
    }
}

public struct TranslationResult: Codable, Sendable, Equatable {
    public let translation: String
    public let stableSourceText: String
    public let stableTranslation: String
    public let detectedSourceLanguage: String
    public let meaningCheck: String?
    public let confidence: Double?
    public let warning: String?

    public init(
        translation: String,
        stableSourceText: String = "",
        stableTranslation: String = "",
        detectedSourceLanguage: String = "und",
        meaningCheck: String?,
        confidence: Double?,
        warning: String? = nil
    ) {
        self.translation = translation
        self.stableSourceText = stableSourceText
        self.stableTranslation = stableTranslation
        self.detectedSourceLanguage = detectedSourceLanguage
        self.meaningCheck = meaningCheck
        self.confidence = confidence
        self.warning = warning
    }
}


public enum TranslationServiceError: Error, Sendable, Equatable {
    case subscriptionRequired
    case quotaReached
    case unavailable
    case misconfigured
}

public protocol TranslationClient: Sendable {
    func translate(_ request: TranslationRequest) async throws -> TranslationResult
}
