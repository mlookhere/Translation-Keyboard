import test from "node:test";
import assert from "node:assert/strict";
import { createGeminiProvider } from "../src/providers/gemini.mjs";

const request = {
  sourceText: "Hello there",
  sourceLanguage: "en",
  targetLanguage: "ko",
  tone: "natural",
  includeMeaningCheck: true,
  liveMode: true
};

const resultPayload = {
  translation: "안녕하세요",
  stableSourceText: "Hello",
  stableTranslation: "안녕",
  detectedSourceLanguage: "en",
  meaningCheck: "Hello",
  confidence: 0.99,
  warning: ""
};

test("Gemini adapter parses structured live output", async () => {
  const fetchImpl = async (_url, options) => {
    const body = JSON.parse(options.body);
    assert.equal(body.generationConfig.responseFormat.text.mimeType, "application/json");
    assert.ok(body.generationConfig.responseFormat.text.schema);
    assert.equal("store" in body, false);
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(resultPayload) }] } }] });
      }
    };
  };
  const provider = createGeminiProvider({ apiKey: "test", fetchImpl });
  const result = await provider.translate(request);
  assert.equal(result.translation, "안녕하세요");
  assert.equal(result.stableTranslation, "안녕");
  assert.equal(result.detectedSourceLanguage, "en");
});

test("Gemini adapter drops invalid stable prefixes", async () => {
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    async text() {
      return JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ ...resultPayload, stableSourceText: "Wrong", stableTranslation: "안녕" }) }] } }] });
    }
  });
  const provider = createGeminiProvider({ apiKey: "test", fetchImpl });
  const result = await provider.translate(request);
  assert.equal(result.stableSourceText, "");
  assert.equal(result.stableTranslation, "");
});

test("Gemini adapter hides upstream error details", async () => {
  const fetchImpl = async () => ({
    ok: false,
    status: 400,
    async text() { return "upstream failure"; }
  });
  const provider = createGeminiProvider({ apiKey: "test", fetchImpl });
  await assert.rejects(
    provider.translate(request),
    (error) => error.status === 502 && error.message === "Provider request failed"
  );
});
