import Foundation

public protocol PinyinCandidateProvider: Sendable {
    func candidates(for pinyin: String) -> [String]
}

public struct BundledPinyinCandidateProvider: PinyinCandidateProvider {
    private let lexicon: PinyinLexicon

    public init() {
        let lines: [String]
        if let url = Bundle.module.url(forResource: "pinyin_lexicon", withExtension: "tsv"),
           let text = try? String(contentsOf: url, encoding: .utf8) {
            lines = text.components(separatedBy: .newlines)
        } else {
            lines = []
        }
        lexicon = PinyinLexicon(lines: lines)
    }

    public func candidates(for pinyin: String) -> [String] { lexicon.candidates(for: pinyin) }
}

public struct PinyinLexicon: PinyinCandidateProvider, Sendable {
    private let entries: [String: [String]]

    public init(lines: [String]) {
        var parsed: [String: [String]] = [:]
        for line in lines {
            let trimmed = line.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !trimmed.isEmpty, !trimmed.hasPrefix("#") else { continue }
            let parts = trimmed.split(separator: "\t", maxSplits: 1).map(String.init)
            guard parts.count == 2 else { continue }
            let key = Self.normalize(parts[0])
            let values = parts[1].split(separator: " ").map(String.init)
            if !key.isEmpty, !values.isEmpty { parsed[key] = values }
        }
        entries = parsed
    }

    public func candidates(for pinyin: String) -> [String] {
        let key = Self.normalize(pinyin)
        guard !key.isEmpty else { return [] }
        let exact = entries[key] ?? []
        if !exact.isEmpty { return Array(exact.prefix(8)) }
        let segmented = segment(key)
        return segmented.isEmpty ? [] : [segmented]
    }

    private func segment(_ input: String) -> String {
        struct Path { let index: Int; let text: String; let score: Int }
        var beam = [Path(index: 0, text: "", score: 0)]
        while !beam.isEmpty {
            if let finished = beam.filter({ $0.index == input.count }).max(by: { $0.score < $1.score }) { return finished.text }
            var next: [Path] = []
            for path in beam {
                let start = input.index(input.startIndex, offsetBy: path.index)
                let maxLength = min(12, input.count - path.index)
                guard maxLength > 0 else { continue }
                for length in 1...maxLength {
                    let end = input.index(start, offsetBy: length)
                    let token = String(input[start..<end])
                    guard let candidate = entries[token]?.first else { continue }
                    next.append(Path(index: path.index + length, text: path.text + candidate, score: path.score + length * length))
                }
            }
            beam = Array(next.sorted { $0.score > $1.score }.prefix(12))
        }
        return ""
    }

    private static func normalize(_ value: String) -> String {
        value.lowercased().replacingOccurrences(of: " ", with: "").replacingOccurrences(of: "'", with: "")
    }
}
