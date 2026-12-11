import UIKit
import KeyboardCore

final class LiveTextHost {
    private var documentIdentifier: UUID?

    func reset() {
        documentIdentifier = nil
    }

    func apply(_ plan: LiveInsertionPlan, to proxy: any UITextDocumentProxy) -> Bool {
        guard plan.operation != .none else { return true }
        guard prepare(proxy) else { return false }

        switch plan.operation {
        case .none:
            return true
        case .append:
            guard matchesTail(plan.oldText, proxy: proxy) else { return false }
            proxy.insertText(plan.newText)
            return true
        case .replace:
            guard replace(plan.oldText, with: plan.newText, proxy: proxy) else { return false }
            return true
        }
    }

    func remove(_ text: String, from proxy: any UITextDocumentProxy) -> Bool {
        guard !text.isEmpty else { return true }
        guard prepare(proxy), replace(text, with: "", proxy: proxy) else { return false }
        return true
    }

    func stillMatches(_ text: String, proxy: any UITextDocumentProxy) -> Bool {
        guard !text.isEmpty, prepare(proxy) else { return text.isEmpty }
        return matchesTail(text, proxy: proxy)
    }

    private func prepare(_ proxy: any UITextDocumentProxy) -> Bool {
        if let selected = proxy.selectedText, !selected.isEmpty { return false }
        guard proxy.documentContextBeforeInput != nil else { return false }
        let current = proxy.documentIdentifier
        if let documentIdentifier { return documentIdentifier == current }
        documentIdentifier = current
        return true
    }

    private func matchesTail(_ text: String, proxy: any UITextDocumentProxy) -> Bool {
        guard !text.isEmpty else { return true }
        guard let context = proxy.documentContextBeforeInput else { return false }
        return context.hasSuffix(text)
    }

    private func replace(_ oldText: String, with newText: String, proxy: any UITextDocumentProxy) -> Bool {
        if !oldText.isEmpty {
            guard let context = proxy.documentContextBeforeInput, context.hasSuffix(oldText) else { return false }
            for _ in oldText { proxy.deleteBackward() }
        }
        if !newText.isEmpty { proxy.insertText(newText) }
        return true
    }
}
