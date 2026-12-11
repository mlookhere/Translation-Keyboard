import Foundation

public enum LiveInsertionOperation: Sendable, Equatable {
    case none
    case append
    case replace
}

public struct LiveInsertionPlan: Sendable, Equatable {
    public let operation: LiveInsertionOperation
    public let oldText: String
    public let newText: String
    public let committedSourceText: String
    public let committedTranslation: String

    public static let none = LiveInsertionPlan(
        operation: .none,
        oldText: "",
        newText: "",
        committedSourceText: "",
        committedTranslation: ""
    )
}

public struct LiveInsertionTracker: Sendable, Equatable {
    public private(set) var committedSourceText = ""
    public private(set) var committedTranslation = ""

    public init() {}

    public var hasCommittedText: Bool { !committedTranslation.isEmpty }

    public func sourceStillValid(_ sourceText: String) -> Bool {
        committedSourceText.isEmpty || sourceText.hasPrefix(committedSourceText)
    }

    public func plan(sourceText: String, translation: String, stableSourceText: String, stableTranslation: String) -> LiveInsertionPlan {
        guard !stableSourceText.isEmpty,
              !stableTranslation.isEmpty,
              sourceText.hasPrefix(stableSourceText),
              translation.hasPrefix(stableTranslation) else { return .none }
        return planReplacement(sourceText: stableSourceText, translation: stableTranslation)
    }

    public func finalPlan(sourceText: String, translation: String) -> LiveInsertionPlan {
        guard !translation.isEmpty else { return .none }
        return planReplacement(sourceText: sourceText, translation: translation)
    }

    public mutating func accept(_ plan: LiveInsertionPlan) {
        guard plan.operation != .none else { return }
        committedSourceText = plan.committedSourceText
        committedTranslation = plan.committedTranslation
    }

    public mutating func reset() {
        committedSourceText = ""
        committedTranslation = ""
    }

    private func planReplacement(sourceText: String, translation: String) -> LiveInsertionPlan {
        if sourceText == committedSourceText, translation == committedTranslation { return .none }
        if sourceText.hasPrefix(committedSourceText), translation.hasPrefix(committedTranslation) {
            let delta = String(translation.dropFirst(committedTranslation.count))
            guard !delta.isEmpty else { return .none }
            return LiveInsertionPlan(
                operation: .append,
                oldText: committedTranslation,
                newText: delta,
                committedSourceText: sourceText,
                committedTranslation: translation
            )
        }
        return LiveInsertionPlan(
            operation: .replace,
            oldText: committedTranslation,
            newText: translation,
            committedSourceText: sourceText,
            committedTranslation: translation
        )
    }
}
