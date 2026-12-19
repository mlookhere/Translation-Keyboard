import Foundation

public enum KeyboardPage: Sendable { case letters, numbers, symbols }

public struct KeySpec: Sendable, Equatable {
    public let value: String
    public let alternates: [String]
    public init(_ value: String, alternates: [String] = []) {
        self.value = value
        self.alternates = alternates
    }
}

public enum KeyboardLayouts {
    private static let genericAlternates: [String: [String]] = [
        "a": ["á","à","â","ä","ã","å","æ"], "c": ["ç"],
        "e": ["é","è","ê","ë"], "i": ["í","ì","î","ï"], "n": ["ñ"],
        "o": ["ó","ò","ô","ö","õ","ø","œ"], "s": ["ß","ş"],
        "u": ["ú","ù","û","ü"], "y": ["ý","ÿ"], "g": ["ğ"]
    ]

    private static let localeAlternates: [String: [String: [String]]] = [
        "es": ["a":["á"],"e":["é"],"i":["í"],"o":["ó"],"u":["ú","ü"],"n":["ñ"]],
        "pt": ["a":["á","à","â","ã"],"c":["ç"],"e":["é","ê"],"i":["í"],"o":["ó","ô","õ"],"u":["ú"]],
        "fr": ["a":["à","â","ä","æ"],"c":["ç"],"e":["é","è","ê","ë"],"i":["î","ï"],"o":["ô","ö","œ"],"u":["ù","û","ü"],"y":["ÿ"]],
        "de": ["a":["ä"],"o":["ö"],"u":["ü"],"s":["ß"]],
        "it": ["a":["à"],"e":["è","é"],"i":["ì"],"o":["ò"],"u":["ù"]],
        "tr": ["c":["ç"],"g":["ğ"],"i":["ı","İ"],"o":["ö"],"s":["ş"],"u":["ü"]],
        "vi": [
            "a":["á","à","ả","ã","ạ","ă","ắ","ằ","ẳ","ẵ","ặ","â","ấ","ầ","ẩ","ẫ","ậ"], "d":["đ"],
            "e":["é","è","ẻ","ẽ","ẹ","ê","ế","ề","ể","ễ","ệ"], "i":["í","ì","ỉ","ĩ","ị"],
            "o":["ó","ò","ỏ","õ","ọ","ô","ố","ồ","ổ","ỗ","ộ","ơ","ớ","ờ","ở","ỡ","ợ"],
            "u":["ú","ù","ủ","ũ","ụ","ư","ứ","ừ","ử","ữ","ự"], "y":["ý","ỳ","ỷ","ỹ","ỵ"]
        ]
    ]

    public static func rows(language: Language, page: KeyboardPage, shifted: Bool) -> [[KeySpec]] {
        switch page {
        case .numbers:
            return [
                Array("1234567890").map { KeySpec(String($0)) },
                ["-","/",":",";","(",")","$","&","@","\""].map { KeySpec($0) },
                ["#+=",".",",","?","!","'"].map { KeySpec($0) }
            ]
        case .symbols:
            return [
                ["[","]","{","}","#","%","^","*","+","="].map { KeySpec($0) },
                ["_","\\","|","~","<",">","€","£","¥","•"].map { KeySpec($0) },
                ["123",".",",","?","!","'"].map { KeySpec($0) }
            ]
        case .letters: break
        }

        let raw: [[String]]
        switch language.input {
        case .hangul:
            raw = shifted ? [
                ["ㅃ","ㅉ","ㄸ","ㄲ","ㅆ","ㅛ","ㅕ","ㅑ","ㅒ","ㅖ"],
                ["ㅁ","ㄴ","ㅇ","ㄹ","ㅎ","ㅗ","ㅓ","ㅏ","ㅣ"],
                ["ㅋ","ㅌ","ㅊ","ㅍ","ㅠ","ㅜ","ㅡ"]
            ] : [
                ["ㅂ","ㅈ","ㄷ","ㄱ","ㅅ","ㅛ","ㅕ","ㅑ","ㅐ","ㅔ"],
                ["ㅁ","ㄴ","ㅇ","ㄹ","ㅎ","ㅗ","ㅓ","ㅏ","ㅣ"],
                ["ㅋ","ㅌ","ㅊ","ㅍ","ㅠ","ㅜ","ㅡ"]
            ]
        case .cyrillic:
            raw = [Array("йцукенгшщзхъ").map(String.init), Array("фывапролджэ").map(String.init), Array("ячсмитьбю").map(String.init)]
        default:
            raw = latinRows(code: language.code)
        }

        return raw.map { row in row.map { value in
            let rendered = shifted && [.latin, .cyrillic, .pinyin].contains(language.input) ? shiftedValue(code: language.code, value: value) : value
            let alts = alternates(code: language.code, value: value).map { shifted ? shiftedValue(code: language.code, value: $0) : $0 }
            return KeySpec(rendered, alternates: alts)
        } }
    }

    private static func latinRows(code: String) -> [[String]] {
        switch code {
        case "fr": return [Array("azertyuiop").map(String.init), Array("qsdfghjklm").map(String.init), Array("wxcvbn").map(String.init)]
        case "de": return [Array("qwertzuiopü").map(String.init), Array("asdfghjklöä").map(String.init), Array("yxcvbnmß").map(String.init)]
        case "es": return [Array("qwertyuiop").map(String.init), Array("asdfghjklñ").map(String.init), Array("zxcvbnm").map(String.init)]
        case "tr": return [Array("qwertyuıopğü").map(String.init), Array("asdfghjklşi").map(String.init), Array("zxcvbnmöç").map(String.init)]
        default: return [Array("qwertyuiop").map(String.init), Array("asdfghjkl").map(String.init), Array("zxcvbnm").map(String.init)]
        }
    }

    private static func shiftedValue(code: String, value: String) -> String {
        if code == "tr" {
            if value == "i" { return "İ" }
            if value == "ı" { return "I" }
        }
        if code == "de", value == "ß" { return "ẞ" }
        return value.uppercased()
    }

    private static func alternates(code: String, value: String) -> [String] {
        let key = value.lowercased()
        return localeAlternates[code]?[key] ?? genericAlternates[key] ?? []
    }
}


/// Preferred geometry; the host may impose a smaller viewport.
public struct KeyboardLayoutMetrics: Equatable, Sendable {
    public let preferredHeight: Double
    public let rowSpacing: Double
    public let candidateHeight: Double

    public init(compactHeight: Bool) {
        preferredHeight = compactHeight ? 300 : 400
        rowSpacing = compactHeight ? 3 : 5
        candidateHeight = compactHeight ? 36 : 38
    }
}
