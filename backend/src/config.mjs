const number = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};
const list = value => String(value || "").split(",").map(item => item.trim()).filter(Boolean);

export function readConfig(env = process.env) {
  const provider = (env.TRANSLATION_PROVIDER || "gemini").toLowerCase();
  if (!new Set(["gemini", "openai"]).has(provider)) throw new Error(`Unsupported TRANSLATION_PROVIDER: ${provider}`);
  const accessMode = (env.ACCESS_MODE || "development").toLowerCase();
  if (!new Set(["development", "store"]).has(accessMode)) throw new Error(`Unsupported ACCESS_MODE: ${accessMode}`);
  if (accessMode === "store" && String(env.ACCESS_TOKEN_SECRET || "").length < 32) {
    throw new Error("ACCESS_TOKEN_SECRET must be at least 32 characters when ACCESS_MODE=store");
  }
  const entitlementSubjectSecret = env.ENTITLEMENT_SUBJECT_SECRET || (accessMode === "development" ? env.ACCESS_TOKEN_SECRET || "" : "");
  if (accessMode === "store" && entitlementSubjectSecret.length < 32) {
    throw new Error("ENTITLEMENT_SUBJECT_SECRET must be at least 32 characters when ACCESS_MODE=store");
  }
  if (accessMode === "store" && entitlementSubjectSecret === env.ACCESS_TOKEN_SECRET) {
    throw new Error("ENTITLEMENT_SUBJECT_SECRET must differ from ACCESS_TOKEN_SECRET when ACCESS_MODE=store");
  }
  const geminiModel = env.GEMINI_MODEL || "gemini-3.7-flash";
  const openaiModel = env.OPENAI_MODEL || "";
  const productionModel = provider === "gemini" ? geminiModel : openaiModel;
  if (accessMode === "store" && (!productionModel || productionModel.toLowerCase().includes("latest"))) {
    throw new Error("ACCESS_MODE=store requires an explicit stable provider model");
  }
  if (accessMode === "store" && String(env.PRODUCTION_DATA_USE_ACK || "").toLowerCase() !== "true") {
    throw new Error("Set PRODUCTION_DATA_USE_ACK=true after reviewing the configured provider data-use terms");
  }
  return {
    provider,
    accessMode,
    accessTokenSecret: env.ACCESS_TOKEN_SECRET || "",
    entitlementSubjectSecret,
    port: number(env.PORT, 8787),
    trustedProxyAddresses: list(env.TRUSTED_PROXY_ADDRESSES),
    rateLimitRequests: number(env.RATE_LIMIT_REQUESTS, 30),
    rateLimitWindowMs: number(env.RATE_LIMIT_WINDOW_MS, 60_000),
    entitlementVerifyRequests: number(env.ENTITLEMENT_VERIFY_REQUESTS, 10),
    entitlementVerifyWindowMs: number(env.ENTITLEMENT_VERIFY_WINDOW_MS, 60_000),
    entitledQuotaRequests: number(env.ENTITLED_QUOTA_REQUESTS, 1200),
    entitledQuotaWindowMs: number(env.ENTITLED_QUOTA_WINDOW_MS, 3_600_000),
    entitlementDbPath: env.ENTITLEMENT_DB_PATH || "data/entitlements.sqlite",
    appClientToken: env.APP_CLIENT_TOKEN || "",
    gemini: { apiKey: env.GEMINI_API_KEY || "", model: geminiModel },
    openai: { apiKey: env.OPENAI_API_KEY || "", model: openaiModel },
    apple: {
      bundleId: env.APPLE_BUNDLE_ID || "",
      appAppleId: env.APPLE_APP_ID ? Number(env.APPLE_APP_ID) : undefined,
      environment: env.APPLE_ENVIRONMENT === "Production" ? "Production" : "Sandbox",
      rootCertificatePaths: list(env.APPLE_ROOT_CA_PATHS),
      productIds: list(env.APPLE_PRODUCT_IDS),
      apiKeyId: env.APPLE_API_KEY_ID || "",
      apiIssuerId: env.APPLE_API_ISSUER_ID || "",
      apiPrivateKeyPath: env.APPLE_API_PRIVATE_KEY_PATH || ""
    },
    googlePlay: {
      packageName: env.GOOGLE_PLAY_PACKAGE_NAME || "",
      productIds: list(env.GOOGLE_PLAY_PRODUCT_IDS),
      serviceAccountJson: env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON || "",
      serviceAccountPath: env.GOOGLE_PLAY_SERVICE_ACCOUNT_PATH || ""
    },
    googlePush: {
      audience: env.GOOGLE_PUBSUB_AUDIENCE || "",
      serviceAccountEmail: env.GOOGLE_PUBSUB_SERVICE_ACCOUNT_EMAIL || ""
    }
  };
}
