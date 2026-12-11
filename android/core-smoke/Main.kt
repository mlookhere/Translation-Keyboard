import com.example.translatekeyboard.core.HangulComposer
import com.example.translatekeyboard.core.PinyinLexicon
import com.example.translatekeyboard.core.LiveInsertionTracker
import com.example.translatekeyboard.core.LiveInsertionOperation
import com.example.translatekeyboard.core.Languages
import com.example.translatekeyboard.core.KeyboardLayouts
import com.example.translatekeyboard.core.KeyboardPage

fun main(args: Array<String>) {
    val hanguk = HangulComposer()
    listOf("ㅎ","ㅏ","ㄴ","ㄱ","ㅜ","ㄱ").forEach(hanguk::input)
    check(hanguk.text == "한국") { "Expected 한국, got ${hanguk.text}" }

    val hangugeo = HangulComposer()
    listOf("ㅎ","ㅏ","ㄴ","ㄱ","ㅜ","ㄱ","ㅇ","ㅓ").forEach(hangugeo::input)
    check(hangugeo.text == "한국어") { "Expected 한국어, got ${hangugeo.text}" }

    val lexiconFile = args.firstOrNull() ?: error("Pass pinyin_lexicon.tsv")
    val lexicon = PinyinLexicon(java.io.File(lexiconFile).readLines())
    check(lexicon.candidates("ni").first() == "你")
    check(lexicon.candidates("nihao").first() == "你好")
    check(lexicon.candidates("zhongguo").first() == "中国")
    check(lexicon.candidates("woxiangqu").first() == "我想去")
    check(lexicon.candidates("weixin").first() == "微信")
    check(lexicon.candidates("douyin").first() == "抖音")
    check(lexicon.candidates("pengyouquan").first() == "朋友圈")

    val exact = PinyinLexicon(listOf("wei\t为", "xin\t新", "weixin\t威信 违心"))
    check(exact.candidates("weixin").first() == "威信")

    val tracker = LiveInsertionTracker()
    val first = tracker.plan("I will", "저는 갈게요", "I", "저는")
    check(first.operation == LiveInsertionOperation.APPEND && first.newText == "저는")
    tracker.accept(first)
    val second = tracker.plan("I will go", "저는 갈 거예요", "I will", "저는 갈")
    check(second.operation == LiveInsertionOperation.APPEND && second.newText == " 갈")
    tracker.accept(second)
    check(!tracker.sourceStillValid("I won't go"))
    val revised = tracker.plan("I won't go", "저는 안 가요", "I won't", "저는 안")
    check(revised.operation == LiveInsertionOperation.REPLACE)

    check(LiveInsertionTracker().plan("Hello", "안녕", "Hello", "잘못").operation == LiveInsertionOperation.NONE)
    check(Languages.targetMatching("ko-KR")?.code == "ko")
    check(Languages.targetMatching("zh-CN")?.code == "zh-Hans")
    check(Languages.targetMatching("pt_BR")?.code == "pt")
    check(Languages.targetMatching("tl-PH")?.code == "fil")
    check(Languages.targetMatching("nb-NO")?.code == "no")
    check(Languages.targetMatching("zh-Hant") == null)

    val vietnamese = Languages.inputByCode("vi")
    val viKeys = KeyboardLayouts.rows(vietnamese, KeyboardPage.LETTERS, false).flatten()
    check(viKeys.first { it.value == "a" }.alternates.contains("ắ"))
    check(viKeys.first { it.value == "e" }.alternates.contains("ệ"))
    check(viKeys.first { it.value == "o" }.alternates.contains("ợ"))

    val turkishShift = KeyboardLayouts.rows(Languages.inputByCode("tr"), KeyboardPage.LETTERS, true).flatten()
    check(turkishShift.any { it.value == "İ" })
    check(turkishShift.any { it.value == "I" })
    val germanShift = KeyboardLayouts.rows(Languages.inputByCode("de"), KeyboardPage.LETTERS, true).flatten()
    check(germanShift.any { it.value == "ẞ" })
    check(germanShift.none { it.value == "SS" })

    println("Android/Kotlin core smoke tests passed")
}
