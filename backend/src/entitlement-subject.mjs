import crypto from "node:crypto";

export function entitlementSubject(platform, subjectSource, secret) {
  if (!secret || secret.length < 32) throw new Error("ENTITLEMENT_SUBJECT_SECRET must be at least 32 characters");
  if (!new Set(["apple", "android"]).has(platform) || !subjectSource) throw new Error("Invalid entitlement subject");
  return crypto.createHmac("sha256", secret).update(`${platform}:${subjectSource}`).digest("hex");
}
