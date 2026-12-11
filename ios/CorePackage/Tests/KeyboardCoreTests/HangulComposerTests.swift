import Testing
@testable import KeyboardCore

@Test func composesHanguk() {
    var c = HangulComposer()
    for key in ["ㅎ","ㅏ","ㄴ","ㄱ","ㅜ","ㄱ"] { c.input(key) }
    #expect(c.text == "한국")
}

@Test func movesFinalToNextSyllableWhenVowelArrives() {
    var c = HangulComposer()
    for key in ["ㅎ","ㅏ","ㄴ","ㄱ","ㅜ","ㄱ","ㅇ","ㅓ"] { c.input(key) }
    #expect(c.text == "한국어")
}

@Test func composesCompoundVowel() {
    var c = HangulComposer()
    for key in ["ㄱ","ㅗ","ㅏ"] { c.input(key) }
    #expect(c.text == "과")
}

@Test func backspaceDecomposesSyllable() {
    var c = HangulComposer()
    for key in ["ㅎ","ㅏ","ㄴ"] { c.input(key) }
    #expect(c.text == "한")
    c.backspace()
    #expect(c.text == "하")
}
