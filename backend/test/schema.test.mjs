import test from "node:test";
import assert from "node:assert/strict";
import { validateTranslationResult } from "../src/schema.mjs";

const base = {
  translation: "I will be there tomorrow.",
  stableSourceText: "Mañana voy",
  stableTranslation: "I will",
  detectedSourceLanguage: "es",
  meaningCheck: "Mañana estaré allí.",
  confidence: 0.95,
  warning: ""
};

test("keeps exact live prefixes", () => {
  const result = validateTranslationResult(base, { sourceText: "Mañana voy a estar allí.", sourceLanguage: "es", liveMode: true });
  assert.equal(result.stableSourceText, "Mañana voy");
  assert.equal(result.stableTranslation, "I will");
});

test("drops stability metadata outside live mode", () => {
  const result = validateTranslationResult(base, { sourceText: "Mañana voy a estar allí.", sourceLanguage: "es", liveMode: false });
  assert.equal(result.stableSourceText, "");
  assert.equal(result.stableTranslation, "");
});

test("normalizes auto-detected source language", () => {
  const result = validateTranslationResult({ ...base, detectedSourceLanguage: "ko" }, { sourceText: "안녕", sourceLanguage: "auto", liveMode: false });
  assert.equal(result.detectedSourceLanguage, "ko");
});


test("drops stability metadata when translation has a material warning", () => {
  const result = validateTranslationResult({ ...base, warning: "Ambiguous tense" }, { sourceText: "Mañana voy a estar allí.", sourceLanguage: "es", liveMode: true });
  assert.equal(result.stableTranslation, "");
});
