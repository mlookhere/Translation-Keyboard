import Foundation
import SwiftUI
import KeyboardCore

struct ContentView: View {
    private let preferences: SharedReplyPreferences
    @State private var nativeLanguageCode: String
    @StateObject private var store = StoreManager()

    init() {
        let preferences = SharedReplyPreferences()
        self.preferences = preferences
        _nativeLanguageCode = State(initialValue: preferences.nativeLanguageCode())
    }

    var body: some View {
        NavigationStack {
            List {
                Section("Cloud translation") {
                    Text(store.status)
                    if store.isSubscribed {
                        Label("Subscription active", systemImage: "checkmark.circle.fill")
                        Label(store.cloudReady ? "Cloud translation ready" : "Cloud activation pending", systemImage: store.cloudReady ? "cloud.fill" : "cloud.slash")
                        Button("Manage subscription") { Task { await store.manageSubscriptions() } }
                    } else {
                        ForEach(store.products) { option in
                            Button {
                                Task { await store.purchase(option) }
                            } label: {
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(option.product.displayName)
                                    Text(option.billingText ?? option.product.displayPrice).font(.footnote).foregroundStyle(.secondary)
                                    if let trial = option.trialText { Text(trial).font(.footnote) }
                                }
                            }
                            .disabled(store.isBusy)
                        }
                    }
                    Button("Restore purchases") { Task { await store.restore() } }
                        .disabled(store.isBusy)
                    Text("Subscriptions renew automatically unless canceled through the App Store. A subscription gates cloud translation only; local language input remains available without Pro.")
                        .font(.footnote).foregroundStyle(.secondary)
                    if let privacy = configuredURL("PrivacyPolicyURL") { Link("Privacy Policy", destination: privacy) }
                    if let terms = configuredURL("TermsOfUseURL") { Link("Terms of Use", destination: terms) }
                }
                Section("Native language") {
                    if preferences.isAvailable {
                        Picker("I type in", selection: $nativeLanguageCode) {
                            ForEach(Languages.input) { language in Text(language.name).tag(language.code) }
                        }
                        .onChange(of: nativeLanguageCode) { _, code in preferences.saveNativeLanguageCode(code) }
                        Text("Incoming messages are translated into this language. The keyboard uses it as your source language.")
                            .font(.footnote).foregroundStyle(.secondary)
                    } else {
                        Text("Shared keyboard settings are unavailable. Check the App Group configuration.")
                    }
                }
                Section("Keyboard setup") {
                    Text("1. Open Settings → General → Keyboard → Keyboards.")
                    Text("2. Add ‘Translate Keyboard’.")
                    Text("3. Enable Full Access so the keyboard can reach the translation service and receive subscription/reply-language updates.")
                }
                Section("Outgoing messages") {
                    Text("Choose source and target languages inside the keyboard. Recent target languages remain one tap away.")
                    Text("Live mode inserts only stable translated phrases while the unfinished tail stays editable. Tap Finish before the chat app’s Send button, or use Review for manual insertion.")
                    Text("Long-press Latin keys for accents. Chinese uses Pinyin candidates; Korean composes Hangul locally.")
                }
                Section("Incoming messages") {
                    Text("Select or share message text and choose ‘Translate Incoming’ from the system action/share menu when the host app provides text to extensions.")
                    Text("Use or copy the translation. Tap ‘Reply in …’ to make the detected language the keyboard target for your next reply.")
                }
                Section("Privacy") {
                    Text("Provider keys stay on the backend. Message text is processed only for translation and is not persisted or logged by this codebase.")
                }
            }
            .navigationTitle("Translate Keyboard")
            .onAppear {
                nativeLanguageCode = preferences.nativeLanguageCode()
                Task { await store.refresh() }
            }
        }
    }
    private func configuredURL(_ key: String) -> URL? {
        (Bundle.main.object(forInfoDictionaryKey: key) as? String).flatMap(URL.init(string:))
    }

}
