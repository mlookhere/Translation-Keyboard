import Foundation

public struct HangulComposer: Sendable {
    private static let initials = ["ㄱ","ㄲ","ㄴ","ㄷ","ㄸ","ㄹ","ㅁ","ㅂ","ㅃ","ㅅ","ㅆ","ㅇ","ㅈ","ㅉ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"]
    private static let vowels = ["ㅏ","ㅐ","ㅑ","ㅒ","ㅓ","ㅔ","ㅕ","ㅖ","ㅗ","ㅘ","ㅙ","ㅚ","ㅛ","ㅜ","ㅝ","ㅞ","ㅟ","ㅠ","ㅡ","ㅢ","ㅣ"]
    private static let finals = ["","ㄱ","ㄲ","ㄳ","ㄴ","ㄵ","ㄶ","ㄷ","ㄹ","ㄺ","ㄻ","ㄼ","ㄽ","ㄾ","ㄿ","ㅀ","ㅁ","ㅂ","ㅄ","ㅅ","ㅆ","ㅇ","ㅈ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"]

    private static let doubleInitial: [String: String] = ["ㄱㄱ":"ㄲ", "ㄷㄷ":"ㄸ", "ㅂㅂ":"ㅃ", "ㅅㅅ":"ㅆ", "ㅈㅈ":"ㅉ"]
    private static let splitInitial: [String: String] = ["ㄲ":"ㄱ", "ㄸ":"ㄷ", "ㅃ":"ㅂ", "ㅆ":"ㅅ", "ㅉ":"ㅈ"]
    private static let compoundVowel: [String: String] = ["ㅗㅏ":"ㅘ", "ㅗㅐ":"ㅙ", "ㅗㅣ":"ㅚ", "ㅜㅓ":"ㅝ", "ㅜㅔ":"ㅞ", "ㅜㅣ":"ㅟ", "ㅡㅣ":"ㅢ"]
    private static let splitVowel: [String: String] = ["ㅘ":"ㅗ", "ㅙ":"ㅗ", "ㅚ":"ㅗ", "ㅝ":"ㅜ", "ㅞ":"ㅜ", "ㅟ":"ㅜ", "ㅢ":"ㅡ"]
    private static let compoundFinal: [String: String] = ["ㄱㅅ":"ㄳ", "ㄴㅈ":"ㄵ", "ㄴㅎ":"ㄶ", "ㄹㄱ":"ㄺ", "ㄹㅁ":"ㄻ", "ㄹㅂ":"ㄼ", "ㄹㅅ":"ㄽ", "ㄹㅌ":"ㄾ", "ㄹㅍ":"ㄿ", "ㄹㅎ":"ㅀ", "ㅂㅅ":"ㅄ"]
    private static let splitFinal: [String: (String, String)] = [
        "ㄳ":("ㄱ","ㅅ"), "ㄵ":("ㄴ","ㅈ"), "ㄶ":("ㄴ","ㅎ"), "ㄺ":("ㄹ","ㄱ"), "ㄻ":("ㄹ","ㅁ"),
        "ㄼ":("ㄹ","ㅂ"), "ㄽ":("ㄹ","ㅅ"), "ㄾ":("ㄹ","ㅌ"), "ㄿ":("ㄹ","ㅍ"), "ㅀ":("ㄹ","ㅎ"), "ㅄ":("ㅂ","ㅅ")
    ]

    private var committed = ""
    private var initial: String?
    private var vowel: String?
    private var final: String?

    public init() {}

    public var text: String { committed + renderedCurrent }

    public mutating func reset() {
        committed = ""
        initial = nil
        vowel = nil
        final = nil
    }

    public mutating func appendLiteral(_ value: String) {
        commitCurrent()
        committed += value
    }

    public mutating func input(_ jamo: String) {
        if Self.vowels.contains(jamo) {
            inputVowel(jamo)
        } else {
            inputConsonant(jamo)
        }
    }

    public mutating func backspace() {
        if let final {
            if let pair = Self.splitFinal[final] {
                self.final = pair.0
            } else {
                self.final = nil
            }
            return
        }
        if let vowel {
            self.vowel = Self.splitVowel[vowel]
            if self.vowel == nil { self.vowel = nil }
            return
        }
        if let initial {
            self.initial = Self.splitInitial[initial]
            if self.initial == nil { self.initial = nil }
            return
        }
        if !committed.isEmpty { committed.removeLast() }
    }

    private mutating func inputConsonant(_ consonant: String) {
        guard initial != nil else {
            initial = consonant
            return
        }

        guard vowel != nil else {
            if let combined = Self.doubleInitial[(initial ?? "") + consonant] {
                initial = combined
            } else {
                commitCurrent()
                initial = consonant
            }
            return
        }

        guard final == nil else {
            if let combined = Self.compoundFinal[(final ?? "") + consonant] {
                final = combined
            } else {
                commitCurrent()
                initial = consonant
            }
            return
        }

        if Self.finals.contains(consonant) {
            final = consonant
        } else {
            commitCurrent()
            initial = consonant
        }
    }

    private mutating func inputVowel(_ newVowel: String) {
        guard initial != nil else {
            commitCurrent()
            committed += newVowel
            return
        }

        guard let currentVowel = vowel else {
            vowel = newVowel
            return
        }

        guard let currentFinal = final else {
            if let combined = Self.compoundVowel[currentVowel + newVowel] {
                vowel = combined
            } else {
                commitCurrent()
                committed += newVowel
            }
            return
        }

        if let split = Self.splitFinal[currentFinal] {
            final = split.0
            commitCurrent()
            initial = split.1
            vowel = newVowel
        } else {
            final = nil
            commitCurrent()
            initial = currentFinal
            vowel = newVowel
        }
    }

    private var renderedCurrent: String {
        guard let initial else { return "" }
        guard let vowel else { return initial }
        guard let l = Self.initials.firstIndex(of: initial), let v = Self.vowels.firstIndex(of: vowel) else {
            return initial + vowel + (final ?? "")
        }
        let t = final.flatMap { Self.finals.firstIndex(of: $0) } ?? 0
        let scalar = 0xAC00 + ((l * 21) + v) * 28 + t
        return UnicodeScalar(scalar).map(String.init) ?? initial + vowel + (final ?? "")
    }

    private mutating func commitCurrent() {
        committed += renderedCurrent
        initial = nil
        vowel = nil
        final = nil
    }
}
