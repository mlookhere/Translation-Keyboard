import { TRANSLATION_SYSTEM_PROMPT, buildTranslationInput } from "../prompt.mjs";
import { translationResultSchema, validateTranslationResult } from "../schema.mjs";
import { postJson } from "../provider-http.mjs";

function extractText(payload) {
  for (const candidate of payload?.candidates || []) {
    for (const part of candidate?.content?.parts || []) {
      if (typeof part?.text === "string" && part.text.trim()) return part.text;
    }
  }
  const reason = payload?.promptFeedback?.blockReason;
  if (reason) throw new Error(`Gemini blocked request: ${reason}`);
  throw new Error("Gemini returned no text");
}

export function createGeminiProvider({ apiKey, model = "gemini-flash-latest", fetchImpl = fetch }) {
  if (!apiKey) throw new Error("GEMINI_API_KEY is required");

  return {
    name: "gemini",
    async translate(request) {
      const { response, payload } = await postJson({
        url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        headers: { "X-goog-api-key": apiKey },
        fetchImpl,
        body: {
          systemInstruction: { parts: [{ text: TRANSLATION_SYSTEM_PROMPT }] },
          contents: [{ role: "user", parts: [{ text: buildTranslationInput(request) }] }],
          generationConfig: {
            responseFormat: {
              text: { mimeType: "application/json", schema: translationResultSchema }
            },
            maxOutputTokens: 2048
          }
        }
      });

      if (!response.ok) {
        const error = new Error("Provider request failed");
        error.status = response.status === 429 ? 503 : 502;
        throw error;
      }
      return validateTranslationResult(JSON.parse(extractText(payload)), request);
    }
  };
}
