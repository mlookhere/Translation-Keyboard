import Foundation
import Testing
@testable import KeyboardCore

@Test func pinyinRanksCommonCandidates() {
    let provider = BundledPinyinCandidateProvider()
    #expect(provider.candidates(for: "ni").first == "你")
    #expect(provider.candidates(for: "hao").first == "好")
    #expect(provider.candidates(for: "nihao").first == "你好")
    #expect(provider.candidates(for: "zhongguo").first == "中国")
    #expect(provider.candidates(for: "jintian").first == "今天")
}

@Test func pinyinSegmentsCommonPhrase() {
    let provider = BundledPinyinCandidateProvider()
    #expect(provider.candidates(for: "woxiangqu").first == "我想去")
}

@Test func pinyinNormalizesApostrophesAndSpaces() {
    let lines = ["xian\t西安", "nihao\t你好"]
    let provider = PinyinLexicon(lines: lines)
    #expect(provider.candidates(for: "xi'an").first == "西安")
    #expect(provider.candidates(for: "ni hao").first == "你好")
}

@Test func spanishLayoutIncludesEnye() {
    let language = Languages.inputByCode("es")!
    let rows = KeyboardLayouts.rows(language: language, page: .letters, shifted: false)
    #expect(rows.flatMap { $0 }.contains { $0.value == "ñ" })
}

@Test func germanLayoutUsesQwertz() {
    let language = Languages.inputByCode("de")!
    let firstRow = KeyboardLayouts.rows(language: language, page: .letters, shifted: false)[0].map(\.value).joined()
    #expect(firstRow.hasPrefix("qwertz"))
}


@Test func vietnameseLayoutIncludesCombinedToneMarks() {
    let language = Languages.inputByCode("vi")!
    let rows = KeyboardLayouts.rows(language: language, page: .letters, shifted: false)
    let keys = rows.flatMap { $0 }
    #expect(keys.first { $0.value == "a" }?.alternates.contains("ắ") == true)
    #expect(keys.first { $0.value == "e" }?.alternates.contains("ệ") == true)
    #expect(keys.first { $0.value == "o" }?.alternates.contains("ợ") == true)
}

@Test func exactPinyinMatchOutranksSegmentation() {
    let lexicon = PinyinLexicon(lines: ["wei\t为", "xin\t新", "weixin\t威信 违心"])
    #expect(lexicon.candidates(for: "weixin").first == "威信")
}

@Test func bundledChatSupplementCoversCommonMessagingTerms() {
    let lexicon = BundledPinyinCandidateProvider()
    #expect(lexicon.candidates(for: "weixin").first == "微信")
    #expect(lexicon.candidates(for: "douyin").first == "抖音")
    #expect(lexicon.candidates(for: "pengyouquan").first == "朋友圈")
}

@Test func matchesRegionalDetectedLanguagesToSupportedTargets() {
    #expect(Languages.targetMatching("ko-KR")?.code == "ko")
    #expect(Languages.targetMatching("zh-CN")?.code == "zh-Hans")
    #expect(Languages.targetMatching("pt_BR")?.code == "pt")
    #expect(Languages.targetMatching("tl-PH")?.code == "fil")
    #expect(Languages.targetMatching("nb-NO")?.code == "no")
    #expect(Languages.targetMatching("zh-Hant") == nil)
}

@Test func sharedReplyPreferencesRoundTripSuggestion() {
    let suite = "KeyboardCoreTests.\(UUID().uuidString)"
    let defaults = UserDefaults(suiteName: suite)!
    defer { defaults.removePersistentDomain(forName: suite) }
    let preferences = SharedReplyPreferences(defaults: defaults)
    #expect(preferences.isAvailable)
    preferences.saveNativeLanguageCode("es")
    preferences.saveReplyTargetSuggestion("ko")
    #expect(preferences.nativeLanguageCode() == "es")
    #expect(preferences.consumeReplyTargetSuggestion() == "ko")
    #expect(preferences.consumeReplyTargetSuggestion() == nil)
}

@Test func sharedReplyPreferencesFailClosedWithoutSharedStore() {
    let preferences = SharedReplyPreferences(defaults: nil)
    #expect(preferences.isAvailable == false)
    #expect(preferences.nativeLanguageCode() == "en")
    #expect(preferences.saveReplyTargetSuggestion("ko") == false)
    #expect(preferences.consumeReplyTargetSuggestion() == nil)
}

@Test func localeAwareShiftPreservesSingleCorrectKeys() {
    let turkish = Languages.inputByCode("tr")!
    let trKeys = KeyboardLayouts.rows(language: turkish, page: .letters, shifted: true).flatMap { $0 }
    #expect(trKeys.contains { $0.value == "İ" })
    #expect(trKeys.contains { $0.value == "I" })

    let german = Languages.inputByCode("de")!
    let deKeys = KeyboardLayouts.rows(language: german, page: .letters, shifted: true).flatMap { $0 }
    #expect(deKeys.contains { $0.value == "ẞ" })
    #expect(!deKeys.contains { $0.value == "SS" })
}


@Test func keyboardLayoutUsesSmallerPreferredHeightInCompactTraits() {
    let regular = KeyboardLayoutMetrics(compactHeight: false)
    let compact = KeyboardLayoutMetrics(compactHeight: true)
    #expect(regular.preferredHeight == 400)
    #expect(compact.preferredHeight == 300)
    #expect(compact.rowSpacing < regular.rowSpacing)
    #expect(compact.candidateHeight < regular.candidateHeight)
    #expect(compact.candidateHeight >= 36)
    #expect(regular.candidateHeight >= 36)
}
