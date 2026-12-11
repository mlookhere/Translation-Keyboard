import { TRANSLATION_SYSTEM_PROMPT, buildTranslationInput } from "../prompt.mjs";
import { translationResultSchema, validateTranslationResult } from "../schema.mjs";
import { postJson } from "../provider-http.mjs";

function extractOutputText(payload) {
  for (const item of payload?.output || []) {
    for (const content of item?.content || []) {
      if (content?.type === "output_text" && typeof content.text === "string") return content.text;
    }
  }
  throw new Error("OpenAI returned no output text");
}

export function createOpenAIProvider({ apiKey, model, fetchImpl = fetch }) {
  if (!apiKey) throw new Error("OPENAI_API_KEY is required");
  if (!model) throw new Error("OPENAI_MODEL is required when TRANSLATION_PROVIDER=openai");

  return {
    name: "openai",
    async translate(request) {
      const { response, payload } = await postJson({
        url: "https://api.openai.com/v1/responses",
        headers: { Authorization: `Bearer ${apiKey}` },
        fetchImpl,
        body: {
          model,
          store: false,
          input: [
            { role: "system", content: TRANSLATION_SYSTEM_PROMPT },
            { role: "user", content: buildTranslationInput(request) }
          ],
          text: {
            format: {
              type: "json_schema",
              name: "translation_result",
              strict: true,
              schema: translationResultSchema
            }
          }
        }
      });

      if (!response.ok) {
        const error = new Error("Provider request failed");
        error.status = response.status === 429 ? 503 : 502;
        throw error;
      }
      return validateTranslationResult(JSON.parse(extractOutputText(payload)), request);
    }
  };
}
