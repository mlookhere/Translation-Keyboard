import UIKit
import UniformTypeIdentifiers
import KeyboardCore

final class ActionViewController: UIViewController {
    private let preferences = SharedReplyPreferences()
    private let translationService = ConfiguredTranslationService()
    private let sourceLabel = UILabel()
    private let statusLabel = UILabel()
    private let translationLabel = UILabel()
    private let replyButton = UIButton(type: .system)
    private let useButton = UIButton(type: .system)
    private let copyButton = UIButton(type: .system)
    private var translationTask: Task<Void, Never>?
    private var translatedText = ""
    private var detectedLanguageCode: String?

    override func viewDidLoad() {
        super.viewDidLoad()
        buildUI()
        translationTask = Task { [weak self] in await self?.loadAndTranslate() }
    }

    deinit { translationTask?.cancel() }

    private func buildUI() {
        view.backgroundColor = .systemBackground
        let scroll = UIScrollView()
        scroll.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(scroll)
        let stack = UIStackView()
        stack.axis = .vertical
        stack.spacing = 14
        stack.translatesAutoresizingMaskIntoConstraints = false
        scroll.addSubview(stack)
        NSLayoutConstraint.activate([
            scroll.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor),
            scroll.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            scroll.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor),
            stack.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor, constant: 20),
            stack.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor, constant: -20),
            stack.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor, constant: 20),
            stack.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor, constant: -20),
            stack.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor, constant: -40)
        ])

        let title = UILabel()
        title.text = "Translate incoming text"
        title.font = .preferredFont(forTextStyle: .title2)
        stack.addArrangedSubview(title)

        [sourceLabel, statusLabel, translationLabel].forEach {
            $0.numberOfLines = 0
            stack.addArrangedSubview($0)
        }
        sourceLabel.textColor = .secondaryLabel
        statusLabel.text = "Reading selected text…"
        translationLabel.font = .preferredFont(forTextStyle: .title3)

        replyButton.isHidden = true
        replyButton.addAction(UIAction { [weak self] _ in self?.saveReplyLanguage() }, for: .touchUpInside)
        stack.addArrangedSubview(replyButton)

        useButton.setTitle("Use translation", for: .normal)
        useButton.isHidden = true
        useButton.addAction(UIAction { [weak self] _ in self?.returnTranslation() }, for: .touchUpInside)
        stack.addArrangedSubview(useButton)

        copyButton.setTitle("Copy translation", for: .normal)
        copyButton.isHidden = true
        copyButton.addAction(UIAction { [weak self] _ in
            guard let self else { return }
            UIPasteboard.general.string = self.translatedText
            self.copyButton.setTitle("Copied", for: .normal)
        }, for: .touchUpInside)
        stack.addArrangedSubview(copyButton)

        let done = UIButton(type: .system)
        done.setTitle("Done", for: .normal)
        done.addAction(UIAction { [weak self] _ in self?.complete() }, for: .touchUpInside)
        stack.addArrangedSubview(done)
    }

    @MainActor
    private func loadAndTranslate() async {
        guard let text = await incomingText(), !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            statusLabel.text = "No text was provided by this app."
            return
        }
        sourceLabel.text = text
        guard preferences.isAvailable else {
            statusLabel.text = "Incoming translation is unavailable because shared app settings are not configured."
            return
        }
        statusLabel.text = "Detecting language and translating…"
        let targetCode = preferences.nativeLanguageCode()
        do {
            let result = try await translationService.translate(TranslationRequest(
                sourceText: text,
                sourceLanguage: "auto",
                targetLanguage: targetCode,
                tone: .natural,
                includeMeaningCheck: false,
                liveMode: false
            ))
            guard !Task.isCancelled else { return }
            translatedText = result.translation
            translationLabel.text = result.translation
            useButton.isHidden = false
            copyButton.isHidden = false
            let detected = Languages.targetMatching(result.detectedSourceLanguage)
            let confidence = result.confidence.map { " · \(Int($0 * 100))%" } ?? ""
            let warning = result.warning.flatMap { $0.isEmpty ? nil : "\n⚠ \($0)" } ?? ""
            statusLabel.text = "\(detected?.name ?? "Language detected")\(confidence)\(warning)"
            if let detected, detected.code != targetCode {
                detectedLanguageCode = detected.code
                replyButton.setTitle("Reply in \(detected.name)", for: .normal)
                replyButton.accessibilityHint = "Sets the keyboard target language for your next reply"
                replyButton.isHidden = false
            }
        } catch {
            guard !Task.isCancelled else { return }
            switch error as? TranslationServiceError {
            case .subscriptionRequired:
                statusLabel.text = "Pro is required for cloud translation. Open Translate Keyboard to start a trial or subscribe."
            case .quotaReached:
                statusLabel.text = "Cloud translation quota reached. Try again later."
            case .misconfigured:
                statusLabel.text = "Cloud translation is not configured correctly."
            default:
                statusLabel.text = "Translation unavailable"
            }
        }
    }

    @MainActor
    private func incomingText() async -> String? {
        for case let item as NSExtensionItem in extensionContext?.inputItems ?? [] {
            if let text = item.attributedContentText?.string, !text.isEmpty { return text }
            for provider in item.attachments ?? [] where provider.hasItemConformingToTypeIdentifier(UTType.text.identifier) {
                if let text = await text(from: provider) { return text }
            }
        }
        return nil
    }

    private func text(from provider: NSItemProvider) async -> String? {
        await withCheckedContinuation { continuation in
            provider.loadItem(forTypeIdentifier: UTType.text.identifier, options: nil) { item, _ in
                let value: String?
                switch item {
                case let text as String: value = text
                case let text as NSAttributedString: value = text.string
                case let data as Data: value = String(data: data, encoding: .utf8)
                default: value = nil
                }
                continuation.resume(returning: value)
            }
        }
    }

    private func returnTranslation() {
        guard !translatedText.isEmpty else { return }
        let item = NSExtensionItem()
        item.attributedContentText = NSAttributedString(string: translatedText)
        complete([item])
    }

    private func saveReplyLanguage() {
        guard let detectedLanguageCode else { return }
        guard preferences.saveReplyTargetSuggestion(detectedLanguageCode) else {
            statusLabel.text = "Could not share the reply language with the keyboard."
            replyButton.isEnabled = false
            return
        }
        complete()
    }

    private func complete(_ items: [NSExtensionItem]? = nil) {
        translationTask?.cancel()
        extensionContext?.completeRequest(returningItems: items)
    }
}
