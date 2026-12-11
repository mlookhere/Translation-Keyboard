import Foundation

public enum InputKind: String, Codable, Sendable {
    case latin, cyrillic, hangul, pinyin
}

public struct Language: Hashable, Codable, Sendable, Identifiable {
    public let code: String
    public let name: String
    public let short: String
    public let input: InputKind?

    public var id: String { code }

    public init(code: String, name: String, short: String, input: InputKind? = nil) {
        self.code = code
        self.name = name
        self.short = short
        self.input = input
    }
}

public enum Languages {
    public static let input: [Language] = [
        .init(code: "en", name: "English", short: "EN", input: .latin),
        .init(code: "es", name: "Spanish", short: "ES", input: .latin),
        .init(code: "pt", name: "Portuguese", short: "PT", input: .latin),
        .init(code: "fr", name: "French", short: "FR", input: .latin),
        .init(code: "de", name: "German", short: "DE", input: .latin),
        .init(code: "it", name: "Italian", short: "IT", input: .latin),
        .init(code: "id", name: "Indonesian", short: "ID", input: .latin),
        .init(code: "tr", name: "Turkish", short: "TR", input: .latin),
        .init(code: "vi", name: "Vietnamese", short: "VI", input: .latin),
        .init(code: "ru", name: "Russian", short: "RU", input: .cyrillic),
        .init(code: "ko", name: "Korean", short: "KO", input: .hangul),
        .init(code: "zh-Hans", name: "Chinese (Simplified)", short: "中", input: .pinyin)
    ]

    public static let targets: [Language] = input + [
        .init(code: "ja", name: "Japanese", short: "JA"),
        .init(code: "ar", name: "Arabic", short: "AR"),
        .init(code: "hi", name: "Hindi", short: "HI"),
        .init(code: "bn", name: "Bengali", short: "BN"),
        .init(code: "ur", name: "Urdu", short: "UR"),
        .init(code: "fa", name: "Persian", short: "FA"),
        .init(code: "th", name: "Thai", short: "TH"),
        .init(code: "fil", name: "Filipino", short: "FIL"),
        .init(code: "ms", name: "Malay", short: "MS"),
        .init(code: "nl", name: "Dutch", short: "NL"),
        .init(code: "pl", name: "Polish", short: "PL"),
        .init(code: "uk", name: "Ukrainian", short: "UK"),
        .init(code: "he", name: "Hebrew", short: "HE"),
        .init(code: "sw", name: "Swahili", short: "SW"),
        .init(code: "ro", name: "Romanian", short: "RO"),
        .init(code: "el", name: "Greek", short: "EL"),
        .init(code: "cs", name: "Czech", short: "CS"),
        .init(code: "sv", name: "Swedish", short: "SV"),
        .init(code: "no", name: "Norwegian", short: "NO"),
        .init(code: "da", name: "Danish", short: "DA"),
        .init(code: "fi", name: "Finnish", short: "FI")
    ]

    public static func byCode(_ code: String) -> Language? { targets.first { $0.code == code } }
    public static func inputByCode(_ code: String) -> Language? { input.first { $0.code == code } }

    public static func targetMatching(_ code: String) -> Language? {
        let normalized = code.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: "_", with: "-")
        if let exact = targets.first(where: { $0.code.caseInsensitiveCompare(normalized) == .orderedSame }) { return exact }
        let base = normalized.split(separator: "-").first.map(String.init)?.lowercased() ?? ""
        if base == "zh" {
            let lower = normalized.lowercased()
            if lower.contains("hant") || lower.hasPrefix("zh-tw") || lower.hasPrefix("zh-hk") || lower.hasPrefix("zh-mo") { return nil }
            return targets.first { $0.code == "zh-Hans" }
        }
        let aliases = ["tl": "fil", "nb": "no", "nn": "no", "iw": "he", "in": "id"]
        let targetBase = aliases[base] ?? base
        return targets.first { $0.code.split(separator: "-").first.map(String.init)?.lowercased() == targetBase }
    }
}
