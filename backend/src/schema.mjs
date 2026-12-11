const LANGUAGE_CODE = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;

export const translationResultSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    translation: { type: "string" },
    stableSourceText: { type: "string" },
    stableTranslation: { type: "string" },
    detectedSourceLanguage: { type: "string" },
    meaningCheck: { type: "string" },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    warning: { type: "string" }
  },
  required: [
    "translation",
    "stableSourceText",
    "stableTranslation",
    "detectedSourceLanguage",
    "meaningCheck",
    "confidence",
    "warning"
  ]
};

export function validateTranslationResult(value, request) {
  if (!value || typeof value !== "object") throw new Error("Provider returned invalid JSON");
  if (typeof value.translation !== "string" || !value.translation.trim()) throw new Error("Provider returned no translation");
  if (typeof value.stableSourceText !== "string" || typeof value.stableTranslation !== "string") throw new Error("Provider returned invalid stability metadata");
  if (typeof value.detectedSourceLanguage !== "string") throw new Error("Provider returned invalid detected language");
  if (typeof value.meaningCheck !== "string") throw new Error("Provider returned invalid meaning check");
  if (typeof value.confidence !== "number" || value.confidence < 0 || value.confidence > 1) throw new Error("Provider returned invalid confidence");
  if (typeof value.warning !== "string") throw new Error("Provider returned invalid warning");

  const translation = value.translation.trim();
  const warning = value.warning.trim();
  const stable = warning ? { source: "", translation: "" } : normalizeStablePrefix(value, request, translation);
  const detectedSourceLanguage = normalizeDetectedLanguage(value.detectedSourceLanguage, request.sourceLanguage);

  return {
    translation,
    stableSourceText: stable.source,
    stableTranslation: stable.translation,
    detectedSourceLanguage,
    meaningCheck: value.meaningCheck.trim(),
    confidence: value.confidence,
    warning
  };
}

function normalizeStablePrefix(value, request, translation) {
  if (!request.liveMode) return { source: "", translation: "" };

  const source = value.stableSourceText;
  const target = value.stableTranslation;
  if (!source || !target) return { source: "", translation: "" };
  if (!request.sourceText.startsWith(source) || !translation.startsWith(target)) return { source: "", translation: "" };
  return { source, translation: target };
}

function normalizeDetectedLanguage(value, requestedSourceLanguage) {
  if (requestedSourceLanguage !== "auto") return requestedSourceLanguage;
  const normalized = value.trim();
  return normalized === "und" || LANGUAGE_CODE.test(normalized) ? normalized : "und";
}
