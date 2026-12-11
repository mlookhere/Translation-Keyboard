import Testing
@testable import KeyboardCore

@Test func appendsOnlyTheNewStableSuffix() {
    var tracker = LiveInsertionTracker()
    let first = tracker.plan(sourceText: "I will", translation: "저는 갈게요", stableSourceText: "I", stableTranslation: "저는")
    #expect(first.operation == .append)
    #expect(first.newText == "저는")
    tracker.accept(first)

    let second = tracker.plan(sourceText: "I will go", translation: "저는 갈 거예요", stableSourceText: "I will", stableTranslation: "저는 갈")
    #expect(second.operation == .append)
    #expect(second.newText == " 갈")
}

@Test func replacesWhenAStablePrefixChanges() {
    var tracker = LiveInsertionTracker()
    let first = tracker.plan(sourceText: "I like", translation: "나는 좋아해", stableSourceText: "I", stableTranslation: "나는")
    tracker.accept(first)

    let revised = tracker.plan(sourceText: "I liked", translation: "저는 좋아했다", stableSourceText: "I liked", stableTranslation: "저는 좋아했다")
    #expect(revised.operation == .replace)
    #expect(revised.oldText == "나는")
    #expect(revised.newText == "저는 좋아했다")
}

@Test func detectsSourceEditsBehindTheCommittedBoundary() {
    var tracker = LiveInsertionTracker()
    let plan = tracker.plan(sourceText: "I will go", translation: "저는 갈 거예요", stableSourceText: "I will", stableTranslation: "저는 갈")
    tracker.accept(plan)
    #expect(tracker.sourceStillValid("I will go tomorrow"))
    #expect(!tracker.sourceStillValid("I won't go"))
}

@Test func finalPlanCompletesTheDraft() {
    var tracker = LiveInsertionTracker()
    let first = tracker.plan(sourceText: "Hello there", translation: "안녕하세요", stableSourceText: "Hello", stableTranslation: "안녕")
    tracker.accept(first)
    let final = tracker.finalPlan(sourceText: "Hello there", translation: "안녕하세요")
    #expect(final.operation == .append)
    #expect(final.newText == "하세요")
}

@Test func rejectsMalformedStableTargetPrefix() {
    let tracker = LiveInsertionTracker()
    let plan = tracker.plan(sourceText: "Hello there", translation: "안녕하세요", stableSourceText: "Hello", stableTranslation: "잘못")
    #expect(plan.operation == .none)
}
