import crypto from "node:crypto";

const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
const sign = (value, secret) => crypto.createHmac("sha256", secret).update(value).digest("base64url");

export function issueAccessToken({ subject, platform, productId, expiresAt }, secret, now = Date.now()) {
  if (!secret || secret.length < 32) throw new Error("ACCESS_TOKEN_SECRET must be at least 32 characters");
  const expiry = new Date(expiresAt).getTime();
  if (!subject || !["apple", "android"].includes(platform) || !productId || !Number.isFinite(expiry) || expiry <= now) {
    throw new Error("Invalid entitlement");
  }
  const header = encode({ alg: "HS256", typ: "TKAT" });
  const payload = encode({ sub: subject, platform, productId, iat: Math.floor(now / 1000), exp: Math.floor(expiry / 1000) });
  const unsigned = `${header}.${payload}`;
  return `${unsigned}.${sign(unsigned, secret)}`;
}

export function verifyAccessToken(token, secret, now = Date.now()) {
  if (!secret || !token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const unsigned = `${parts[0]}.${parts[1]}`;
  const expected = Buffer.from(sign(unsigned, secret));
  const actual = Buffer.from(parts[2]);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return null;
  try {
    const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (header.alg !== "HS256" || header.typ !== "TKAT") return null;
    if (!payload.sub || !["apple", "android"].includes(payload.platform) || !payload.productId || !payload.exp || payload.exp * 1000 <= now) return null;
    return payload;
  } catch {
    return null;
  }
}
