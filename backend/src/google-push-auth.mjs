import crypto from "node:crypto";
import { badRequest } from "./request.mjs";

const JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"]);

function decodePart(value) {
  return JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
}

function maxAge(header) {
  const match = /(?:^|,)\s*max-age=(\d+)/i.exec(String(header || ""));
  return match ? Number(match[1]) * 1000 : 3_600_000;
}

export function createGooglePushVerifier(config, fetchImpl = fetch) {
  let cachedKeys = [];
  let keysExpireAt = 0;

  async function keys(force = false) {
    if (!force && cachedKeys.length && Date.now() < keysExpireAt) return cachedKeys;
    const response = await fetchImpl(JWKS_URL);
    if (!response.ok) throw new Error("Google OIDC keys are unavailable");
    const body = await response.json();
    cachedKeys = Array.isArray(body.keys) ? body.keys : [];
    keysExpireAt = Date.now() + maxAge(response.headers?.get?.("cache-control"));
    return cachedKeys;
  }

  return async function verifyGooglePush(token, now = Date.now()) {
    if (!config.audience || !config.serviceAccountEmail) {
      throw new Error("Google Pub/Sub authentication is not configured");
    }
    const parts = String(token || "").split(".");
    if (parts.length !== 3) throw badRequest("invalid_notification_auth", "Invalid notification authentication.", 401);

    let header;
    let payload;
    try {
      header = decodePart(parts[0]);
      payload = decodePart(parts[1]);
    } catch {
      throw badRequest("invalid_notification_auth", "Invalid notification authentication.", 401);
    }
    if (header.alg !== "RS256" || !header.kid) throw badRequest("invalid_notification_auth", "Invalid notification authentication.", 401);

    let jwk = (await keys()).find(value => value.kid === header.kid);
    if (!jwk) jwk = (await keys(true)).find(value => value.kid === header.kid);
    if (!jwk) throw badRequest("invalid_notification_auth", "Invalid notification authentication.", 401);

    const unsigned = `${parts[0]}.${parts[1]}`;
    const verified = crypto.verify("RSA-SHA256", Buffer.from(unsigned), crypto.createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(parts[2], "base64url"));
    const nowSeconds = Math.floor(now / 1000);
    if (!verified || !ISSUERS.has(payload.iss) || payload.aud !== config.audience || payload.email !== config.serviceAccountEmail || payload.email_verified !== true) {
      throw badRequest("invalid_notification_auth", "Invalid notification authentication.", 401);
    }
    if (!Number.isFinite(payload.exp) || payload.exp <= nowSeconds || (Number.isFinite(payload.iat) && payload.iat > nowSeconds + 60)) {
      throw badRequest("invalid_notification_auth", "Invalid notification authentication.", 401);
    }
    return payload;
  };
}
