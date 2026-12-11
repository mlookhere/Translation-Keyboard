import test from "node:test";
import assert from "node:assert/strict";
import { createOpenAIProvider } from "../src/providers/openai.mjs";

const request = {
  sourceText: "Hello",
  sourceLanguage: "en",
  targetLanguage: "ko",
  tone: "natural",
  includeMeaningCheck: true,
  liveMode: false
};

test("OpenAI adapter uses Responses structured output", async () => {
  const fetchImpl = async (_url, options) => {
    const body = JSON.parse(options.body);
    assert.equal(body.store, false);
    assert.equal(body.text.format.type, "json_schema");
    assert.equal(body.text.format.strict, true);
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({
          output: [{ content: [{ type: "output_text", text: JSON.stringify({
            translation: "안녕하세요",
            stableSourceText: "Hello",
            stableTranslation: "안녕하세요",
            detectedSourceLanguage: "en",
            meaningCheck: "Hello",
            confidence: 0.99,
            warning: ""
          }) }] }]
        });
      }
    };
  };

  const provider = createOpenAIProvider({ apiKey: "test", model: "test-model", fetchImpl });
  const result = await provider.translate(request);
  assert.equal(result.translation, "안녕하세요");
  assert.equal(result.stableTranslation, "");
});
