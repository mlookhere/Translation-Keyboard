import test from "node:test";
import assert from "node:assert/strict";
import { validateTranslationRequest } from "../src/request.mjs";

test("normalizes a live translation request", () => {
  const value = validateTranslationRequest({
    sourceText: "Hello",
    sourceLanguage: "en",
    targetLanguage: "ko",
    tone: "casual",
    includeMeaningCheck: true,
    liveMode: true,
    context: { previousSource: "Earlier", previousTranslation: "이전" }
  });
  assert.equal(value.tone, "casual");
  assert.equal(value.liveMode, true);
  assert.equal(value.context.previousSource, "Earlier");
});

test("accepts the incoming-text request shape", () => {
  const value = validateTranslationRequest({
    sourceText: "안녕하세요",
    sourceLanguage: "auto",
    targetLanguage: "en",
    includeMeaningCheck: false,
    liveMode: false
  });
  assert.equal(value.sourceLanguage, "auto");
  assert.equal(value.includeMeaningCheck, false);
  assert.equal(value.liveMode, false);
});

test("rejects same source and target language", () => {
  assert.throws(() => validateTranslationRequest({ sourceText: "x", sourceLanguage: "en", targetLanguage: "en" }));
});
