import crypto from "node:crypto";
import fs from "node:fs";

const scope = "https://www.googleapis.com/auth/androidpublisher";
const tokenAudience = "https://oauth2.googleapis.com/token";

function base64url(value) {
  return Buffer.from(typeof value === "string" ? value : JSON.stringify(value)).toString("base64url");
}

function readServiceAccount(config) {
  if (config.serviceAccountJson) return JSON.parse(config.serviceAccountJson);
  if (config.serviceAccountPath) return JSON.parse(fs.readFileSync(config.serviceAccountPath, "utf8"));
  throw new Error("Google Play service account is not configured");
}

function createAssertion(account, now = Date.now()) {
  const seconds = Math.floor(now / 1000);
  const header = base64url({ alg: "RS256", typ: "JWT" });
  const payload = base64url({ iss: account.client_email, scope, aud: tokenAudience, iat: seconds, exp: seconds + 3600 });
  const unsigned = `${header}.${payload}`;
  const signature = crypto.sign("RSA-SHA256", Buffer.from(unsigned), account.private_key).toString("base64url");
  return `${unsigned}.${signature}`;
}

export function createGooglePlayClient(config, fetchImpl = fetch) {
  let cachedToken = null;
  let cachedTokenExpiry = 0;

  async function accessToken() {
    if (cachedToken && Date.now() < cachedTokenExpiry - 60_000) return cachedToken;
    const account = readServiceAccount(config);
    const body = new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: createAssertion(account) });
    const response = await fetchImpl(tokenAudience, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
    if (!response.ok) throw new Error("Google Play authentication failed");
    const json = await response.json();
    cachedToken = json.access_token;
    cachedTokenExpiry = Date.now() + Number(json.expires_in || 3600) * 1000;
    return cachedToken;
  }

  return {
    async getSubscription(purchaseToken, packageName = config.packageName) {
      if (!purchaseToken || !packageName) throw new Error("Incomplete Google Play purchase identity");
      if (packageName !== config.packageName) throw new Error("Unexpected Android package");
      const token = await accessToken();
      const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(packageName)}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`;
      const response = await fetchImpl(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("Google Play purchase verification failed");
      return response.json();
    }
  };
}

export function createGooglePlayVerifier(config, fetchImpl = fetch) {
  const client = createGooglePlayClient(config, fetchImpl);
  return async function verifyGooglePlay({ purchaseToken, productId, packageName }) {
    if (!purchaseToken || !productId || !packageName) throw new Error("Incomplete Google Play proof");
    if (!config.productIds.includes(productId)) throw new Error("Unexpected Google Play product");
    const purchase = await client.getSubscription(purchaseToken, packageName);
    const normalized = normalizeGoogleSubscription(purchase, { purchaseToken, productId, configuredProductIds: config.productIds });
    if (!new Set(["active", "grace"]).has(normalized.state)) throw new Error("Google Play subscription is not active");
    return {
      platform: "android",
      productId: normalized.productId,
      expiresAt: normalized.entitledUntil,
      subjectSource: purchaseToken,
      sourceVersion: Date.now()
    };
  };
}

export function normalizeGoogleSubscription(purchase, { purchaseToken, productId, configuredProductIds = [], now = Date.now(), sourceVersion = now }) {
  if (!purchaseToken) throw new Error("Google Play purchase identity is missing");
  const allowed = new Set(configuredProductIds);
  const items = (purchase.lineItems || []).filter(item => (!allowed.size || allowed.has(item.productId)) && (!productId || item.productId === productId));
  const item = items.sort((a, b) => Date.parse(b.expiryTime || "") - Date.parse(a.expiryTime || ""))[0];
  if (!item?.productId) throw new Error("Unexpected Google Play product");
  const expiry = Date.parse(item.expiryTime || "");
  if (!Number.isFinite(expiry)) throw new Error("Google Play subscription expiry is missing");

  let state = "inactive";
  if (expiry > now) {
    if (purchase.subscriptionState === "SUBSCRIPTION_STATE_IN_GRACE_PERIOD") state = "grace";
    else if (new Set(["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_CANCELED"]).has(purchase.subscriptionState)) state = "active";
  }

  return {
    platform: "android",
    productId: item.productId,
    state,
    entitledUntil: new Date(expiry).toISOString(),
    sourceVersion,
    linkedSubjectSource: purchase.linkedPurchaseToken || ""
  };
}

export function validateGoogleSubscription(purchase, { productId, purchaseToken, now = Date.now() }) {
  const normalized = normalizeGoogleSubscription(purchase, { purchaseToken, productId, now });
  if (!new Set(["active", "grace"]).has(normalized.state)) throw new Error("Google Play subscription is not active");
  return { platform: "android", productId, expiresAt: normalized.entitledUntil, subjectSource: purchaseToken };
}
