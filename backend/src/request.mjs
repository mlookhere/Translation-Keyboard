const TONES = new Set(["natural", "casual", "formal"]);
const CODE = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;

export function validateTranslationRequest(input) {
  if (!input || typeof input !== "object") throw badRequest("invalid_request", "Request body must be JSON.");
  const sourceText = typeof input.sourceText === "string" ? input.sourceText : "";
  if (!sourceText.trim()) throw badRequest("empty_text", "Source text is empty.");
  if ([...sourceText].length > 2_000) throw badRequest("text_too_long", "Source text is too long.");

  const sourceLanguage = String(input.sourceLanguage || "");
  const targetLanguage = String(input.targetLanguage || "");
  if (!(sourceLanguage === "auto" || CODE.test(sourceLanguage)) || !CODE.test(targetLanguage)) {
    throw badRequest("invalid_language", "Invalid language code.");
  }
  if (sourceLanguage !== "auto" && sourceLanguage.toLowerCase() === targetLanguage.toLowerCase()) {
    throw badRequest("same_language", "Source and target languages must differ.");
  }

  const tone = TONES.has(input.tone) ? input.tone : "natural";
  const includeMeaningCheck = input.includeMeaningCheck !== false;
  const liveMode = input.liveMode === true;
  const context = normalizeContext(input.context);

  return { sourceText, sourceLanguage, targetLanguage, tone, includeMeaningCheck, liveMode, context };
}

function normalizeContext(value) {
  if (!value || typeof value !== "object") return undefined;
  const previousSource = typeof value.previousSource === "string" ? value.previousSource.slice(-700) : "";
  const previousTranslation = typeof value.previousTranslation === "string" ? value.previousTranslation.slice(-700) : "";
  return previousSource ? { previousSource, previousTranslation } : undefined;
}

export function badRequest(code, message, status = 400) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}
